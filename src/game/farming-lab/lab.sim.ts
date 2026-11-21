// Standalone fixed-step experiment. Example names are used only to place the initial terrain.
import { crops } from '../content/crops.ts';
import { STEP } from '../kernel.sim.ts';
import {
  WIDTH,
  DEPTH,
  cell,
  point,
  neighbors,
  inside,
  createBoard,
  groundFor,
  type Ground,
  type Layout,
} from './board.sim.ts';
import {
  clusters,
  emptyCounts,
  emptyTotals,
  recentTicks,
  type Good,
  type OutcomeKind,
  type Outcome,
} from './outcomes.sim.ts';

export { WIDTH, DEPTH };
export type { Layout, Tile } from './board.sim.ts';
export type Tool =
  | 'dig'
  | 'roof'
  | 'fence'
  | 'stone'
  | 'seed'
  | 'chest'
  | 'lower'
  | 'clear'
  | 'gather';
type Behavior = 'searching' | 'walking' | 'settling' | 'shedding' | 'resting' | 'startled';
type Mob = { x: number; z: number; state: Behavior };
interface Drop {
  x: number;
  z: number;
  item: Good;
  count: number;
  id: number;
  origin: number;
  born: number;
  tended: boolean;
}
const wheat = crops.find((c) => c.id === 'wheat')!;
const ripe = wheat.stages - 1;
const stageTicks = Math.round(wheat.secondsPerStage / (100 * STEP));

export function createLab(layout: Layout = 'starter') {
  const tiles = groundFor(layout);
  const board = createBoard(tiles);
  const mob: Mob = { x: 5, z: 1, state: 'searching' };
  const drops: Drop[] = [];
  const events: Outcome[] = [];
  const storage = tiles.map(emptyCounts);
  const bag = emptyCounts();
  let totals = emptyTotals(),
    tick = 0,
    nextId = 1,
    phase = 0,
    destination = -1;
  let route: number[] = [];
  const here = () => cell(Math.round(mob.x), Math.round(mob.z));
  const walkable = (i: number) => tiles[i].fixture === 'none' && !tiles[i].wet;
  const bed = (i: number) => tiles[i].moss && walkable(i);
  const occupied = (i: number) =>
    drops.some((d) => cell(d.x, d.z) === i && d.item === 'moss_fiber');

  function pathToBed(start: number) {
    const via = new Map<number, number>([[start, -1]]),
      queue = [start];
    for (let n = 0; n < queue.length; n++) {
      const i = queue[n];
      if (bed(i) && !occupied(i)) {
        const path = [];
        for (let at = i; at !== start; at = via.get(at)!) path.push(at);
        return { goal: i, path: path.reverse() };
      }
      for (const j of neighbors[i]) {
        if (via.has(j) || !walkable(j) || Math.abs(tiles[i].height - tiles[j].height) > 1) continue;
        via.set(j, i);
        queue.push(j);
      }
    }
    return null;
  }

  function record(kind: OutcomeKind, d: Drop, at: number) {
    events.push({
      kind,
      tick,
      item: d.item,
      count: d.count,
      origin: d.origin,
      id: d.id,
      at,
      tended: d.tended,
    });
    totals[kind][d.item] += d.count;
  }
  function emit(item: Good, count: number, i: number) {
    const d = {
      ...point(i),
      item,
      count,
      id: nextId++,
      origin: i,
      born: tick,
      tended:
        tiles[i].crop >= 0 ||
        tiles[i].cover === 'roof' ||
        tiles[i].laidStone ||
        neighbors[i].some((j) => tiles[j].wet && tiles[j].surface === 'ditch' && tiles[j].modified),
    };
    drops.push(d);
    record('produced', d, i);
  }
  function collect(index: number, kind: 'hand' | 'chest', at: number) {
    if (kind === 'hand') bag[drops[index].item] += drops[index].count;
    record(kind, drops[index], at);
    drops.splice(index, 1);
  }
  function change(state: Behavior) {
    mob.state = state;
    phase = 0;
  }
  function creature() {
    phase++;
    if (destination >= 0 && !bed(destination)) {
      destination = -1;
      route = [];
      change('startled');
    }
    switch (mob.state) {
      case 'startled':
        if (phase >= 12) change('searching');
        break;
      case 'searching': {
        if (phase !== 1 && phase % 6 !== 0) break;
        const found = pathToBed(here());
        if (found) {
          destination = found.goal;
          route = found.path;
          change(route.length ? 'walking' : 'settling');
        }
        break;
      }
      case 'walking': {
        const next = route[0];
        if (!walkable(next)) {
          destination = -1;
          change('searching');
          break;
        }
        const p = point(next),
          dx = p.x - mob.x,
          dz = p.z - mob.z,
          distance = Math.hypot(dx, dz);
        const stride = STEP * 2.4;
        if (distance <= stride) {
          Object.assign(mob, p);
          route.shift();
          if (!route.length) change('settling');
        } else {
          mob.x += (stride * dx) / distance;
          mob.z += (stride * dz) / distance;
        }
        break;
      }
      case 'settling':
        if (phase >= 24) change('shedding');
        break;
      case 'shedding':
        if (phase === 6) emit('moss_fiber', 1, destination);
        if (phase >= 15) change('resting');
        break;
      case 'resting':
        if (phase >= 34 && !occupied(destination)) change('settling');
        break;
    }
  }

  function transport() {
    for (let k = drops.length - 1; k >= 0; k--) {
      const d = drops[k];
      if (tick - d.born < 18) continue; // Show the good at the place it fell before the current catches it.
      const i = cell(d.x, d.z),
        t = tiles[i];
      const chest = t.wet
        ? neighbors[i].find((j) => tiles[j].fixture === 'chest' && tiles[j].height === t.height)
        : undefined;
      if (chest !== undefined) {
        storage[chest][d.item] += d.count;
        collect(k, 'chest', chest);
        continue;
      }
      let next = t.flow;
      if (!t.wet) {
        const chute = neighbors[i].find((j) => tiles[j].wet && tiles[j].height < t.height);
        if (chute !== undefined) next = point(chute);
      }
      // A stopped good blocks the one behind it, all the way back to the bed.
      if (next && !drops.some(other => other.x === next.x && other.z === next.z)) {
        Object.assign(d, next);
      }
    }
  }
  function step() {
    tick++;
    while (events.length && tick - events[0].tick >= recentTicks) events.shift();
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      if (t.crop === ripe && t.wet) {
        emit('wheat', wheat.gives[0].count, i);
        t.crop = -1;
        continue;
      }
      if (t.crop < 0 || t.crop >= ripe || !t.damp || t.shaded || t.wet) continue;
      if (++t.growth >= stageTicks) {
        t.crop++;
        t.growth = 0;
      }
    }
    creature();
    if (tick % 8 === 0) transport();
  }

  function use(tool: Tool, x: number, z: number): string {
    if (!inside(x, z)) return 'Choose a tile in the meadow.';
    const i = cell(x, z),
      t = tiles[i];
    if (tool === 'gather') {
      const pick = drops.findIndex((d) => d.x === x && d.z === z);
      if (pick >= 0) {
        const d = drops[pick];
        collect(pick, 'hand', i);
        return d.item === 'wheat' ? 'Picked up wheat.' : 'Picked up Moss fiber.';
      }
      if (t.fixture === 'chest') {
        const bin = storage[i];
        if (!bin.moss_fiber && !bin.wheat) return 'The collector is empty.';
        const message = `Took ${bin.moss_fiber} fiber and ${bin.wheat} wheat from storage.`;
        bag.moss_fiber += bin.moss_fiber;
        bag.wheat += bin.wheat;
        Object.assign(bin, emptyCounts());
        return message;
      }
      if (t.crop === ripe) {
        emit('wheat', wheat.gives[0].count, i);
        t.crop = -1;
        board.refresh();
        return 'Harvested wheat. Pick up the sheaf.';
      }
      return 'Gather a loose tuft or ripe wheat.';
    }
    if (t.surface === 'spring') return 'The spring feeds the ditch.';
    switch (tool) {
      case 'clear':
        if (t.fixture === 'chest' && (storage[i].moss_fiber || storage[i].wheat))
          return 'Gather from the collector before removing it.';
        if (t.fixture !== 'none') t.fixture = 'none';
        else if (t.cover !== 'none') t.cover = 'none';
        else if (t.crop >= 0) {
          t.crop = -1;
          t.growth = 0;
        } else {
          t.surface = 'grass';
          t.laidStone = false;
          t.height = 0;
        }
        break;
      case 'lower':
        if (t.height <= -2) return 'This is the bottom of the terrace.';
        if (t.fixture !== 'none') return 'Clear the fixture before lowering the ground.';
        t.height--;
        break;
      case 'roof':
        if (t.cover !== 'none') return 'This tile already has shade.';
        t.cover = 'roof';
        break;
      case 'dig':
      case 'stone':
      case 'seed':
      case 'fence':
      case 'chest': {
        if (t.fixture !== 'none' || t.crop >= 0) return 'Clear this tile first.';
        if (tool === 'seed' && (t.wet || (t.surface !== 'grass' && t.surface !== 'ditch')))
          return 'Sow wheat on soil or a dry ditch bed.';
        if ((tool === 'chest' || tool === 'fence') && t.surface === 'ditch')
          return 'Place this on the bank.';
        if ((tool === 'chest' || tool === 'fence' || tool === 'dig') && i === here())
          return 'The Mossling is standing here.';
        if (tool === 'seed') {
          t.crop = 0;
          t.growth = 0;
        }
        if (tool === 'dig') {
          t.surface = 'ditch';
          t.laidStone = false;
        }
        if (tool === 'stone' && t.surface !== 'stone') {
          t.surface = 'stone';
          t.laidStone = true;
        }
        if (tool === 'chest' || tool === 'fence') t.fixture = tool;
        break;
      }
    }
    t.modified = true;
    board.refresh();
    if (mob.state === 'walking' && route.some((j) => !walkable(j))) {
      destination = -1;
      change('searching');
    }
    return tool === 'dig'
      ? t.wet
        ? 'Water reached the cut.'
        : 'Dry cut. Connect it to the spring.'
      : {
          roof: 'Shade cast.',
          stone: 'Stone laid.',
          seed: 'Wheat planted.',
          clear: 'Cleared.',
          lower: 'Ground lowered.',
          fence: 'Fence placed.',
          chest: 'Collector placed.',
        }[tool];
  }
  function save() {
    return structuredClone({
      version: 1,
      tiles: tiles.map(
        ({ surface, cover, fixture, height, crop, growth, modified, laidStone }): Ground => ({
          surface,
          cover,
          fixture,
          height,
          crop,
          growth,
          modified,
          laidStone,
        }),
      ),
      mob,
      drops,
      events,
      storage,
      bag,
      totals,
      tick,
      nextId,
      phase,
      destination,
      route,
    });
  }
  function load(data: ReturnType<typeof save>) {
    if (data.version !== 1 || data.tiles.length !== tiles.length)
      throw new Error('Unknown Farming Lab save.');
    const s = structuredClone(data);
    s.tiles.forEach((ground, i) => Object.assign(tiles[i], ground));
    board.refresh();
    s.storage.forEach((bin, i) => Object.assign(storage[i], bin));
    Object.assign(mob, s.mob);
    Object.assign(bag, s.bag);
    drops.splice(0, drops.length, ...s.drops);
    events.splice(0, events.length, ...s.events);
    ({ totals, tick, nextId, phase, destination, route } = s);
  }
  return {
    mob,
    drops,
    events,
    bag,
    stored: (x: number, z: number) => storage[cell(x, z)],
    get totals() {
      return totals;
    },
    tile: (x: number, z: number) => tiles[cell(x, z)],
    step,
    use,
    save,
    load,
    clusters: () => clusters(events),
  };
}
