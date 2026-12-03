// Machines: waterwheels, gear shafts and the parts on them, the power they share, and each part's state
// (working, starved, backed up, off) shown on it. Handbook chapter 30, "The parts".
//
// - A shaft is the parts that touch each other. Its wheels make power (4 on flat water, 6 where it drops) and its
//   parts ask for it. Short of power, every part on it runs slower, never stopped: a wheel that makes 4 and is
//   asked for 6 runs everything at two thirds.
// - A lever or a sensor switches every part on its shaft. No fuel and no wear.
// - The spade digs a hole. A hole with water beside it, level or higher, fills, and is a ditch. Digging the bed of a
//   wet ditch deepens it once, and the spade turns up a stone. On the land only a ditch's end deepens, a wet tile
//   whose water has nowhere to go: the board's water never climbs, so a deeper tile mid-ditch would dry the rest.
// - On the land (the farms system's board, docs/round-nov29/farming-campaign.md 1.3) the board owns ditch water:
//   this system still records each hole, but fills none there. A wheel turns where the board says water runs, a
//   working sprinkler keeps its tiles damp through the board, and a pusher, a clapper and an arm shove, sound and
//   cut through it. Off the land everything runs as it always has.
// - Goods lie loose where a creature or an arm left them. The player picks them up by walking over them, a chest
//   takes in what lies on its mouth (the tile it faces), a chute takes what lies on it to the chest at its end, and a
//   pusher shoves them. Chests, chute lines and the storehouse are store.sim.ts, on the storage module's rules.
//
// It reads the placed things from the placeables system: a part is a placed thing whose kind has a rule in
// parts.sim.ts. It never draws: src/game/views/world-machines.view.ts does.

import { AIR, blockId } from '../../content/blocks.ts';
import type { Vec3 } from '../../engine/types.ts';
import type {
  FarmsApi, Game, Hole, ItemId, LooseGood, MachinePart, MachineState, MachinesApi, Placed, SensorMode, Shaft, SimSystem, UseContext,
} from '../api.sim.ts';
import { FLAG } from '../content/flags.ts';
import { DAWN, DUSK } from '../quests/rules.sim.ts';
import type { Kernel } from '../kernel.sim.ts';
import { FRONT, PART_RULES, SENSOR_MODES, SENSOR_WORDS, WHEEL_DROP, WHEEL_FLAT } from './parts.sim.ts';
import { CHEST_KINDS, createStore, type StoreSave } from './store.sim.ts';

/** Seconds between two looks at the shafts, the water and the goods. */
const TICK = 0.25;
/** A jammed wheel stands this long before the gearling wanders off. */
const JAM_SECONDS = 60;
/** How close the hero walks to a loose good to pick it up. */
const PICK_UP = 1.1;
/** Seconds for a pusher at full speed to shove once. */
const PUSH_STEP = 1;
/** Seconds between two cuts of an arm at full speed. */
const ARM_STEP = 6;
const SAW_STEP = 12;
/** How often a working sprinkler tells the effects it ran. */
const SPRAY_EVERY = 5;
/** Loose goods on one cell past this, and an arm that drops there is backed up. */
const PILE = 12;
/** Seconds between two claps of a clapper at full speed, and how far creatures hear it, in tiles. */
const CLAP_STEP = 6;
const CLAP_RADIUS = 4;
/** A water clock's beats, in seconds, in the order E steps through them, and the one it starts on. */
export const CLOCK_BEATS = [6, 12, 24] as const;
const CLOCK_START = 12;

const WATER = blockId('water');
const BARRIER = blockId('barrier');
const LIGHT = blockId('lantern_light');
const TILLED = blockId('tilled_soil');
/** Parts that stand on water's top. */
const ON_WATER = new Set(['waterwheel', 'gear_shaft', 'chute', 'plank_bridge', 'floodgate', 'water_clock']);
const DIGGABLE = new Set([blockId('grass'), blockId('dirt'), blockId('tilled_soil'), blockId('sand'), blockId('path'), blockId('clay')]);

declare module '../api.sim.ts' {
  interface GameEvents {
    /** A clapper on a running shaft clapped. On the land the board's creatures heard it. */
    'machine.clap': { part: string; x: number; y: number; z: number };
  }
}

export interface MachinesSave {
  version: 1 | 2;
  holes: [number, number, number, boolean][];
  levers: [string, boolean][];
  sensors: [string, SensorMode][];
  hatches: [string, boolean][];
  /** Version 1 kept the collector chests here. Version 2 keeps every chest in `store`. */
  chests?: [string, [ItemId, number][]][];
  store?: StoreSave;
  loose: [ItemId, number, number, number, number][];
  jams: [string, number][];
  /** Version 2: the holes dug a second time, by `x,y,z` of the lowest cell, and each water clock's beat. */
  deep?: string[];
  clocks?: [string, number][];
}

interface Part extends MachinePart {
  placed: Placed;
  /** Seconds toward its next push, cut or spray. */
  work: number;
}

const cellKey = (x: number, y: number, z: number): string => `${x},${y},${z}`;

export function createMachines(game: Game): { api: MachinesApi; system: SimSystem } {
  const { world, events, flags } = game;
  const sys = game.systems;

  const parts: Part[] = [];
  const byId = new Map<string, Part>();
  const byCell = new Map<string, Part>();
  const shafts: Shaft[] = [];
  /** Per shaft, its parts. */
  const members: Part[][] = [];
  const holes: Hole[] = [];
  const holeAt = new Map<string, Hole>();
  const loose: LooseGood[] = [];
  /** Seconds toward Dax's next round of the yard. */
  let yard = 0;
  let nextLoose = 1;
  const levers = new Map<string, boolean>();
  const sensors = new Map<string, SensorMode>();
  const hatches = new Map<string, boolean>();
  const store = createStore(game);
  const jams = new Map<string, number>();
  /** Holes the spade deepened, by `x,y,z` of the lowest cell. A hole is deepened once. */
  const deep = new Set<string>();
  /** Each water clock's beat in seconds, by its placed id. */
  const clocks = new Map<string, number>();
  /** The sprinklers on the land that keep tiles damp now, by id, so the board hears each change once. */
  const damping = new Set<string>();
  /** True while the player turns a chute by hand, so it is not faced again by the rule for a new one. */
  let turning = false;

  /** The farms system's land, when it has one (farming-campaign.md 5.1). Without it nothing is on the land. */
  const land = (): FarmsApi | null => (sys.farms?.inside ? sys.farms : null);
  const onLand = (x: number, z: number): boolean => land()?.inside?.(x, z) ?? false;
  const marks = new Map<string, MachineState>();
  /** Soil a working sprinkler reaches, by `x,y,z` of the soil, with the best speed. */
  const sprinkled = new Map<string, number>();
  /** The placed things the parts were made from, to see when the list changed. */
  let seenCount = -1;
  let dirty = true;
  let tick = 0;
  let spray = 0;
  let wired = false;

  // ------------------------------------------------------------------------------------ building the shafts

  function rebuild(): void {
    const placed = sys.placeables?.all() ?? [];
    const keep = new Set<string>();
    for (const p of placed) {
      if (!PART_RULES[p.kind]) continue;
      keep.add(p.id);
      let part = byId.get(p.id);
      if (!part) {
        part = { id: p.id, kind: p.kind, state: 'off', power: 0, wants: 0, x: p.x, y: p.y, z: p.z, quarterTurns: p.quarterTurns, speed: 0, shaft: -1, placed: p, work: 0 };
        byId.set(p.id, part);
        parts.push(part);
        if (p.kind === 'lever' && !levers.has(p.id)) levers.set(p.id, true);
        if (p.kind === 'sensor' && !sensors.has(p.id)) sensors.set(p.id, 'creature');
      }
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const part = parts[i];
      if (keep.has(part.id)) continue;
      // A lamp that was on keeps a light in its cell, which the placeables system does not know to clear.
      if (part.kind === 'switch_lamp' && world.getBlock(part.x, part.y, part.z) === LIGHT) world.setBlock(part.x, part.y, part.z, AIR);
      if (damping.delete(part.id)) land()?.dampen?.(part.id, []);
      clocks.delete(part.id);
      levers.delete(part.id);
      sensors.delete(part.id);
      hatches.delete(part.id);
      jams.delete(part.id);
      marks.delete(part.id);
      byId.delete(part.id);
      parts.splice(i, 1);
    }
    byCell.clear();
    for (const part of parts) byCell.set(cellKey(part.x, part.y, part.z), part);
    for (const id of clocks.keys()) if (!placed.some((p) => p.id === id)) clocks.delete(id);
    store.rebuild(placed);
    spill();

    // Shafts: every carrying part joined to the ones beside it, above or below it, or a step up or down.
    shafts.length = 0;
    members.length = 0;
    for (const part of parts) part.shaft = -1;
    for (const start of parts) {
      if (start.shaft >= 0 || !PART_RULES[start.kind].carries) continue;
      const index = shafts.length;
      const list: Part[] = [];
      shafts.push({ power: 0, wants: 0, speed: 0, on: true });
      members.push(list);
      start.shaft = index;
      const queue = [start];
      while (queue.length) {
        const at = queue.pop() as Part;
        list.push(at);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dz = -1; dz <= 1; dz++) {
              // Straight neighbours, and a step up or down along x or z, never a diagonal on the ground.
              if ((dx !== 0 && dz !== 0) || (dx === 0 && dy === 0 && dz === 0)) continue;
              const next = byCell.get(cellKey(at.x + dx, at.y + dy, at.z + dz));
              if (!next || next.shaft >= 0 || !PART_RULES[next.kind].carries) continue;
              next.shaft = index;
              queue.push(next);
            }
          }
        }
      }
    }
    seenCount = placed.length;
    dirty = false;
  }

  // ------------------------------------------------------------------------------------ water and power

  const isWater = (x: number, y: number, z: number): boolean => world.getBlock(x, y, z) === WATER;

  function wheelPower(x: number, y: number, z: number): number {
    // A wheel stands in the water's top, or on the bank beside it. On the land the water must run, as the board says.
    let below = 0;
    const farms = onLand(x, z) ? land() : null;
    if (farms) {
      if (farms.flowing?.(x, z)) below = 1;
      for (const [dx, dz] of FRONT) if (farms.flowing?.(x + dx, z + dz)) below = 1;
    } else {
      below = isWater(x, y - 1, z) ? 1 : 0;
      if (!below) for (const [dx, dz] of FRONT) if (isWater(x + dx, y - 1, z + dz) || isWater(x + dx, y, z + dz)) below = 1;
    }
    if (!below) return 0;
    // It drops: water beside the wheel's water falls a block away, or comes down from a block higher.
    for (const [dx, dz] of FRONT) {
      if (isWater(x + dx, y, z + dz) && isWater(x, y - 1, z)) return WHEEL_DROP;
      if (isWater(x + dx, y - 2, z + dz) && !isWater(x + dx, y - 1, z + dz) && isWater(x, y - 1, z)) return WHEEL_DROP;
    }
    return WHEEL_FLAT;
  }

  function frontOf(part: Part): [number, number] {
    const [dx, dz] = FRONT[part.quarterTurns & 3];
    return [part.x + dx, part.z + dz];
  }

  function looseOn(x: number, z: number, y: number): number {
    let count = 0;
    for (const good of loose) if (Math.floor(good.x) === x && Math.floor(good.z) === z && Math.abs(good.y - y) < 1.5) count += good.count;
    return count;
  }

  /** What a chest picked up, or a chute line that is gone, held: it spills where it stood, so nothing is lost. */
  function spill(): void {
    for (const { at, stacks } of store.removed()) for (const stack of stacks) drop(stack.good, stack.count, { x: at.x + 0.5, y: at.y, z: at.z + 0.5 });
  }

  function sees(part: Part): boolean {
    const mode = sensors.get(part.id) ?? 'creature';
    const [fx, fz] = frontOf(part);
    const y = part.y;
    switch (mode) {
      case 'creature':
        for (const actor of game.actors.values()) {
          if (actor.id === 'player' || !actor.visible) continue;
          if (Math.floor(actor.pos.x) === fx && Math.floor(actor.pos.z) === fz && Math.abs(actor.pos.y - y) < 2) return true;
        }
        return false;
      case 'good': {
        const chest = store.api.chestAt(fx, fz, y);
        return looseOn(fx, fz, y) > 0 || (chest !== null && store.api.holds(chest) - store.api.room(chest) > 0);
      }
      case 'ripe':
        return sys.crops?.at(fx, y - 1, fz)?.ripe ?? false;
      case 'dry':
        return world.getBlock(fx, y - 1, fz) === TILLED && (sys.crops?.at(fx, y - 1, fz)?.wet ?? 0) <= 0;
      case 'light':
      case 'dark': {
        const t = game.clock.timeOfDay;
        const day = t > 0.25 && t < 0.75;
        const lit = world.blockLightAt(fx, y, fz) >= 12 || (day && world.skyLightAt(fx, y, fz) >= 12);
        return mode === 'light' ? lit : !lit;
      }
      case 'room': {
        const chest = store.api.chestAt(fx, fz, y);
        return chest !== null && store.api.room(chest) > 0;
      }
    }
  }

  function setState(part: Part, state: MachineState): void {
    if (part.state === state) return;
    part.state = state;
    events.emit('machine.state', { part: part.id, state });
  }

  /** Holt lives here and keeps the lamps, and no lever or sensor is on this lamp's shaft. */
  function holtLights(part: Part): boolean {
    if (!flags.is(FLAG.settler('holt')) || flags.get(FLAG.job('holt')) !== 'lamps') return false;
    return part.shaft < 0 || !members[part.shaft].some((m) => PART_RULES[m.kind].switch);
  }

  /** A jam is the old farms' Gearling. On the land the board's Gearlings stop a wheel themselves, by its water. */
  const jammedNow = (part: Part): boolean => jams.has(part.id) && !onLand(part.x, part.z);

  /** Works out every shaft's power and every part's state. */
  function evaluate(): void {
    for (let i = 0; i < shafts.length; i++) {
      const shaft = shafts[i];
      let power = 0, wants = 0, on = true;
      for (const part of members[i]) {
        const rule = PART_RULES[part.kind];
        if (part.kind === 'waterwheel') {
          part.power = jammedNow(part) ? 0 : wheelPower(part.x, part.y, part.z);
          power += part.power;
        }
        if (rule.switch === 'lever' && !(levers.get(part.id) ?? true)) on = false;
        if (rule.switch === 'sensor' && !sees(part)) on = false;
      }
      if (on) for (const part of members[i]) wants += PART_RULES[part.kind].cost;
      shaft.power = power;
      shaft.wants = wants;
      shaft.on = on;
      shaft.speed = !on ? 0 : wants > 0 ? Math.min(1, power / wants) : power > 0 ? 1 : 0;
    }
    sprinkled.clear();
    for (const part of parts) {
      const rule = PART_RULES[part.kind];
      const shaft = part.shaft >= 0 ? shafts[part.shaft] : null;
      part.speed = shaft?.speed ?? 0;
      part.wants = shaft?.on ? rule.cost : 0;
      if (part.kind !== 'waterwheel') part.power = part.wants * part.speed;
      let state: MachineState;
      if (part.kind === 'waterwheel') {
        state = jammedNow(part) ? 'backed up' : part.power > 0 ? 'working' : 'starved';
      } else if (rule.switch === 'lever') {
        state = (levers.get(part.id) ?? true) ? 'working' : 'off';
      } else if (rule.switch === 'sensor') {
        state = sees(part) ? 'working' : 'off';
      } else if (part.kind === 'collector_chest') {
        state = store.api.room(part.id) <= 0 ? 'backed up' : 'working';
      } else if (part.kind === 'chute') {
        // A chute needs no power. Its state is its line's: carrying, idle, its end chest full, or no chest at its end.
        const status = store.api.lineOf(part.id)?.status ?? 'broken';
        state = status === 'full' ? 'backed up' : status === 'broken' ? 'starved' : 'working';
      } else if (!rule.carries) {
        state = marks.get(part.id) ?? 'off';
      } else if (part.kind === 'switch_lamp' && holtLights(part)) {
        // Holt at the lamps: a lamp nothing switches lights itself at dusk and goes out at dawn.
        const t = game.clock.timeOfDay;
        state = t >= DUSK || t < DAWN ? 'working' : 'off';
      } else if (part.kind === 'switch_lamp' || part.kind === 'hatch') {
        state = !shaft || shaft.on ? 'working' : 'off';
      } else if (!shaft || !shaft.on) {
        state = shaft && !shaft.on ? 'off' : 'starved';
      } else if (part.speed <= 0 || part.speed < 1) {
        state = 'starved';
      } else if (part.kind === 'harvester_arm' && looseOn(...frontOf(part), part.y) >= PILE) {
        state = 'backed up';
      } else {
        state = 'working';
      }
      setState(part, state);
      if (part.kind === 'sprinkler' && part.speed > 0) {
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            if (dx === 0 && dz === 0) continue;
            const k = cellKey(part.x + dx, part.y - 1, part.z + dz);
            sprinkled.set(k, Math.max(sprinkled.get(k) ?? 0, part.speed));
          }
        }
      }
      if (part.kind === 'switch_lamp') light(part, state === 'working');
      if (part.kind === 'sprinkler') dampen(part);
    }
  }

  /** A working sprinkler on the land keeps the eight tiles round it damp through the board; a stopped one lets go. */
  function dampen(part: Part): void {
    const farms = land();
    if (!farms?.dampen) return;
    const on = part.speed > 0 && onLand(part.x, part.z);
    if (on === damping.has(part.id)) return;
    if (on) {
      damping.add(part.id);
      const tiles: { x: number; z: number }[] = [];
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (dx || dz) tiles.push({ x: part.x + dx, z: part.z + dz });
      farms.dampen(part.id, tiles);
    } else {
      damping.delete(part.id);
      farms.dampen(part.id, []);
    }
  }

  function light(part: Part, on: boolean): void {
    const here = world.getBlock(part.x, part.y, part.z);
    if (on && here === BARRIER) world.setBlock(part.x, part.y, part.z, LIGHT);
    else if (!on && here === LIGHT) world.setBlock(part.x, part.y, part.z, BARRIER);
  }

  // ------------------------------------------------------------------------------------ goods on the move

  function drop(item: ItemId, count: number, at: Vec3): void {
    if (count <= 0) return;
    // On the land a good is the board's when the board carries it: it floats, and a hand or a chest gets it.
    if (onLand(Math.floor(at.x), Math.floor(at.z)) && land()?.drop?.(Math.floor(at.x), Math.floor(at.z), item, count)) return;
    const x = Math.floor(at.x) + 0.5, z = Math.floor(at.z) + 0.5;
    for (const good of loose) {
      if (good.item === item && good.x === x && good.z === z && Math.abs(good.y - at.y) < 0.5) {
        good.count += count;
        return;
      }
    }
    loose.push({ id: nextLoose++, item, count, x, y: at.y, z });
  }

  /** The ground's top at a column near a height: where a good comes to rest. */
  function restY(x: number, z: number, from: number): number {
    for (let y = Math.floor(from); y > Math.floor(from) - 4; y--) {
      const below = world.getBlock(x, y - 1, z);
      if (below !== AIR && below !== WATER && below !== LIGHT) return y;
    }
    return from;
  }

  /**
   * The hero picks up what they walk over. A good on a chute tile is offered to its line, and a good on a chest's
   * mouth goes in, as far as there is room. Nothing is pulled from further away.
   */
  function moveGoods(): void {
    const bag = sys.inventory;
    const p = game.player.pos;
    for (let i = loose.length - 1; i >= 0; i--) {
      const good = loose[i];
      if (bag && Math.abs(good.x - p.x) < PICK_UP && Math.abs(good.z - p.z) < PICK_UP && Math.abs(good.y - p.y) < 1.6) {
        good.count = bag.add(good.item, good.count, { x: good.x, y: good.y + 0.3, z: good.z });
      }
      const gx = Math.floor(good.x), gz = Math.floor(good.z), gy = Math.floor(good.y);
      if (good.count > 0) {
        const chute = byCell.get(cellKey(gx, gy, gz)) ?? byCell.get(cellKey(gx, gy - 1, gz));
        if (chute?.kind === 'chute') good.count -= store.api.offer(gx, gz, good.item, good.count);
      }
      if (good.count > 0) {
        for (const chest of store.api.chests()) {
          if (chest.mouth.x !== gx || chest.mouth.z !== gz || Math.abs(chest.y - good.y) > 1.5) continue;
          good.count -= store.api.put(chest.id, good.item, good.count);
          if (good.count <= 0) break;
        }
      }
      if (good.count <= 0) loose.splice(i, 1);
    }
  }

  /**
   * Dax on the yard: once an hour he carries what lies loose on your land into the nearest chest with room, however
   * far it is.
   */
  function carryYard(dt: number): void {
    yard += dt;
    if (yard < (sys.time?.dayLength ?? 1200) / 24) return;
    yard = 0;
    if (!flags.is(FLAG.settler('dax')) || flags.get(FLAG.job('dax')) !== 'yard') return;
    const grant = sys.region?.grant();
    const boxes = store.api.chests();
    if (!grant || !boxes.length) return;
    for (let i = loose.length - 1; i >= 0; i--) {
      const good = loose[i];
      if (good.x < grant.x || good.z < grant.z || good.x >= grant.x + grant.width || good.z >= grant.z + grant.depth) continue;
      const byDistance = boxes.map((box) => ({ box, d: Math.abs(box.x - good.x) + Math.abs(box.z - good.z) })).sort((a, b) => a.d - b.d);
      for (const { box } of byDistance) {
        good.count -= store.api.put(box.id, good.item, good.count);
        if (good.count <= 0) break;
      }
      if (good.count <= 0) loose.splice(i, 1);
    }
    // On the land the loose goods are the board's: he carries those on the grant the same way.
    const board = land();
    if (!board?.goods || !board.carry) return;
    for (const good of board.goods()) {
      if (good.state === 'held' || good.x < grant.x || good.z < grant.z || good.x >= grant.x + grant.width || good.z >= grant.z + grant.depth) continue;
      const byDistance = boxes.map((box) => ({ box, d: Math.abs(box.x - good.x) + Math.abs(box.z - good.z) })).sort((a, b) => a.d - b.d);
      for (const { box } of byDistance) if (board.carry(good.id, box.id)) break;
    }
  }

  /** A pusher shoves a good in front of it one block on. Arms cut and saw. Both run at their shaft's speed. */
  function work(dt: number): void {
    for (const part of parts) {
      if (part.speed <= 0) continue;
      if (part.kind === 'pusher') {
        part.work += dt * part.speed;
        if (part.work < PUSH_STEP) continue;
        part.work = 0;
        const [fx, fz] = frontOf(part);
        const [dx, dz] = FRONT[part.quarterTurns & 3];
        // On the land it shoves a Gearling standing in front of it: the board's ways are 0 east, 1 south, 2 west, 3 north.
        if (onLand(fx, fz)) land()?.shove?.(fx, fz, (part.quarterTurns + 3) & 3);
        for (const good of loose) {
          if (Math.floor(good.x) !== fx || Math.floor(good.z) !== fz || Math.abs(good.y - part.y) > 1.5) continue;
          good.x += dx; good.z += dz;
          good.y = restY(Math.floor(good.x), Math.floor(good.z), good.y + 1);
        }
      } else if (part.kind === 'harvester_arm') {
        part.work += dt * part.speed;
        if (part.work < ARM_STEP) continue;
        part.work = 0;
        const [fx, fz] = frontOf(part);
        // On the land the board cuts the crop, and what it gives is a good on the board.
        if (onLand(fx, fz)) {
          land()?.cut?.(fx, fz);
          continue;
        }
        if (looseOn(fx, fz, part.y) >= PILE) continue;
        const gave = sys.crops?.cut?.(fx, part.y - 1, fz);
        if (gave) for (const stack of gave) drop(stack.id, stack.count, { x: fx + 0.5, y: part.y, z: fz + 0.5 });
      } else if (part.kind === 'clapper') {
        part.work += dt * part.speed;
        if (part.work < CLAP_STEP) continue;
        part.work = 0;
        // The creatures of the land hear it. Off the land nothing listens.
        if (onLand(part.x, part.z)) land()?.sound?.(part.x, part.z, CLAP_RADIUS);
        events.emit('machine.clap', { part: part.id, x: part.x, y: part.y, z: part.z });
      } else if (part.kind === 'saw_arm') {
        part.work += dt * part.speed;
        if (part.work < SAW_STEP) continue;
        part.work = 0;
        const [fx, fz] = frontOf(part);
        for (let dy = 0; dy <= 2; dy++) {
          const tree = sys.trees?.at(fx, part.y + dy, fz);
          if (tree && !tree.protected && sys.trees.fell(tree.x, tree.y, tree.z)) break;
        }
      }
    }
  }

  // ------------------------------------------------------------------------------------ ditches

  function fill(hole: Hole): void {
    hole.wet = true;
    world.setBlock(hole.x, hole.y, hole.z, WATER);

  }

  function flow(): void {
    for (const hole of holes) {
      // On the land the board decides which holes hold water, and writes it.
      if (hole.wet || onLand(hole.x, hole.z)) continue;
      if (isWater(hole.x, hole.y + 1, hole.z)) {
        fill(hole);
        continue;
      }
      for (const [dx, dz] of FRONT) {
        if (isWater(hole.x + dx, hole.y, hole.z + dz) || isWater(hole.x + dx, hole.y + 1, hole.z + dz)) {
          fill(hole);
          break;
        }
      }
    }
    // The quest of the first day: a ditch from the pond that reaches the field. It counts while that step is open.
    // With a land the board counts it instead (`farm.soil.earned`), and this special case is gone.
    if (land() || flags.get(FLAG.questStep('ground')) !== 'ditch') return;
    for (const hole of holes) {
      if (!hole.wet) continue;
      for (const [dx, dz] of FRONT) {
        if (world.getBlock(hole.x + dx, hole.y, hole.z + dz) === TILLED) flags.set(FLAG.step('ground', 'ditch'), true);
      }
    }
  }

  /** The hole whose bed a click on a ditch reaches: the water itself, or the block under it. */
  function wetHoleAt(x: number, y: number, z: number): Hole | undefined {
    const wet = (h: Hole | undefined): Hole | undefined => h && (isWater(h.x, h.y, h.z) || (land()?.water?.(h.x, h.z) ?? false)) ? h : undefined;
    return world.getBlock(x, y, z) === WATER ? wet(holeAt.get(cellKey(x, y, z))) : wet(holeAt.get(cellKey(x, y + 1, z)));
  }

  /** Off the land every wet ditch deepens; on it only a ditch's end, where the water has nowhere to go. */
  function deepens(hole: Hole): boolean {
    if (!onLand(hole.x, hole.z)) return true;
    const board = land();
    return board?.water?.(hole.x, hole.z) === true && board.flowing?.(hole.x, hole.z) === false && board.tile?.(hole.x, hole.z)?.surface !== 'spring';
  }

  /** The spade digs the bed of a wet ditch, once: the ditch is a block deeper there, and the bed gives up a stone. */
  function deepen(hole: Hole): void {
    const bed = { x: hole.x, y: hole.y - 1, z: hole.z };
    if (deep.has(cellKey(hole.x, hole.y, hole.z))) {
      events.emit('toast', { text: 'This ditch is as deep as a spade goes.' });
      return;
    }
    const id = world.getBlock(bed.x, bed.y, bed.z);
    if (!DIGGABLE.has(id)) {
      events.emit('toast', { text: 'The spade hits rock.' });
      return;
    }
    world.setBlock(bed.x, bed.y, bed.z, AIR);
    holeAt.delete(cellKey(hole.x, hole.y, hole.z));
    hole.y = bed.y;
    hole.wet = false;
    holeAt.set(cellKey(hole.x, hole.y, hole.z), hole);
    deep.add(cellKey(hole.x, hole.y, hole.z));
    events.emit('block.broken', { x: bed.x, y: bed.y, z: bed.z, id, by: 'player' });
    if (sys.inventory.add('stone', 1, { x: bed.x + 0.5, y: bed.y + 1, z: bed.z + 0.5 }) === 0) {
      events.emit('toast', { text: 'The spade turns up a stone from the ditch bed.' });
    }
    flow();
  }

  function dig(context: UseContext): boolean {
    const { hit, held } = context;
    if (!hit || held?.id !== 'spade' || game.player.busy) return false;
    const { x, y, z } = hit;
    const ditch = wetHoleAt(x, y, z);
    if (ditch && deepens(ditch)) {
      deepen(ditch);
      return true;
    }
    if (!DIGGABLE.has(world.getBlock(x, y, z)) || world.getBlock(x, y + 1, z) !== AIR) return false;
    if (sys.region?.isProtected(x, y, z)) {
      events.emit('toast', { text: 'This belongs to the town.' });
      return true;
    }
    if (sys.crops?.at(x, y, z)) {
      events.emit('toast', { text: 'Something is growing there.' });
      return true;
    }
    // Primary keeps the actions system's hold duration and drops.
    if (context.button === 'primary') return false;
    world.setBlock(x, y, z, AIR);
    const hole: Hole = { x, y, z, wet: false };
    holes.push(hole);
    holeAt.set(cellKey(x, y, z), hole);
    events.emit('block.broken', { x, y, z, id: blockId('dirt'), by: 'player' });
    flow();
    return true;
  }

  /**
   * A wheel, a shaft or a chute is set on water's top: a click on a ditch, or on the bed under its water, stands
   * it in the air over the water. Everything else on water is left to the usual placing, which wants ground.
   */
  function setOnWater(context: UseContext): boolean {
    const { hit, held } = context;
    if (context.button !== 'secondary' || !hit || !held || game.player.busy) return false;
    if (!ON_WATER.has(held.id)) return false;
    let x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
    if (world.getBlock(hit.x, hit.y, hit.z) === WATER) { x = hit.x; y = hit.y + 1; z = hit.z; }
    else if (world.getBlock(x, y, z) === WATER) y += 1;
    if (world.getBlock(x, y - 1, z) !== WATER || world.getBlock(x, y, z) !== AIR) return false;
    if (Math.hypot(x + 0.5 - game.player.pos.x, z + 0.5 - game.player.pos.z) > 6) return false;
    const turns = (Math.round(game.player.facing / (Math.PI / 2)) + 2) & 3;
    if (!sys.placeables?.place(held.id, x, y, z, turns)) return false;
    sys.inventory.remove(held.id, 1);
    return true;
  }

  // The held breaker emits this synchronously, before awarding drops. Secondary dig
  // already registered its hole, so the same event cannot add it twice.
  events.on('block.broken', ({ x, y, z, id, by }) => {
    if (by !== 'player' || sys.inventory.held()?.id !== 'spade' || !DIGGABLE.has(id)
      || holeAt.has(cellKey(x, y, z)) || world.getBlock(x, y, z) !== AIR
      || world.getBlock(x, y + 1, z) !== AIR || sys.region?.isProtected(x, y, z)) return;
    const hole: Hole = { x, y, z, wet: false };
    holes.push(hole);
    holeAt.set(cellKey(x, y, z), hole);
    flow();
  });

  events.on('block.placed', ({ x, y, z, id }) => {
    const hole = holeAt.get(cellKey(x, y, z));
    if (!hole || id === WATER) return;
    holeAt.delete(cellKey(x, y, z));
    holes.splice(holes.indexOf(hole), 1);
  });
  events.on('placeable.placed', ({ kind, x, y, z }) => {
    dirty = true;
    if (kind === 'chute' && !turning) faceChute(x, y, z);
    // A water clock set on the land starts on the board at its beat.
    if (kind === 'water_clock' && onLand(x, z)) land()?.setBeat?.(x, z, CLOCK_START);
  });

  /**
   * A chute laid at the end of a line carries the line on. One laid beside a chest, and fed by no chute, faces away
   * from it. Otherwise it keeps the way the player faced.
   */
  function faceChute(x: number, y: number, z: number): void {
    const placed = sys.placeables?.at(x, y, z);
    if (!placed || placed.kind !== 'chute' || !sys.placeables.turn) return;
    let turns = -1;
    for (let q = 0; q < 4 && turns < 0; q++) {
      const [dx, dz] = FRONT[q];
      for (let dy = -1; dy <= 1; dy++) {
        const feeder = sys.placeables.at(x - dx, y + dy, z - dz);
        if (feeder?.kind === 'chute' && (feeder.quarterTurns & 3) === q) { turns = q; break; }
      }
    }
    for (let q = 0; q < 4 && turns < 0; q++) {
      const [dx, dz] = FRONT[q];
      if (CHEST_KINDS[sys.placeables.at(x - dx, y, z - dz)?.kind ?? '']) turns = q;
    }
    if (turns >= 0 && turns !== (placed.quarterTurns & 3)) sys.placeables.turn(placed.id, turns);
  }
  // The gearling that jammed a wheel goes home by morning.
  events.on('day.started', () => jams.clear());
  events.on('slept', () => jams.clear());

  function onUse(placed: Placed): void {
    if (placed.kind === 'lever') {
      const on = !(levers.get(placed.id) ?? true);
      levers.set(placed.id, on);
      events.emit('toast', { text: on ? 'The lever is up. Its shaft runs.' : 'The lever is down. Everything on its shaft stops.' });
      evaluate();
    } else if (placed.kind === 'sensor') {
      const now = sensors.get(placed.id) ?? 'creature';
      const next = SENSOR_MODES[(SENSOR_MODES.indexOf(now) + 1) % SENSOR_MODES.length];
      sensors.set(placed.id, next);
      events.emit('toast', { text: `The sensor runs its shaft while it sees ${SENSOR_WORDS[next]}.` });
      evaluate();
    } else if (placed.kind === 'hatch' && onLand(placed.x, placed.z)) {
      // On the land a pulled hatch shuts for a moment, and so does every hatch touching it.
      land()?.pull?.(placed.x, placed.z);
    } else if (placed.kind === 'hatch') {
      const part = byId.get(placed.id);
      if (part && part.shaft >= 0 && members[part.shaft].some((m) => PART_RULES[m.kind].switch)) {
        events.emit('toast', { text: 'A lever on its shaft works this hatch.' });
      } else {
        hatches.set(placed.id, !(hatches.get(placed.id) ?? false));
      }
    } else if (placed.kind === 'floodgate') {
      if (!onLand(placed.x, placed.z) || !land()?.pull?.(placed.x, placed.z)) events.emit('toast', { text: 'A floodgate holds back the water of a ditch on your land.' });
    } else if (placed.kind === 'water_clock') {
      const now = clocks.get(placed.id) ?? CLOCK_START;
      const beat = CLOCK_BEATS[((CLOCK_BEATS as readonly number[]).indexOf(now) + 1) % CLOCK_BEATS.length];
      clocks.set(placed.id, beat);
      if (onLand(placed.x, placed.z)) land()?.setBeat?.(placed.x, placed.z, beat);
      events.emit('toast', { text: `The clock tips every ${beat} seconds.` });
    } else if (placed.kind === 'chute' && sys.inventory.held()?.id === 'chute') {
      // The chute in hand turns a chute a quarter, for bends.
      turning = true;
      sys.placeables.turn?.(placed.id, placed.quarterTurns + 1);
      turning = false;
      dirty = true;
    } else if (placed.kind === 'chute') {
      events.emit('ui.open', { panel: 'chute', detail: store.api.lineOf(placed.id)?.id ?? placed.id });
    } else if (placed.kind === 'storehouse') {
      events.emit('ui.open', { panel: 'storehouse', detail: placed.id });
    } else if (CHEST_KINDS[placed.kind]) {
      events.emit('ui.open', { panel: 'collector', detail: placed.id });
    }
  }

  const api: MachinesApi = {
    parts: () => parts,
    turning() {
      for (const part of parts) if (part.kind === 'waterwheel' && part.state === 'working') return true;
      return false;
    },
    part: (id) => byId.get(id),
    shafts: () => shafts,
    sprinkled: (x, y, z) => sprinkled.get(cellKey(x, y, z)) ?? 0,
    holes: () => holes,
    hole: (x, y, z) => holeAt.get(cellKey(x, y, z)),
    loose: () => loose,
    drop,
    chest(id) {
      if (!CHEST_KINDS[byId.get(id)?.kind ?? ''] && !store.api.chests().some((c) => c.id === id)) return null;
      return store.api.contents(id).map((s) => ({ id: s.good, count: s.count }));
    },
    empty(id) {
      const bag = sys.inventory;
      if (!bag) return 0;
      let moved = 0, full = false;
      for (const stack of [...store.api.contents(id)]) {
        const fits = stack.count - bag.add(stack.good, stack.count);
        if (fits < stack.count) full = true;
        moved += store.api.take(id, stack.good, fits);
      }
      if (full && moved === 0) events.emit('toast', { text: 'Your bag is full.' });
      return moved;
    },
    /** The small chest's room. A big chest holds `store.holds(id)`. */
    chestSize: 40,
    store: store.api,
    jam(wheelId) {
      const wheel = byId.get(wheelId);
      if (wheel?.kind !== 'waterwheel' || onLand(wheel.x, wheel.z)) return;
      jams.set(wheelId, JAM_SECONDS);
      evaluate();
    },
    jammed: (wheelId) => { const wheel = byId.get(wheelId); return wheel ? jammedNow(wheel) : jams.has(wheelId); },
    lever: (id) => levers.get(id) ?? true,
    sensor: (id) => sensors.get(id) ?? null,
    hatchOpen(id) {
      const part = byId.get(id);
      if (!part) return false;
      if (part.shaft >= 0 && members[part.shaft].some((m) => PART_RULES[m.kind].switch)) return shafts[part.shaft].on;
      return hatches.get(id) ?? false;
    },
    mark(id, state) {
      marks.set(id, state);
      const part = byId.get(id);
      if (part && !PART_RULES[part.kind].carries) setState(part, state);
    },
    wheelPower,
  };

  const system: SimSystem = {
    step(dt) {
      // On the land a hole is wet where the board has water.
      const board = land();
      if (board) for (const hole of holes) if (onLand(hole.x, hole.z)) hole.wet = board.water?.(hole.x, hole.z) ?? false;
      if (!wired && sys.actions && sys.placeables?.onUse) {
        sys.actions.addHandler(dig);
        sys.actions.addHandler(setOnWater);
        sys.placeables.onUse(onUse);
        wired = true;
      }
      if (dirty || (sys.placeables?.all().length ?? 0) !== seenCount) {
        rebuild();
        evaluate();
      }
      for (const [id, left] of jams) {
        if (left - dt <= 0) jams.delete(id);
        else jams.set(id, left - dt);
      }
      tick += dt;
      if (tick >= TICK) {
        tick = 0;
        evaluate();
        flow();
      }
      store.step();
      moveGoods();
      spill();
      carryYard(dt);
      work(dt);
      spray += dt;
      if (spray >= SPRAY_EVERY) {
        spray = 0;
        for (const part of parts) if (part.kind === 'sprinkler' && part.state !== 'off' && part.speed > 0) events.emit('sprinkler.ran', { x: part.x, y: part.y, z: part.z, reach: 1 });
      }
    },
    save(): MachinesSave {
      return {
        version: 2,
        holes: holes.map((h) => [h.x, h.y, h.z, h.wet]),
        levers: [...levers],
        sensors: [...sensors],
        hatches: [...hatches],
        store: store.save(),
        loose: loose.map((g) => [g.item, g.count, g.x, g.y, g.z]),
        jams: [...jams],
        deep: [...deep],
        clocks: [...clocks],
      };
    },
    load(data) {
      const save = data as Partial<MachinesSave> | null;
      holes.length = 0;
      holeAt.clear();
      for (const [x, y, z, wet] of save?.holes ?? []) {
        const hole = { x, y, z, wet };
        holes.push(hole);
        holeAt.set(cellKey(x, y, z), hole);
      }
      levers.clear();
      for (const [id, on] of save?.levers ?? []) levers.set(id, on);
      sensors.clear();
      for (const [id, mode] of save?.sensors ?? []) sensors.set(id, mode);
      hatches.clear();
      for (const [id, open] of save?.hatches ?? []) hatches.set(id, open);
      store.load(save?.store ?? null, save?.chests);
      loose.length = 0;
      for (const [item, count, x, y, z] of save?.loose ?? []) loose.push({ id: nextLoose++, item, count, x, y, z });
      jams.clear();
      for (const [id, left] of save?.jams ?? []) jams.set(id, left);
      deep.clear();
      for (const cell of save?.deep ?? []) deep.add(cell);
      clocks.clear();
      for (const [id, beat] of save?.clocks ?? []) clocks.set(id, beat);
      damping.clear();
      parts.length = 0;
      byId.clear();
      dirty = true;
    },
  };

  return { api, system };
}

export function install(kernel: Kernel): void {
  const { api, system } = createMachines(kernel.game);
  kernel.add('machines', api, system);
}
