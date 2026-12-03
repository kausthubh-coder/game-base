// Going through a door into a room of its own and back, as rules. Behind `?interiors=` only: the view
// src/game/views/interior.view.ts installs this with `kernel.addPlain`, so a game without the flag never steps
// it and its save never holds it.
//
// While the hero is inside, their body in the world waits on the doorstep where they pressed E, and the hero
// walks the room's grid here instead. The world's time, farms and people go on as they would with the hero
// standing at the door. Leaving hands the view the pose to put the body back in: the same place and facing.
//
//   outside --E at the door--> going in (dark) --> inside --walk onto D, or E at it--> going out (dark) --> outside
//
// The interact system is wrapped while this is installed: inside, its `nearest` and `act` are the room's things,
// its keeper and its door, so the shell's E key and the HUD's prompt work unchanged and nothing outside answers.

import type { Game, Interactable, SimSystem } from '../api.sim.ts';
import type { Kernel } from '../kernel.sim.ts';
import { facingOf } from '../move.sim.ts';
import { ROOMS, WORLD_ROOMS, cellAt, DOOR, doorOf, isSolid, type RoomDef, type RoomId } from './rooms.sim.ts';

/** Seconds the picture takes to go dark, and again to come back. */
export const FADE = 0.4;
/** Blocks a second inside: the hero's walk, and with Shift held. */
export const WALK = 4.4;
export const SOFT = 2.0;
/** The hero's half width against the room's walls. */
export const BODY = 0.3;
/** Within this many blocks of a thing or the keeper, its prompt shows. */
export const REACH = 1.5;
/** The keeper's half width: the hero walks round them, not through. */
export const KEEPER = 0.35;
/** Within this many blocks east or west of the door's middle, walking at the door draws the hero into it. */
export const FUNNEL = 0.9;
/** The keeper counts as home when their actor in the world is this close to the room's door. */
export const HOME = 16;

export interface Pose {
  x: number;
  y: number;
  z: number;
  facing: number;
}

/** The hero in a room. `x` and `z` are the room's blocks. */
export interface Inside {
  room: RoomId;
  x: number;
  z: number;
  facing: number;
  /** True while they walked this step: the view plays the walk. */
  moving: boolean;
  /** Where the body waits in the world, and where leaving puts it. */
  back: Pose;
}

/** Why the door will not open now, or null when it will. */
export type Refusal = 'talking' | 'fighting' | 'fading' | 'inside' | 'outside';

export interface InteriorsApi {
  /** The hero in a room, or null while they are in the world (going in counts as the world until it is dark). */
  inside(): Readonly<Inside> | null;
  /** 0 is clear, 1 is black. */
  fade(): number;
  /** True while the picture is going dark or coming back from it. */
  fading(): boolean;
  /** Why the door would refuse now, or null. Inside, about the way out; outside, about the way in. */
  refusal(): Refusal | null;
  /** Goes in through this room's door from where the hero stands. False when refused. */
  enter(room: RoomId): boolean;
  /** Goes out through the door. False when refused. */
  leave(): boolean;
  /** One step of walking in the room: `x` east and `z` south, each -1 to 1, for `dt` seconds. Nothing outside or while fading. */
  walk(x: number, z: number, dt: number, soft?: boolean): void;
  /** Inside: the nearest of the room's things, its keeper and its door within reach, or null. */
  nearest(): Interactable | null;
  /** The pose to put the body back in after leaving, once: the view takes it and clears it. */
  takeReturn(): Pose | null;
  /** True when the room's keeper is home, so they stand inside. */
  keeperHome(room: RoomId): boolean;
  /** Where the room's doorway is in the world: where its prompt is reached from. */
  doorAt(room: RoomId): { x: number; y: number; z: number };
  readonly rooms: Readonly<Record<RoomId, RoomDef>>;
}

export interface InteriorsOptions {
  /** Whether a person is home. Left out: their actor in the world is within HOME of the door. */
  home?: (room: RoomDef) => boolean;
}

type Phase = { kind: 'idle' } | { kind: 'in'; t: number; room: RoomId; back: Pose } | { kind: 'out'; t: number } | { kind: 'clear'; t: number };

interface Saved {
  room: string;
  x: number;
  z: number;
  facing: number;
  back: Pose;
}

const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const isPose = (p: unknown): p is Pose => {
  const q = p as Partial<Pose> | null;
  return !!q && isNumber(q.x) && isNumber(q.y) && isNumber(q.z) && isNumber(q.facing);
};

/** The system with no kernel: for tests, and for `install`. */
export function createInteriors(game: Game, options: InteriorsOptions = {}): { api: InteriorsApi; system: SimSystem } {
  let inside: Inside | null = null;
  let phase: Phase = { kind: 'idle' };
  let returning: Pose | null = null;
  const doors = new Map<RoomId, { x: number; y: number; z: number }>();

  function doorAt(id: RoomId): { x: number; y: number; z: number } {
    let at = doors.get(id);
    if (!at) {
      const door = ROOMS[id].door;
      const place = game.systems.region?.place(door.place);
      at = place ? { x: place.at.x + door.x, y: place.at.y, z: place.at.z + door.z } : { x: 0, y: 0, z: 0 };
      if (place) doors.set(id, at);
    }
    return at;
  }

  function keeperHome(id: RoomId): boolean {
    const room = ROOMS[id];
    if (!room.keeper) return false;
    if (options.home) return options.home(room);
    const actor = game.actors.get(`npc:${room.keeper.npc}`);
    if (!actor || !actor.visible) return false;
    const door = doorAt(id);
    return Math.hypot(actor.pos.x - door.x, actor.pos.z - door.z) <= (room.keeper.homeRadius ?? HOME);
  }

  function refusal(): Refusal | null {
    if (phase.kind === 'in' || phase.kind === 'out') return 'fading';
    if (game.player.busy || game.systems.talk?.active) return 'talking';
    const fights = (game.systems as { fights?: { active(): number | null } }).fights;
    if (fights && fights.active() !== null) return 'fighting';
    return null;
  }

  function enter(id: RoomId): boolean {
    if (inside || refusal() !== null || !ROOMS[id]) return false;
    const p = game.player;
    phase = { kind: 'in', t: 0, room: id, back: { x: p.pos.x, y: p.pos.y, z: p.pos.z, facing: p.facing } };
    return true;
  }

  function leave(): boolean {
    if (!inside || refusal() !== null) return false;
    phase = { kind: 'out', t: 0 };
    return true;
  }

  /** The step that it is dark: the switch itself. */
  function arrive(id: RoomId, back: Pose): void {
    const room = ROOMS[id];
    inside = { room: id, x: room.spawn.x, z: room.spawn.z, facing: room.spawn.facing, moving: false, back };
  }

  function depart(): void {
    if (!inside) return;
    returning = { ...inside.back };
    inside = null;
  }

  function walk(x: number, z: number, dt: number, soft = false): void {
    if (!inside) return;
    inside.moving = false;
    // Not while the picture is dark or coming back, nor in a conversation.
    if (phase.kind !== 'idle' || game.player.busy) return;
    const length = Math.hypot(x, z);
    if (length < 0.05) return;
    const room = ROOMS[inside.room];
    const speed = (soft ? SOFT : WALK) * Math.min(1, length);
    const dx = (x / length) * speed * dt, dz = (z / length) * speed * dt;
    // Walking at the door from a little to one side: drawn into the doorway, so a one-block door is easy to find.
    const door = doorOf(room);
    let ax = dx;
    if (dz > 0 && Math.abs(inside.x - door.x) < FUNNEL && door.z - inside.z < 1.5) {
      const pull = door.x - inside.x;
      ax += Math.sign(pull) * Math.min(Math.abs(pull), speed * dt);
    }
    // One axis at a time, so the hero slides along a wall, and up against it.
    const keeper = room.keeper && keeperHome(room.id) ? room.keeper : null;
    inside.x = slide(room, inside.x, inside.z, ax, true, keeper);
    inside.z = slide(room, inside.x, inside.z, dz, false, keeper);
    inside.facing = facingOf(x, z);
    inside.moving = true;
    // On the door's cell, past its middle: out, as a door in Pokemon is walked through.
    if (cellAt(room, inside.x, inside.z) === DOOR && inside.z - Math.floor(inside.z) > 0.35 && dz > 0) leave();
  }

  // ---------------------------------------------------------------- the prompts inside
  const here = (): Interactable['pos'] => () => game.player.pos;
  const targets = new Map<string, Interactable>();
  function target(id: string, prompt: () => string | null, act: () => void): Interactable {
    let t = targets.get(id);
    if (!t) targets.set(id, (t = { id, pos: here(), radius: Infinity, prompt, act }));
    return t;
  }

  /** The nearest thing within reach in the room, the keeper and the door among them. */
  function roomNearest(): Interactable | null {
    if (!inside || phase.kind !== 'idle' && phase.kind !== 'clear' || game.player.busy) return null;
    const room = ROOMS[inside.room];
    let best: Interactable | null = null, bestD = REACH;
    const consider = (x: number, z: number, t: () => Interactable): void => {
      const d = Math.hypot(x - inside!.x, z - inside!.z);
      if (d < bestD) { bestD = d; best = t(); }
    };
    const door = doorOf(room);
    consider(door.x, door.z, () => target(`interior:${room.id}:door`, () => 'Go outside', () => { leave(); }));
    for (const thing of room.things) {
      consider(thing.x, thing.z, () => target(`interior:${room.id}:${thing.id}`, () => thing.prompt, () => game.events.emit('toast', { text: thing.says })));
    }
    const keeper = room.keeper;
    if (keeper && keeperHome(room.id)) {
      const name = game.systems.people?.get(keeper.npc)?.name ?? keeper.npc;
      consider(keeper.x, keeper.z + 1, () => target(`interior:${room.id}:keeper`, () => `Talk to ${name}`, () => {
        // Turn to them, as the hero does in the world.
        if (inside) inside.facing = facingOf(keeper.x - inside.x, keeper.z - inside.z);
        game.systems.talk?.talkTo(keeper.npc);
      }));
    }
    return best;
  }

  const api: InteriorsApi = {
    inside: () => inside,
    fade() {
      if (phase.kind === 'in' || phase.kind === 'out') return Math.min(1, phase.t / FADE);
      if (phase.kind === 'clear') return Math.max(0, 1 - phase.t / FADE);
      return 0;
    },
    fading: () => phase.kind !== 'idle',
    refusal() {
      return refusal();
    },
    enter,
    leave,
    walk,
    nearest: roomNearest,
    takeReturn() {
      const r = returning;
      returning = null;
      return r;
    },
    keeperHome,
    doorAt,
    rooms: ROOMS,
  };

  // Fresh, so the door's prompt knows when it may show.
  const doorTargets: Interactable[] = [];
  function addDoors(): void {
    const interact = game.systems.interact;
    if (!interact || doorTargets.length > 0 || !game.systems.region) return;
    for (const room of WORLD_ROOMS) {
      const t: Interactable = {
        id: `interior:door:${room.id}`,
        pos: () => doorAt(room.id),
        radius: room.door.reach,
        prompt: () => (inside || refusal() !== null ? null : `Go into ${room.name}`),
        act: () => { enter(room.id); },
      };
      doorTargets.push(t);
      interact.add(t);
    }
  }

  const system: SimSystem = {
    step(dt) {
      addDoors();
      if (phase.kind === 'in') {
        phase.t += dt;
        if (phase.t >= FADE) { arrive(phase.room, phase.back); phase = { kind: 'clear', t: 0 }; }
      } else if (phase.kind === 'out') {
        phase.t += dt;
        if (phase.t >= FADE) { depart(); phase = { kind: 'clear', t: 0 }; }
      } else if (phase.kind === 'clear') {
        phase.t += dt;
        if (phase.t >= FADE) phase = { kind: 'idle' };
      }
      // Build mode draws in the world, which is not there while the hero is inside.
      if (inside) game.systems.build?.setActive(false);
    },
    save() {
      // Going in or out is saved as where it is going: the body is at the door either way.
      if (!inside || phase.kind === 'out') return null;
      const s: Saved = { room: inside.room, x: inside.x, z: inside.z, facing: inside.facing, back: { ...inside.back } };
      return s;
    },
    load(data) {
      inside = null;
      phase = { kind: 'idle' };
      returning = null;
      const s = data as Partial<Saved> | null;
      if (!s || typeof s.room !== 'string' || !(s.room in ROOMS) || !isNumber(s.x) || !isNumber(s.z) || !isNumber(s.facing) || !isPose(s.back)) return;
      const room = ROOMS[s.room as RoomId];
      // A spot that is no longer floor (the room was redrawn) is the door's.
      const ok = !isSolid(room, s.x - BODY, s.z - BODY) && !isSolid(room, s.x + BODY, s.z + BODY);
      inside = { room: room.id, x: ok ? s.x : room.spawn.x, z: ok ? s.z : room.spawn.z, facing: s.facing, moving: false, back: { ...s.back } };
      // Come back into the picture from dark, as after a door.
      phase = { kind: 'clear', t: 0 };
    },
  };

  return { api, system };
}

/** Where a move of `d` along one axis ends: all of it, or flush against the wall in the way, or short of the keeper. */
function slide(room: RoomDef, x: number, z: number, d: number, alongX: boolean, keeper: { x: number; z: number } | null): number {
  const from = alongX ? x : z;
  const at = (v: number): boolean => (alongX ? clear(room, v, z, keeper) : clear(room, x, v, keeper));
  if (d === 0 || at(from + d)) return from + d;
  // The wall's cell is the one the body's leading edge would enter; stop a hair short of its face.
  const edge = d > 0 ? Math.floor(from + d + BODY) - BODY - 1e-4 : Math.floor(from + d - BODY) + 1 + BODY + 1e-4;
  return (d > 0 ? edge > from : edge < from) && at(edge) ? edge : from;
}

/** True when the hero's body fits here: clear of solid cells, and of the keeper while they are home. */
function clear(room: RoomDef, x: number, z: number, keeper: { x: number; z: number } | null): boolean {
  if (keeper && Math.hypot(x - keeper.x, z - keeper.z) < BODY + KEEPER) return false;
  return !isSolid(room, x - BODY, z - BODY) && !isSolid(room, x + BODY, z - BODY) && !isSolid(room, x - BODY, z + BODY) && !isSolid(room, x + BODY, z + BODY);
}

/**
 * Adds the system to a kernel as `interiors` and wraps its interact system, so inside only the room answers E.
 * Call it after the kernel's systems are installed. Returns the api: it is not on `game.systems`.
 */
export function install(kernel: Kernel, options: InteriorsOptions = {}): InteriorsApi {
  const game = kernel.game;
  const { api, system } = createInteriors(game, options);
  kernel.addPlain('interiors', system);
  const interact = game.systems.interact;
  if (interact) {
    const nearest = interact.nearest.bind(interact), act = interact.act.bind(interact);
    // Inside, and while the picture is dark either way, nothing in the world answers.
    const away = (): boolean => api.inside() !== null || api.fading();
    interact.nearest = () => (away() ? api.nearest() : nearest());
    interact.act = () => {
      if (!away()) return act();
      const t = api.nearest();
      if (!t) return false;
      t.act();
      return true;
    };
  }
  return api;
}
