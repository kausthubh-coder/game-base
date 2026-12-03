// The lab board of section 3.1: 16 by 12 tiles that store height, surface, soil, cover, a part and a plant, and
// the states worked out from them after every edit: water with its reach, flow, damp, light and still ends.
// Moss is the one board state with a clock, stepped by `stepMoss`.
import { BOARD, LIGHT, MOSS, WATER, steps } from './numbers.sim.ts';

export const WIDTH = BOARD.width;
export const DEPTH = BOARD.depth;
export const SIZE = WIDTH * DEPTH;
export const inside = (x: number, z: number) =>
  Number.isInteger(x) && Number.isInteger(z) && x >= 0 && z >= 0 && x < WIDTH && z < DEPTH;
export const cell = (x: number, z: number) => z * WIDTH + x;
export const point = (i: number) => ({ x: i % WIDTH, z: Math.floor(i / WIDTH) });
export type Point = ReturnType<typeof point>;
/** East, south, west, north: the order every rule tries neighbours in, so a run is the same every time. */
export const DIRS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;
/** The tile one step from `i` in direction `d`, or -1 off the board. */
export function toward(i: number, d: number) {
  const x = (i % WIDTH) + DIRS[d][0],
    z = Math.floor(i / WIDTH) + DIRS[d][1];
  return inside(x, z) ? cell(x, z) : -1;
}
export const neighbors: readonly number[][] = Array.from({ length: SIZE }, (_, i) =>
  [0, 1, 2, 3].map((d) => toward(i, d)).filter((j) => j >= 0),
);
/** "Within n" everywhere in the lab: the square of tiles n steps round, as the lamp's pool is drawn. */
export function within(a: number, b: number, n: number) {
  return (
    Math.abs((a % WIDTH) - (b % WIDTH)) <= n &&
    Math.abs(Math.floor(a / WIDTH) - Math.floor(b / WIDTH)) <= n
  );
}
export function apart(a: number, b: number) {
  return Math.max(
    Math.abs((a % WIDTH) - (b % WIDTH)),
    Math.abs(Math.floor(a / WIDTH) - Math.floor(b / WIDTH)),
  );
}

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
  water: Uint8Array;
  /** The tile a water tile flows toward, or -1 when it is still. */
  flow: Int16Array;
  /** Steps along the water from its spring, and tiles of level water since the spring or the last drop. */
  dist: Int16Array;
  reach: Int16Array;
  damp: Uint8Array;
  shade: Uint8Array;
  lamp: Uint8Array;
  light: Uint8Array;
  night: boolean;
}
export function emptyLand(): Land {
  return {
    water: new Uint8Array(SIZE),
    flow: new Int16Array(SIZE),
    dist: new Int16Array(SIZE),
    reach: new Int16Array(SIZE),
    damp: new Uint8Array(SIZE),
    shade: new Uint8Array(SIZE),
    lamp: new Uint8Array(SIZE),
    light: new Uint8Array(SIZE),
    night: false,
  };
}

/** A collector chest of either size. */
export const isChest = (p: Part) => p === 'chest' || p === 'bigchest';
export const gateOpen = (t: Tile) => t.part === 'gate' && (t.timer > 0 || t.set === 1);
export const hatchShut = (t: Tile) => t.cover === 'hatch' && (t.timer > 0 || t.set === 1);
/** A tile water may stand in: a ditch or spring, with no shut floodgate. */
export const carriesWater = (t: Tile) =>
  (t.surface === 'ditch' || t.surface === 'spring') && (t.part !== 'gate' || gateOpen(t));

const queue = new Int16Array(SIZE * 12);
/** Rebuilds every worked-out state of the board in place. */
export function derive(tiles: readonly Tile[], night: boolean, land: Land) {
  const { water, flow, dist, reach, damp, shade, lamp, light } = land;
  land.night = night;
  water.fill(0);
  flow.fill(-1);
  dist.fill(-1);
  reach.fill(32767);
  // Water: spread down or level along ditches. Level tiles spend reach; a drop restarts it. Keep the smallest
  // reach each tile can get, so a tile any path can water is watered.
  let head = 0,
    tail = 0;
  for (let i = 0; i < SIZE; i++)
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
  for (let i = 0; i < SIZE; i++) if (!water[i]) reach[i] = -1;
  // Flow: toward a lower water neighbour first, else a level one farther from the spring.
  for (let i = 0; i < SIZE; i++) {
    if (!water[i]) continue;
    let best = -1;
    for (const j of neighbors[i]) {
      if (!water[j] || tiles[j].h > tiles[i].h) continue;
      if (tiles[j].h === tiles[i].h && dist[j] <= dist[i]) continue;
      if (best < 0 || tiles[j].h < tiles[best].h) best = j;
    }
    flow[i] = best;
  }
  shade.fill(0);
  lamp.fill(0);
  for (let i = 0; i < SIZE; i++) {
    const t = tiles[i];
    if (t.cover === 'tree') {
      shade[i] = 1;
      for (const j of neighbors[i]) shade[j] = 1;
    } else if (t.cover === 'roof' || hatchShut(t)) shade[i] = 1;
    if (t.part === 'lamp')
      for (let j = 0; j < SIZE; j++) if (within(i, j, LIGHT.lampRadius)) lamp[j] = 1;
  }
  for (let i = 0; i < SIZE; i++) {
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
  for (let i = 0; i < SIZE; i++) {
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
