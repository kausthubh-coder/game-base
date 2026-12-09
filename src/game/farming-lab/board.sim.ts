// The lab board of section 3.1: tiles that store height, surface, soil, cover, a part and a plant, and the states
// worked out from them after every edit: water with its reach, flow, damp, light and still ends. Moss is the one
// board state with a clock, stepped by `stepMoss`. The board's size is a `Grid`: the lab's meadows are 16 by 12,
// and the campaign's land is the same rules on a larger grid (docs/round-nov29/farming-campaign.md, 1.1).
import { BOARD, LIGHT, MOSS, WATER, steps } from './numbers.sim.ts';

/** East, south, west, north: the order every rule tries neighbours in, so a run is the same every time. */
export const DIRS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;
export interface Point {
  x: number;
  z: number;
}

/** A board's size and the tile arithmetic on it. Tiles are numbered row by row, `z * width + x`. */
export interface Grid {
  readonly width: number;
  readonly depth: number;
  readonly size: number;
  inside(x: number, z: number): boolean;
  cell(x: number, z: number): number;
  point(i: number): Point;
  /** The tile one step from `i` in direction `d`, or -1 off the board. */
  toward(i: number, d: number): number;
  /** Each tile's neighbours on the board, east, south, west, north. */
  readonly neighbors: readonly (readonly number[])[];
  /** "Within n" everywhere in the lab: the square of tiles n steps round, as the lamp's pool is drawn. */
  within(a: number, b: number, n: number): boolean;
  apart(a: number, b: number): number;
  /** Calls `f` on every tile of the square `n` round `i`, in tile order, so a scan of the square meets tiles in
   * the same order as a scan of the whole board. */
  square(i: number, n: number, f: (j: number) => void): void;
}

export function makeGrid(width: number, depth: number): Grid {
  const size = width * depth;
  const inside = (x: number, z: number) =>
    Number.isInteger(x) && Number.isInteger(z) && x >= 0 && z >= 0 && x < width && z < depth;
  const cell = (x: number, z: number) => z * width + x;
  const point = (i: number): Point => ({ x: i % width, z: Math.floor(i / width) });
  const toward = (i: number, d: number) => {
    const x = (i % width) + DIRS[d][0],
      z = Math.floor(i / width) + DIRS[d][1];
    return inside(x, z) ? cell(x, z) : -1;
  };
  const neighbors: number[][] = Array.from({ length: size }, (_, i) => {
    const out: number[] = [];
    for (let d = 0; d < 4; d++) {
      const j = toward(i, d);
      if (j >= 0) out.push(j);
    }
    return out;
  });
  const within = (a: number, b: number, n: number) =>
    Math.abs((a % width) - (b % width)) <= n && Math.abs(Math.floor(a / width) - Math.floor(b / width)) <= n;
  const apart = (a: number, b: number) =>
    Math.max(Math.abs((a % width) - (b % width)), Math.abs(Math.floor(a / width) - Math.floor(b / width)));
  const square = (i: number, n: number, f: (j: number) => void) => {
    const x = i % width,
      z = Math.floor(i / width);
    const x0 = Math.max(0, x - n),
      x1 = Math.min(width - 1, x + n),
      z1 = Math.min(depth - 1, z + n);
    for (let zz = Math.max(0, z - n); zz <= z1; zz++) for (let xx = x0; xx <= x1; xx++) f(zz * width + xx);
  };
  return { width, depth, size, inside, cell, point, toward, neighbors, within, apart, square };
}

/** The lab's 16 by 12 board. The names below are its tile arithmetic, for the meadows, the page and the tests;
 * the rules read the grid of the run they step. */
export const LAB_GRID = makeGrid(BOARD.width, BOARD.depth);
export const WIDTH = LAB_GRID.width;
export const DEPTH = LAB_GRID.depth;
export const SIZE = LAB_GRID.size;
export const { inside, cell, point, toward, neighbors, within, apart } = LAB_GRID;

export type Surface = 'grass' | 'soil' | 'stone' | 'ditch' | 'spring';
export type SoilState = 'plain' | 'churned' | 'stubble';
export type Cover = 'none' | 'tree' | 'roof' | 'hatch';
export type Part =
  | 'none'
  | 'fence'
  | 'post'
  | 'bridge'
  | 'chest'
  | 'bigchest'
  | 'lamp'
  | 'beebox'
  | 'stove'
  | 'table'
  | 'gate'
  | 'clock'
  | 'wheel'
  | 'den'
  | 'jobpost'
  | 'chute'
  | 'storehouse';
export type Plant = 'none' | 'wheat' | 'thistle' | 'carrot' | 'flower' | 'hedge' | 'reeds';

export interface Tile {
  h: number;
  surface: Surface;
  soil: SoilState;
  cover: Cover;
  part: Part;
  /** The direction a chest, lamp, den, box or stove faces: its mouth or front is the tile that way. A chute
   * carries goods that way. */
  face: number;
  plant: Plant;
  /** Wheat: 0 to 3, 3 ripe. Thistle, hedge, flower, carrot: 1 when grown, in fruit or in nectar. */
  stage: number;
  /** Steps of growth toward the next stage. */
  grow: number;
  /** Wheat that was sown gives 2; wheat grown back from stubble gives 1. */
  sown: boolean;
  /** Steps left: a floodgate open, a hatch shut. For a water clock, steps since it last tipped. */
  timer: number;
  /** A water clock's period in seconds. A gate or hatch held by a lever: 1 held open or shut, 0 free. */
  set: number;
  /** Steps of moss growth, up to MOSS.grow, and steps since moss lost what it needs. */
  moss: number;
  dry: number;
  /** Steps since this soil was churned and left empty. */
  churnAge: number;
  brass: boolean;
}

export const blankTile = (): Tile => ({
  h: 0,
  surface: 'grass',
  soil: 'plain',
  cover: 'none',
  part: 'none',
  face: 1,
  plant: 'none',
  stage: 0,
  grow: 0,
  sown: false,
  timer: 0,
  set: 0,
  moss: 0,
  dry: 0,
  churnAge: 0,
  brass: false,
});

export const LIGHT_NONE = 0,
  LIGHT_SUN = 1,
  LIGHT_LAMP = 2;

/** What the board works out from its tiles. Never saved: `derive` rebuilds it after a load. */
export interface Land {
  grid: Grid;
  water: Uint8Array;
  /** The tile a water tile flows toward, or -1 when it is still. */
  flow: Int32Array;
  /** Steps along the water from its spring, and tiles of level water since the spring or the last drop. */
  dist: Int32Array;
  reach: Int32Array;
  damp: Uint8Array;
  shade: Uint8Array;
  lamp: Uint8Array;
  light: Uint8Array;
  night: boolean;
  /**
   * How many times `derive` worked this land out. Water, flow, damp, shade and light change only then (and damp
   * where a damp list is laid over it), so a reader that copies them can skip a step on which this did not move.
   */
  derived: number;
  /**
   * The tiles where a rule has something to do, in tile order: stone or moss, a plant, churned soil, a part or a
   * hatch. The rules that would scan every tile scan these. A rule that makes a tile busy between two workings
   * out calls `markBusy`; one that makes it idle may leave it listed, as a listed idle tile does nothing.
   */
  busy: number[];
  /** The lamps and the water tiles, in tile order. */
  lamps: number[];
  wet: number[];
  /** Scratch for the water's spread. */
  queue: Int32Array;
}
export function emptyLand(grid: Grid = LAB_GRID): Land {
  const n = grid.size;
  return {
    grid,
    water: new Uint8Array(n),
    flow: new Int32Array(n),
    dist: new Int32Array(n),
    reach: new Int32Array(n),
    damp: new Uint8Array(n),
    shade: new Uint8Array(n),
    lamp: new Uint8Array(n),
    light: new Uint8Array(n),
    night: false,
    derived: 0,
    busy: [],
    lamps: [],
    wet: [],
    queue: new Int32Array(n * 12),
  };
}

/** A tile with something for a rule to do. */
export const isBusy = (t: Tile) =>
  t.surface === 'stone' ||
  t.moss > 0 ||
  t.dry > 0 ||
  t.plant !== 'none' ||
  t.soil === 'churned' ||
  t.part !== 'none' ||
  t.cover === 'hatch';
/** Lists a tile a rule has just made busy, keeping the list in tile order. */
export function markBusy(land: Land, i: number) {
  const b = land.busy;
  let lo = 0,
    hi = b.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (b[mid] < i) lo = mid + 1;
    else hi = mid;
  }
  if (b[lo] !== i) b.splice(lo, 0, i);
}

/** A collector chest of either size. */
export const isChest = (p: Part) => p === 'chest' || p === 'bigchest';
export const gateOpen = (t: Tile) => t.part === 'gate' && (t.timer > 0 || t.set === 1);
export const hatchShut = (t: Tile) => t.cover === 'hatch' && (t.timer > 0 || t.set === 1);
/** A tile water may stand in: a ditch or spring, with no shut floodgate. */
export const carriesWater = (t: Tile) =>
  (t.surface === 'ditch' || t.surface === 'spring') && (t.part !== 'gate' || gateOpen(t));

/** Rebuilds every worked-out state of the board in place. */
export function derive(tiles: readonly Tile[], night: boolean, land: Land) {
  const { grid, water, flow, dist, reach, damp, shade, lamp, light, queue } = land;
  const { size, neighbors } = grid;
  land.night = night;
  land.derived++;
  water.fill(0);
  flow.fill(-1);
  dist.fill(-1);
  reach.fill(32767);
  // Water: spread down or level along ditches. Level tiles spend reach; a drop restarts it. Keep the smallest
  // reach each tile can get, so a tile any path can water is watered.
  let head = 0,
    tail = 0;
  for (let i = 0; i < size; i++)
    if (tiles[i].surface === 'spring') {
      reach[i] = 0;
      dist[i] = 0;
      queue[tail++] = i;
    }
  while (head < tail) {
    const i = queue[head++],
      t = tiles[i];
    water[i] = 1;
    for (const j of neighbors[i]) {
      const n = tiles[j];
      if (n.h > t.h || n.surface !== 'ditch' || !carriesWater(n)) continue;
      const r = n.h < t.h ? 0 : reach[i] + 1;
      if (r > WATER.reach || r >= reach[j]) continue;
      reach[j] = r;
      dist[j] = dist[i] + 1;
      if (tail < queue.length) queue[tail++] = j;
    }
  }
  const { busy, lamps, wet } = land;
  busy.length = 0;
  lamps.length = 0;
  wet.length = 0;
  shade.fill(0);
  lamp.fill(0);
  // Flow: toward a lower water neighbour first, else a level one farther from the spring.
  for (let i = 0; i < size; i++) {
    const t = tiles[i];
    if (isBusy(t)) busy.push(i);
    if (t.cover === 'tree') {
      shade[i] = 1;
      for (const j of neighbors[i]) shade[j] = 1;
    } else if (t.cover === 'roof' || hatchShut(t)) shade[i] = 1;
    if (t.part === 'lamp') {
      lamps.push(i);
      grid.square(i, LIGHT.lampRadius, (j) => {
        lamp[j] = 1;
      });
    }
    if (!water[i]) {
      reach[i] = -1;
      continue;
    }
    wet.push(i);
    let best = -1;
    for (const j of neighbors[i]) {
      if (!water[j] || tiles[j].h > t.h) continue;
      if (tiles[j].h === t.h && dist[j] <= dist[i]) continue;
      if (best < 0 || tiles[j].h < tiles[best].h) best = j;
    }
    flow[i] = best;
  }
  for (let i = 0; i < size; i++) {
    light[i] = !night && !shade[i] ? LIGHT_SUN : lamp[i] ? LIGHT_LAMP : LIGHT_NONE;
    let d = water[i];
    if (!d)
      for (const j of neighbors[i])
        if (water[j] && Math.abs(tiles[j].h - tiles[i].h) <= WATER.dampRise) d = 1;
    damp[i] = d;
  }
}

/** The last tile of a ditch, where the water has nowhere to go. */
export const stillEnd = (tiles: readonly Tile[], land: Land, i: number) =>
  land.water[i] === 1 && land.flow[i] < 0 && tiles[i].surface !== 'spring';
export const awash = (tiles: readonly Tile[], land: Land, i: number) =>
  land.water[i] === 1 && tiles[i].plant !== 'none';
/** Stone that is damp, dry of standing water, and has no light. */
export const mossCan = (tiles: readonly Tile[], land: Land, i: number) =>
  tiles[i].surface === 'stone' && land.damp[i] === 1 && !land.water[i] && land.light[i] === LIGHT_NONE;
const mossGrow = steps(MOSS.grow),
  mossFade = steps(MOSS.fade);
export const hasMoss = (t: Tile) => t.moss >= mossGrow;
/** Moss grows in 3 s where it can and is gone 2 s after it no longer can. */
export function stepMoss(tiles: Tile[], land: Land) {
  for (const i of land.busy) {
    const t = tiles[i];
    if (t.surface !== 'stone') {
      t.moss = 0;
      t.dry = 0;
      continue;
    }
    if (mossCan(tiles, land, i)) {
      t.dry = 0;
      if (t.moss < mossGrow) t.moss++;
    } else if (t.moss > 0 && ++t.dry >= mossFade) {
      t.moss = 0;
      t.dry = 0;
    }
  }
}
