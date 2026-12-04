// The land in the game (docs/round-nov29/farming-campaign.md 1 and 5.4 S2): the farms system's half that keeps
// the board (land.sim.ts) in step with the world, steps it with the kernel wherever the player is, hands the
// player the goods they walk over, copies its creatures to game actors, writes ditch water back to the world, and
// turns the board's events into `good.made`, `good.got`, `creature.gave` and the flags of section 2.1.
import { blockId } from '../../content/blocks.ts';
import type { Vec3 } from '../../engine/types.ts';
import { World, buildChunk } from '../../features/world/world.sim.ts';
import { footprint } from '../content/placeables.ts';
import { DAY_SECONDS as WEATHER_DAY, daySecondAt, timeOfDayAt } from '../../features/weather/clock.sim.ts';
import { FARMLAND, FOX_DEN, LAND_HOMES, LAND_SPAWNS, PICKUP_REACH, type LandBounds } from '../content/farmland.ts';
import { FARM_PLAN } from '../content/region.ts';
import { FLAG } from '../content/flags.ts';
import { FARM_IDS, type FarmId, type ItemId } from '../content/ids.ts';
import { farmDef } from '../content/farms.ts';
import { ALMANAC_BOOK } from '../content/almanac.ts';
import type {
  Actor as GameActor, FarmsApi, FlagValue, FoundFarm, Game, LandCreature, LandGood, LandSound, LandTile, Stack,
} from '../api.sim.ts';
import { spotFree, take } from '../farming-lab/goods.sim.ts';
import { labChests, type ChestPort } from '../farming-lab/chests.sim.ts';
import type { Farm } from '../farming-lab/farms.sim.ts';
import { BRAMBLE, CAMPAIGN_PROFILE, MOSSLING, THISTLEHOG, darkAt, steps } from '../farming-lab/numbers.sim.ts';
import { ITEMS, type Actor, type Good, type Item, type LabEvent, type Species } from '../farming-lab/state.sim.ts';
import type { StoreApi } from '../machines/store.sim.ts';
import { FARM_FLAG } from './flags.sim.ts';
import {
  armCut, blankBoard, boardSound, createBoard, gridOf, lensOf, loadBoard, pristineLand, saveBoard, setUntouched,
  type Board, type LandSave,
} from './land.sim.ts';
import { sampleColumn, turnsOf, type ColumnWorld, type PlacedHere } from './sampler.sim.ts';
import type { Tile } from '../farming-lab/board.sim.ts';

/** Which farm id a good belongs to. Bread is no farm's. */
export const FARM_OF_ITEM: Partial<Record<Item, FarmId>> = {
  moss_fiber: 'moss',
  quill: 'quill',
  copper: 'copper',
  carrot_seeds: 'seed',
  sunroot_seeds: 'seed',
  gear_spring: 'spring',
  frog_slick: 'pond',
  honey: 'bee',
  wax: 'bee',
  glow_dust: 'dust',
  vine_rope: 'rope',
  tusk_tip: 'plough',
  wheat: 'field',
};
/** The sprite that draws each kind on the land. */
const SPRITE: Partial<Record<Species, string>> = { bramble: 'boar-calmed' };
/** What each kind lacks while it looks for work (the bubble's words). */
const LACKS: Partial<Record<Species, string>> = {
  mossling: 'wet stone out of the sun',
  thistlehog: 'thistles',
  burrower: 'a carrot',
  fox: 'a hedge in fruit',
  gearling: 'a turning wheel',
  frog: 'a still ditch end',
  lanternfly: 'a lamp',
  bee: 'three flowers',
  rootsnare: 'damp, then dry',
  bramble: 'two posts',
  wren: 'two posts',
};

/**
 * The wild things of the land's plan (region.ts, FARM_PLAN) that no block, crop or placed thing makes, so the board
 * holds them itself: the thistlehog's two patches and the pond's reeds, grown, and the fox's den in the dead garden.
 * The plants are owned fields, planted on the untouched land and on a new board, and once on a save from before
 * they were planted (`LandSystemSave.plan`). The den is a sampled field: the plan's own placed thing in its column.
 *
 * The lab never lets a dig, a stone or a part onto a planted tile or a den. The campaign's spade cannot be refused,
 * so a column the player digs or builds over loses its wild plant and its den for good; a placed thing stood on the
 * den hides it until it is taken away.
 */
const PLAN_PLANTS: readonly (readonly [x: number, z: number, plant: 'thistle' | 'reeds'])[] = [
  ...[...FARM_PLAN.thistles.west, ...FARM_PLAN.thistles.east].map(([x, z]) => [x, z, 'thistle'] as const),
  ...FARM_PLAN.reeds.map(([x, z]) => [x, z, 'reeds'] as const),
];
/** The version of the plan a save's board was seeded with. A save without it was made before the plan was seeded. */
const PLAN_SEEDED = 1;
/** The plan's plants on a board's tiles, where nothing grows yet and the column is ground. */
function plantPlan(b: Board, tiles: Tile[]): void {
  for (const [x, z, plant] of PLAN_PLANTS) {
    const i = b.index(x, z);
    if (i < 0) continue;
    const t = tiles[i];
    if (t.plant === 'none' && (t.surface === 'grass' || t.surface === 'soil')) Object.assign(t, { plant, stage: 1, grow: 0 });
  }
}
/** Lab direction from one tile to its neighbour: 0 east, 1 south, 2 west, 3 north. */
const wayTo = ([ax, az]: readonly [number, number], [bx, bz]: readonly [number, number]): number =>
  bx > ax ? 0 : bz > az ? 1 : bx < ax ? 2 : 3;
/** The fox's den as a placed thing of the plan. It has no height, so the sampler reads the ground under it. */
const PLAN_DEN: PlacedHere = { kind: 'den', y: 0, high: 0, quarterTurns: turnsOf(wayTo(FARM_PLAN.den.at, FARM_PLAN.den.mouth)) };
/** Wild plants that need ground: a ditch, a stone or water in their column ends them. */
const WILD = new Set<Tile['plant']>(['thistle', 'reeds']);

const WATER = blockId('water');
const AIR = 0;
/** Steps between two readings of the farms and the flags: once a second. */
const EVERY = 20;
/** Seconds a sound stays in `sounds()`. */
const SOUND_SECONDS = 0.5;
/** Seconds in a game day, for `farm.handsfree.day`. */
const DAY_SECONDS = CAMPAIGN_PROFILE.dayLength;

interface MadeInfo {
  farm: FarmId | null;
  earned: boolean;
}

export interface LandSystemSave {
  version: 1;
  board: LandSave;
  /** Each made event a loose good still points at: [made id, farm or '', earned]. */
  made: [number, string, boolean][];
  churned: number[];
  armCut: number;
  freeFor: [number, number][];
  dampen: [string, number[]][];
  /** The plan's wild things were seeded on this board (PLAN_SEEDED). Missing in a save from before they were. */
  plan?: number;
}

export interface LandSystem {
  api: Required<Omit<FarmsApi, 'all' | 'get' | 'setMode'>> & { store(x: number, z: number): readonly Stack[] | null };
  step(dt: number): void;
  save(): LandSystemSave | null;
  load(data: unknown): void;
  /** The board, once it has been sampled. For tests and the scenario. */
  board(): Board | null;
  /** The best living farm of an id on the board, for the merged FarmView. */
  best(id: FarmId): FoundFarm | null;
  /** Samples every column again: after a load, or for a test that changed the world by hand. */
  resample(): void;
}

/** A world reader that makes unloaded chunks from the seed and the world's saved changes, so sampling never waits. */
function readerOf(world: World): ColumnWorld & { clear(): void } {
  let scratch: World | null = null;
  const pick = (x: number, z: number): World => {
    if (world.isLoaded(x, z)) return world;
    scratch ??= new World(world.seed);
    const cx = Math.floor(x) >> 4,
      cz = Math.floor(z) >> 4;
    if (!scratch.chunkAt(cx, cz)) scratch.adopt(cx, cz, buildChunk(world.seed, cx, cz, world.editsOf(cx, cz)));
    return scratch;
  };
  return {
    getBlock: (x, y, z) => pick(x, z).getBlock(x, y, z),
    heightAt: (x, z) => pick(x, z).heightAt(x, z),
    canopyAt: (x, y, z) => pick(x, z).canopyAt(x, y, z),
    clear: () => void (scratch = null),
  };
}

/** The untouched land: the same columns built from the seed with no saved changes (1.2). */
function untouchedOf(seed: number, b: LandBounds): ColumnWorld {
  const w = new World(seed);
  for (let cx = b.x0 >> 4; cx <= b.x1 >> 4; cx++) for (let cz = b.z0 >> 4; cz <= b.z1 >> 4; cz++) w.adopt(cx, cz, buildChunk(seed, cx, cz, null));
  return w;
}

/** What the board needs of the game's chests: the storage module's chests as the machines system keeps them (S4). */
export type StorePort = Pick<StoreApi, 'chestAt' | 'room' | 'count' | 'contents' | 'put' | 'take' | 'offer'>;

/** The game day's dial runs 20 minutes; the weather clock's day is the same day at its own scale. */
const DIAL_SCALE = WEATHER_DAY / CAMPAIGN_PROFILE.dayLength;
/** The light and dark seconds of `seconds` of game time from the time of day `from`, read off the game's dial. */
export function splitSkip(from: number, seconds: number): { light: number; dark: number } {
  const start = daySecondAt(from) / DIAL_SCALE;
  const STEP = 5;
  let dark = 0;
  for (let t = 0; t < seconds; t += STEP) {
    const span = Math.min(STEP, seconds - t);
    const at = (start + t + span / 2) % CAMPAIGN_PROFILE.dayLength;
    if (darkAt(timeOfDayAt(at * DIAL_SCALE))) dark += span;
  }
  return { light: seconds - dark, dark };
}

export function createLandSystem(game: Game, bounds: LandBounds = FARMLAND): LandSystem {
  const { world, flags, events } = game;
  const sys = game.systems;
  let board: Board | null = null;
  /** A save waiting for the first step, when the world and the other systems are ready. */
  let pending: LandSystemSave | null = null;
  const made = new Map<number, MadeInfo>();
  const churned = new Set<number>();
  let armCuts = 0;
  /** Seconds each farm (by origin tile) has been hands-free without a break. */
  const freeFor = new Map<number, number>();
  /** Columns to sample again before the next step. */
  const stale = new Set<number>();
  /** Ditch columns whose water block waits for their chunk to load. */
  const unwritten = new Set<number>();
  let placedSig = '';
  let placedAt = new Map<number, PlacedHere>();
  let holeAt = new Map<number, number>();
  let untouchedH: Int16Array | null = null;
  let tick = 0;
  /** The board's game actors, by lab actor id. */
  const drawn = new Map<number, GameActor>();
  const soundLog: { x: number; z: number; radius: number; tick: number }[] = [];
  let found: FoundFarm[] = [];
  let farms: Farm[] = [];

  // ------------------------------------------------------------------------------------ the chest port

  const store = (): StorePort | undefined => sys.machines?.store;
  /** The game's chest in a tile's column, or null when the game keeps none there (the lab's stores then hold it). */
  const chestOf = (i: number): { port: StorePort; id: string } | null => {
    const port = store();
    const id = port && board ? port.chestAt(board.colX(i), board.colZ(i)) : null;
    return port && id ? { port, id } : null;
  };
  const chests: ChestPort = {
    room(r, i, item) {
      const c = chestOf(i);
      return c ? c.port.room(c.id) : labChests.room(r, i, item);
    },
    count(r, i, item) {
      const c = chestOf(i);
      if (!c) return labChests.count(r, i, item);
      return item ? c.port.count(c.id, item as ItemId) : c.port.contents(c.id).reduce((n, st) => n + st.count, 0);
    },
    stacks(r, i) {
      const c = chestOf(i);
      return c ? (c.port.contents(c.id) as readonly { good: Item; count: number }[]) : labChests.stacks(r, i);
    },
    put(r, i, item, n) {
      const c = chestOf(i);
      return c ? c.port.put(c.id, item as ItemId, n) : labChests.put(r, i, item, n);
    },
    take(r, i, item, n) {
      const c = chestOf(i);
      return c ? c.port.take(c.id, item as ItemId, n) : labChests.take(r, i, item, n);
    },
  };

  /** A loose good on a chute tile is offered to the chute; what it takes leaves the board as got by a chest. */
  function offer(b: Board) {
    const port = store();
    if (!port) return;
    const { s } = b.run;
    let took = false;
    for (const g of s.goods) {
      if (g.held || g.at < 0 || s.tiles[g.at].part !== 'chute') continue;
      const n = port.offer(b.colX(g.at), b.colZ(g.at), g.item as ItemId, g.count);
      if (n < g.count) continue;
      if (g.also) port.offer(b.colX(g.at), b.colZ(g.at), g.also as ItemId, 1);
      // Got by a chest: the chute carries it there. The lab's take puts nothing anywhere for a tile with no store.
      s.events.push({ kind: 'got', tick: s.tick, made: g.made, item: g.item, count: g.count, by: 'chest', at: g.at });
      s.got[g.item] += g.count;
      g.at = -1;
      took = true;
    }
    if (took) s.goods = s.goods.filter((g) => g.at >= 0);
  }

  // ------------------------------------------------------------------------------------ sampling

  function readPlaced(b: Board) {
    const all = sys.placeables?.all() ?? [];
    const defs = sys.placeables?.defs() ?? [];
    const next = new Map<number, PlacedHere>();
    for (const p of all) {
      const def = defs.find((d) => d.kind === p.kind);
      const [sx, sy, sz] = footprint(def?.size ?? [1, 1, 1], p.quarterTurns);
      for (let dx = 0; dx < sx; dx++)
        for (let dz = 0; dz < sz; dz++) {
          const i = b.index(p.x + dx, p.z + dz);
          if (i >= 0) next.set(i, { kind: p.kind, y: p.y, high: sy, quarterTurns: p.quarterTurns });
        }
    }
    return next;
  }
  function readHoles(b: Board) {
    const next = new Map<number, number>();
    for (const h of sys.machines?.holes() ?? []) {
      const i = b.index(h.x, h.z);
      if (i >= 0 && (next.get(i) ?? Infinity) > h.y) next.set(i, h.y);
    }
    return next;
  }
  /** The tile of the plan's den, or -1 when the land does not hold it. */
  let denAt = -1;
  function sampleOne(b: Board, i: number, reader: ColumnWorld) {
    const holeY = holeAt.get(i) ?? null;
    const s = sampleColumn(reader, b.colX(i), b.colZ(i), {
      holeY,
      placed: placedAt.get(i) ?? (i === denAt && holeY === null ? PLAN_DEN : null),
      ref: untouchedH ? untouchedH[i] : null,
    });
    b.sample(i, s);
    if (s.surface === 'ditch') unwritten.add(i);
    const t = b.run.s.tiles[i];
    if (WILD.has(t.plant) && s.surface !== 'grass' && s.surface !== 'soil') {
      Object.assign(t, { plant: 'none', stage: 0, grow: 0 });
      b.run.dirty = true;
    }
  }

  function build(): Board {
    const g = gridOf(bounds);
    const b0 = createBoard(bounds, blankBoard(g), blankBoard(g), darkAt(game.clock.timeOfDay), { chests });
    const pristine = untouchedOf(world.seed, bounds);
    const untouched = blankBoard(b0.grid);
    untouchedH = new Int16Array(b0.grid.size);
    denAt = b0.index(FARM_PLAN.den.at[0], FARM_PLAN.den.at[1]);
    for (let i = 0; i < b0.grid.size; i++) {
      const s = sampleColumn(pristine, b0.colX(i), b0.colZ(i), { holeY: null, placed: i === denAt ? PLAN_DEN : null, ref: null });
      Object.assign(untouched[i], s);
      untouchedH[i] = s.h;
    }
    plantPlan(b0, untouched);
    plantPlan(b0, b0.run.s.tiles);
    setUntouched(b0, untouched);
    for (const [kind, at] of Object.entries(LAND_SPAWNS) as [Species, { x: number; z: number }][]) {
      const i = b0.index(at.x, at.z);
      if (i >= 0) b0.run.s.spawns[kind] = i;
    }
    // The first Mossling comes onto the land at once.
    b0.run.s.clocks.mossling = 1;
    return b0;
  }

  function resample() {
    const b = board;
    if (!b) return;
    placedAt = readPlaced(b);
    holeAt = readHoles(b);
    placedSig = signature();
    const reader = readerOf(world);
    for (let i = 0; i < b.grid.size; i++) sampleOne(b, i, reader);
    reader.clear();
    stale.clear();
  }
  const signature = () => (sys.placeables?.all() ?? []).map((p) => p.id).join('|');

  function ready(): Board {
    if (board) return board;
    board = build();
    if (pending) {
      const same = loadBoard(board, pending.board, bounds);
      // A save from before the plan was seeded gets its wild plants once. Its den comes with the column read below.
      if ((pending.plan ?? 0) < PLAN_SEEDED) plantPlan(board, board.run.s.tiles);
      restoreExtras(pending);
      pending = null;
      // The saved columns are the truth until something changes. A grown land samples its new columns.
      placedAt = readPlaced(board);
      holeAt = readHoles(board);
      placedSig = signature();
      if (!same) resample();
      else if (denAt >= 0) stale.add(denAt);
      for (let i = 0; i < board.grid.size; i++) if (board.run.s.tiles[i].surface === 'ditch') unwritten.add(i);
    } else resample();
    return board;
  }

  const touch = (x: number, z: number) => {
    if (!board) return;
    const i = board.index(x, z);
    if (i >= 0) stale.add(i);
  };
  /** A block changed: its column, and the four beside it, whose water and flow it changes too. */
  const touchAround = (x: number, z: number) => {
    touch(x, z);
    touch(x + 1, z);
    touch(x - 1, z);
    touch(x, z + 1);
    touch(x, z - 1);
  };
  events.on('block.placed', ({ x, z }) => touchAround(x, z));
  // The hoe sends no block event: a tilled column is read again too.
  events.on('soil.tilled', ({ x, z }) => touch(x, z));
  events.on('block.broken', ({ x, z }) => touchAround(x, z));
  events.on('placeable.placed', ({ x, z }) => {
    if (board) placedSig = '';
    touch(x, z);
  });
  events.on('tree.felled', ({ box }) => {
    for (let x = box.x0; x < box.x1; x++) for (let z = box.z0; z < box.z1; z++) touch(x, z);
  });

  /**
   * A wild good, one the untouched land would have given anyway, that lies unpicked for a game day crumbles: it is
   * gone and nothing is earned. So the wild Mosslings by the pond do not sit on their tufts for ever and hold the
   * meadow's cap of Mosslings from the stones a player builds.
   */
  const CRUMBLE = steps(CAMPAIGN_PROFILE.dayLength);
  const wild = (g: Good) => g.at >= 0 && !g.held && made.get(g.made)?.earned === false;
  function crumble(b: Board) {
    const s = b.run.s;
    let gone = false;
    for (const g of s.goods)
      if (wild(g) && g.t >= CRUMBLE) {
        g.at = -1;
        gone = true;
      }
    if (gone) s.goods = s.goods.filter((g) => g.at >= 0);
  }

  // Skipped time (1.6): a sleep or a wait plays no steps. The board pays each hands-free farm its counted rate for
  // the skipped light and dark, straight into its chest, and the flags and events follow from what it paid.
  /** The time of day at the last step: where a skip starts. */
  let lastTime = game.clock.timeOfDay;
  function skipped(seconds: number) {
    const b = board;
    if (!b || seconds <= 0) return;
    const { light, dark } = splitSkip(lastTime, seconds);
    // The skipped time ages the wild goods too, so a night slept counts toward their crumbling.
    for (const g of b.run.s.goods) if (wild(g)) g.t += steps(seconds);
    b.skip(light, dark);
    crumble(b);
    hear(b, b.drain());
    count(b);
    lastTime = game.clock.timeOfDay;
  }
  events.on('slept', ({ skipped: seconds }) => skipped(seconds));
  events.on('waited', ({ skipped: seconds }) => skipped(seconds));

  function freshen(b: Board) {
    // Placed things have no removal event: compare the list once a second.
    if (tick % EVERY === 0 || placedSig === '') {
      const sig = signature();
      if (sig !== placedSig) {
        const before = placedAt;
        placedAt = readPlaced(b);
        placedSig = sig;
        for (const i of new Set([...before.keys(), ...placedAt.keys()]))
          if (before.get(i)?.kind !== placedAt.get(i)?.kind || before.get(i)?.quarterTurns !== placedAt.get(i)?.quarterTurns) stale.add(i);
      }
    }
    if (!stale.size) return;
    const before = holeAt;
    holeAt = readHoles(b);
    for (const i of new Set([...before.keys(), ...holeAt.keys()])) if (before.get(i) !== holeAt.get(i)) stale.add(i);
    const reader = readerOf(world);
    for (const i of stale) sampleOne(b, i, reader);
    reader.clear();
    stale.clear();
  }

  // ------------------------------------------------------------------------------------ events and flags

  const hasBook = (): boolean => flags.is(ALMANAC_BOOK.flag) || (sys.inventory?.count(ALMANAC_BOOK.item) ?? 0) > 0;
  /** The farm of the good made last on a tile: what the creature seen there gave. */
  const seenFarm = (b: Board, at: number): FarmId | null => {
    const ev = b.run.s.events;
    for (let k = ev.length - 1; k >= 0; k--) {
      const e = ev[k];
      if (e.kind === 'made' && e.at === at) return FARM_OF_ITEM[e.item] ?? null;
    }
    return null;
  };
  const worldAt = (b: Board, i: number): Vec3 => ({ x: b.colX(i) + 0.5, y: b.run.s.tiles[i].h + 1, z: b.colZ(i) + 0.5 });

  function hear(b: Board, list: readonly LabEvent[]) {
    for (const e of list) {
      if (e.kind === 'made') {
        const farm = FARM_OF_ITEM[e.item] ?? null;
        made.set(e.id, { farm, earned: e.earned });
        const at = worldAt(b, e.at);
        if (farm) {
          events.emit('good.made', { farm, item: e.item as ItemId, count: e.count, at, earned: e.earned });
          if (e.earned) flags.add(FARM_FLAG.made(farm), e.count);
        }
        if (e.by !== 'wheat') events.emit('creature.gave', { kind: e.by, item: e.item as ItemId, at });
      } else if (e.kind === 'got') {
        const info = made.get(e.made);
        if (!info?.farm || !info.earned) continue;
        flags.add(FARM_FLAG.got(info.farm), e.count);
        if (!flags.is(FARM_FLAG.built(info.farm))) flags.set(FARM_FLAG.built(info.farm), true);
        events.emit('good.got', { farm: info.farm, item: e.item as ItemId, count: e.count, by: e.by === 'hand' ? 'hand' : 'chest', at: worldAt(b, e.at) });
      } else if (e.kind === 'seen') {
        if (e.by === 'wheat') continue;
        if (!flags.is(FARM_FLAG.seen(e.by))) flags.set(FARM_FLAG.seen(e.by), true);
        // Seeing a creature give fills its field book page.
        const farm = seenFarm(b, e.at);
        if (farm && hasBook()) {
          const page = farmDef(farm).page;
          sys.almanac?.learn(page, 'comes');
          sys.almanac?.learn(page, 'gives');
        }
      }
    }
    // A made event matters only while a good of it is loose or held.
    if (made.size > 4000) {
      const live = new Set(b.run.s.goods.map((g) => g.made));
      for (const id of made.keys()) if (!live.has(id) && made.size > 2000) made.delete(id);
    }
  }

  /**
   * The value this system last worked out for each flag it keeps. A flag is written only when that value changes,
   * so a flag a quest skip or a test set stays until the land itself changes it. The first value worked out after a
   * load is only written over a flag nobody has set.
   */
  const computed = new Map<string, FlagValue>();
  const keep = (flag: string, value: FlagValue) => {
    const was = computed.get(flag);
    computed.set(flag, value);
    if (was === undefined ? flags.get(flag) === undefined && value !== 0 && value !== false : was !== value) flags.set(flag, value);
  };
  const setNum = (flag: string, n: number) => keep(flag, n);
  const setTrue = (flag: string, on: boolean) => keep(flag, on);

  function count(b: Board) {
    farms = b.farms();
    found = farms
      .map((f) => ({
        id: FARM_OF_ITEM[f.good] ?? null,
        origin: { x: b.colX(f.origin), z: b.colZ(f.origin) },
        good: f.good as ItemId,
        perMinute: f.perMinute,
        pips: f.pips,
        living: true,
        handsFree: f.handsFree,
      }))
      .sort((a, c) => c.pips - a.pips || c.perMinute - a.perMinute);
    const { s, land } = b.run;
    const pristine = pristineLand(b);
    let soil = 0,
      lamps = 0,
      wheel = false;
    for (let i = 0; i < b.grid.size; i++) {
      const t = s.tiles[i];
      if (t.surface === 'soil' && land.damp[i] && !pristine.damp[i]) soil++;
      if (t.part === 'lamp') lamps++;
      if (t.part === 'wheel' && land.flow[i] >= 0) wheel = true;
      if (t.soil === 'churned') churned.add(i);
    }
    setNum(FARM_FLAG.soilEarned, soil);
    setNum(FARM_FLAG.lamps, lamps);
    setTrue(FARM_FLAG.wheel, wheel);
    setNum(FARM_FLAG.churned, churned.size);
    setNum(FARM_FLAG.allLiving, found.length);
    setNum(FARM_FLAG.allPips, found.reduce((n, f) => n + f.pips, 0));
    setNum(FARM_FLAG.handsFree, found.filter((f) => f.handsFree).length);
    for (const id of FARM_IDS) setNum(FARM_FLAG.pips(id), found.find((f) => f.id === id)?.pips ?? 0);
    for (const f of farms) {
      const was = freeFor.get(f.origin) ?? 0;
      freeFor.set(f.origin, f.handsFree ? was + EVERY / 20 : 0);
    }
    for (const o of [...freeFor.keys()]) if (!farms.some((f) => f.origin === o)) freeFor.delete(o);
    if ([...freeFor.values()].some((sec) => sec >= DAY_SECONDS)) setTrue(FARM_FLAG.handsFreeDay, true);
    // Quest 16's "carry your wheat to a chest with no hand on it" is the field being hands-free.
    if (found.some((f) => f.id === 'field' && f.handsFree) && flags.get(FLAG.questStep('itself')) === 'chutes')
      flags.set(FLAG.step('itself', 'chutes'), true);
  }

  // ------------------------------------------------------------------------------------ calmed creatures

  function calmed(b: Board) {
    const want: [Species, boolean][] = [
      ['thistlehog', flags.is('beast.thistlehog.home')],
      ['fox', flags.is(FLAG.fightWon(3))],
      ['rootsnare', flags.is('beast.rootsnare.home')],
      ['bramble', flags.is(FLAG.fightWon(11))],
      ['wren', flags.is(FLAG.fightWon(11))],
    ];
    for (const [kind, on] of want) {
      if (!on || b.run.s.actors.some((a) => a.kind === kind)) continue;
      const home = LAND_HOMES[kind];
      const i = home ? b.index(home.x, home.z) : -1;
      const den = b.index(FOX_DEN.x, FOX_DEN.z);
      if (i >= 0) b.spawn(kind, i, kind === 'fox' && den >= 0 ? { home: den } : {});
    }
  }

  // ------------------------------------------------------------------------------------ the player and the world

  function pickUp(b: Board) {
    const p = game.player.pos;
    const inv = sys.inventory;
    if (!inv || b.index(p.x, p.z) < 0) return;
    const { s } = b.run;
    let took = false;
    for (const g of s.goods) {
      if (g.held || g.at < 0) continue;
      if (Math.hypot(b.colX(g.at) + 0.5 - p.x, b.colZ(g.at) + 0.5 - p.z) > PICKUP_REACH) continue;
      const at = worldAt(b, g.at);
      // A good is picked up whole or not at all: what did not fit goes back out of the bag.
      const left = inv.add(g.item as ItemId, g.count, at);
      if (left > 0) {
        if (left < g.count) inv.remove(g.item as ItemId, g.count - left);
        continue;
      }
      if (g.also) inv.add(g.also as ItemId, 1, at);
      take(b.run, g, 'hand', g.at);
      // The game's bag holds them now, not the lab's.
      s.bag[g.item] -= g.count;
      if (g.also) s.bag[g.also] -= 1;
      took = true;
    }
    if (took) s.goods = s.goods.filter((g) => g.at >= 0);
  }

  function writeWater(b: Board) {
    if (!unwritten.size) return;
    for (const i of [...unwritten]) {
      const x = b.colX(i),
        z = b.colZ(i);
      if (!world.isLoaded(x, z)) continue;
      unwritten.delete(i);
      const t = b.run.s.tiles[i];
      if (t.surface !== 'ditch') continue;
      const block = world.getBlock(x, t.h, z);
      const want = b.run.land.water[i] === 1;
      if (want && block === AIR) world.setBlock(x, t.h, z, WATER);
      else if (!want && block === WATER) world.setBlock(x, t.h, z, AIR);
    }
  }
  /** Which ditches hold water, to see what changed since the last step. */
  let wetBefore: Uint8Array | null = null;
  /** The board's working-out `wetBefore` was taken from: water changes only when the board is worked out again. */
  let wetSeen = -1;
  let wetBoard: Board | null = null;
  function waterChanged(b: Board) {
    const water = b.run.land.water;
    if (wetBefore && wetBoard === b && wetSeen === b.run.land.derived) return;
    wetSeen = b.run.land.derived;
    wetBoard = b;
    if (!wetBefore || wetBefore.length !== water.length) wetBefore = new Uint8Array(water.length);
    for (let i = 0; i < water.length; i++)
      if (wetBefore[i] !== water[i]) {
        wetBefore[i] = water[i];
        if (b.run.s.tiles[i].surface === 'ditch') unwritten.add(i);
      }
  }

  /** The board's actors seen this step, kept across steps so a step allocates no set. */
  const live = new Set<number>();
  const forgetGone = (actor: GameActor, id: number) => {
    if (live.has(id)) return;
    game.actors.delete(actor.id);
    drawn.delete(id);
  };
  function draw(b: Board) {
    const { s } = b.run;
    live.clear();
    for (const a of s.actors) {
      live.add(a.id);
      let actor = drawn.get(a.id);
      if (!actor) {
        actor = { id: `land:${a.kind}:${a.id}`, sprite: SPRITE[a.kind] ?? a.kind, pos: { x: 0, y: 0, z: 0 }, facing: 0, anim: 'idle', visible: false };
        drawn.set(a.id, actor);
        game.actors.set(actor.id, actor);
      }
      if (a.at < 0) {
        actor.visible = false;
        continue;
      }
      const x = b.grid.x0 + a.x + 0.5,
        z = b.grid.z0 + a.z + 0.5;
      const dx = x - actor.pos.x,
        dz = z - actor.pos.z;
      const moved = actor.visible && dx * dx + dz * dz > 1e-6;
      if (moved) actor.facing = Math.atan2(dx, -dz);
      actor.pos.x = x;
      actor.pos.z = z;
      actor.pos.y = s.tiles[a.at].h + 1;
      actor.anim = moved ? 'walk' : 'idle';
      actor.visible = true;
    }
    drawn.forEach(forgetGone);
  }

  // ------------------------------------------------------------------------------------ the lens and the lists

  // The lists are refilled in place once a tick: the same two arrays and the same records, so asking every tick
  // allocates nothing. A record's id string is made again only when another creature takes its place.
  const lensCreatures: LandCreature[] = [];
  const lensGoods: LandGood[] = [];
  const creatureRecords: LandCreature[] = [];
  const goodRecords: LandGood[] = [];
  /** The board actor each creature record was last filled from, so its id is kept while it is the same one. */
  const creatureOf: number[] = [];
  let listsAt = -1;
  function lists(b: Board) {
    if (listsAt === tick) return;
    listsAt = tick;
    const { s } = b.run;
    let count = 0;
    for (let k = 0; k < s.actors.length; k++) {
      const a = s.actors[k];
      if (a.at < 0) continue;
      const n = count++;
      let c = creatureRecords[n];
      if (!c) {
        c = { id: '', kind: '', x: 0, z: 0, state: 'seek', lacks: '', meter: 0 };
        creatureRecords.push(c);
        creatureOf.push(-1);
      }
      if (creatureOf[n] !== a.id || c.kind !== a.kind) {
        creatureOf[n] = a.id;
        c.id = `land:${a.kind}:${a.id}`;
        c.kind = a.kind;
      }
      c.x = b.grid.x0 + a.x;
      c.z = b.grid.z0 + a.z;
      c.state = a.mood;
      c.lacks = a.mood === 'seek' ? (LACKS[a.kind] ?? '') : '';
      c.meter = meter(a);
      lensCreatures[n] = c;
    }
    lensCreatures.length = count;
    for (let k = 0; k < s.goods.length; k++) {
      const g = s.goods[k];
      let r = goodRecords[k];
      if (!r) {
        r = { id: 0, item: 'wheat', count: 0, x: 0, z: 0, state: 'resting' };
        goodRecords.push(r);
      }
      r.id = g.id;
      r.item = g.item as ItemId;
      r.count = g.count;
      r.x = b.colX(g.at);
      r.z = b.colZ(g.at);
      r.state = stateOf(b, g);
      lensGoods[k] = r;
    }
    lensGoods.length = s.goods.length;
  }
  /** `goodState` of land.sim.ts, with its search for a good ahead written as a loop so it makes no closure. */
  function stateOf(b: Board, g: Good): LandGood['state'] {
    if (g.held) return 'held';
    const { land, s } = b.run;
    if (land.water[g.at]) {
      const next = land.flow[g.at];
      if (next < 0) return 'resting';
      for (let k = 0; k < s.goods.length; k++) if (s.goods[k] !== g && s.goods[k].at === next) return 'queued';
      return 'floating';
    }
    return g.rolling ? 'rolling' : 'resting';
  }
  const meter = (a: Actor): number => {
    if (a.kind === 'mossling') return Math.min(1, a.since / steps(MOSSLING.rest));
    if (a.kind === 'thistlehog') return Math.min(1, a.n / THISTLEHOG.maxQuills);
    if (a.kind === 'bramble') return Math.min(1, a.m / BRAMBLE.wearPerTip);
    return 0;
  };

  // ------------------------------------------------------------------------------------ the api

  const at = (x: number, z: number) => (board ? board.index(x, z) : -1);
  const api: LandSystem['api'] = {
    inside: (x, z) => at(x, z) >= 0,
    tile(x, z): LandTile | null {
      const i = at(x, z);
      return i < 0 || !board ? null : (lensOf(board, i) as LandTile);
    },
    found: () => found,
    creatures() {
      if (board) lists(board);
      return lensCreatures;
    },
    goods() {
      if (board) lists(board);
      return lensGoods;
    },
    sounds(): readonly LandSound[] {
      return soundLog;
    },
    pull(x, z) {
      const i = at(x, z);
      return i >= 0 && !!board && board.act('pull', i) === '';
    },
    setBeat(x, z, seconds) {
      const i = at(x, z);
      return i >= 0 && !!board && board.run.s.tiles[i].part === 'clock' && board.act('set', i, { period: seconds }) === '';
    },
    shove(x, z, way) {
      const i = at(x, z);
      return i >= 0 && !!board && board.act('shove', i, { face: way }) === '';
    },
    water: (x, z) => {
      const i = at(x, z);
      return i >= 0 && !!board && board.run.land.water[i] === 1;
    },
    flowing: (x, z) => {
      const i = at(x, z);
      return i >= 0 && !!board && board.run.land.flow[i] >= 0;
    },
    dampen(id, tiles) {
      if (!board) return;
      const list = tiles.map((t) => at(t.x, t.z)).filter((i) => i >= 0);
      if (list.length) board.damp.set(id, list);
      else board.damp.delete(id);
      board.run.dirty = true;
    },
    sound(x, z, radius) {
      const i = at(x, z);
      if (i >= 0 && board) boardSound(board, i, radius);
    },
    cut(x, z) {
      const i = at(x, z);
      if (i < 0 || !board) return null;
      const n = armCut(board, i);
      if (!n) return null;
      armCuts++;
      setNum(FARM_FLAG.armCut, armCuts);
      hear(board, board.drain());
      return [{ id: 'wheat', count: n }];
    },
    drop(x, z, item, count) {
      const i = at(x, z);
      if (!board || i < 0 || count <= 0 || !(item in ITEMS) || !spotFree(board.run, i)) return false;
      const s = board.run.s;
      // Made by no producer: its `made` is no event, so a hand or a chest that gets it counts it for no farm.
      s.goods.push({ id: s.nextId++, at: i, item: item as Item, count, made: -1, t: 0, rolling: false, held: 0 });
      listsAt = -1;
      return true;
    },
    store(x, z) {
      const i = at(x, z);
      if (i < 0 || !board || !chests.count(board.run, i) && !board.run.s.stores[i] && !chestOf(i)) return null;
      return chests.stacks(board.run, i).map((st) => ({ id: st.good as ItemId, count: st.count }));
    },
  };

  // ------------------------------------------------------------------------------------ the step

  function restoreExtras(save: LandSystemSave) {
    made.clear();
    for (const [id, farm, earned] of save.made ?? []) made.set(id, { farm: (farm || null) as FarmId | null, earned });
    churned.clear();
    for (const i of save.churned ?? []) churned.add(i);
    armCuts = save.armCut ?? 0;
    freeFor.clear();
    for (const [o, sec] of save.freeFor ?? []) freeFor.set(o, sec);
    if (board) for (const [id, list] of save.dampen ?? []) board.damp.set(id, list);
  }

  return {
    api,
    board: () => board,
    resample: () => {
      ready();
      resample();
    },
    best: (id) => found.find((f) => f.id === id) ?? null,
    step() {
      const b = ready();
      tick++;
      freshen(b);
      const p = game.player.pos;
      const list = b.step(darkAt(game.clock.timeOfDay), b.index(p.x, p.z));
      lastTime = game.clock.timeOfDay;
      // The sounds made this step, kept half a second for the view.
      for (let k = 0; k < b.run.s.sounds.length; k++) {
        const snd = b.run.s.sounds[k];
        soundLog.push({ x: b.colX(snd.at), z: b.colZ(snd.at), radius: snd.radius, tick });
      }
      while (soundLog.length && tick - soundLog[0].tick > steps(SOUND_SECONDS)) soundLog.shift();
      hear(b, list);
      pickUp(b);
      offer(b);
      hear(b, b.drain());
      waterChanged(b);
      writeWater(b);
      draw(b);
      if (tick % EVERY === 1) {
        crumble(b);
        count(b);
        calmed(b);
      }
    },
    save() {
      const b = board;
      if (!b) return pending;
      const loose = new Set(b.run.s.goods.map((g) => g.made));
      return {
        version: 1,
        board: saveBoard(b, bounds),
        made: [...made].filter(([id]) => loose.has(id)).map(([id, m]) => [id, m.farm ?? '', m.earned]),
        churned: [...churned],
        armCut: armCuts,
        freeFor: [...freeFor],
        dampen: [...b.damp],
        plan: PLAN_SEEDED,
      };
    },
    load(data) {
      const save = data as LandSystemSave | null;
      // Drop the board's actors from the picture; the save's come back on the first step.
      for (const actor of drawn.values()) game.actors.delete(actor.id);
      drawn.clear();
      board = null;
      wetBefore = null;
      wetSeen = -1;
      unwritten.clear();
      stale.clear();
      computed.clear();
      pending = save?.version === 1 && save.board ? save : null;
      if (!pending) {
        made.clear();
        churned.clear();
        armCuts = 0;
        freeFor.clear();
      }
    },
  };
}
