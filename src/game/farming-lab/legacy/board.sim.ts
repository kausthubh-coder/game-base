// A bounded patch of real block columns. The water graph is recomputed only after a terrain edit.
import type { FieldTool, Lesson } from './meadows.sim.ts';
import { AIR, blockId } from '../../../content/blocks.ts';
import { World } from '../../../features/world/world.sim.ts';

export const WIDTH = 10;
export const DEPTH = 7;
export const inside = (x: number, z: number) =>
  Number.isInteger(x) && Number.isInteger(z) && x >= 0 && z >= 0 && x < WIDTH && z < DEPTH;
export const cell = (x: number, z: number) => z * WIDTH + x;
export const point = (i: number) => ({ x: i % WIDTH, z: Math.floor(i / WIDTH) });
export type Point = ReturnType<typeof point>;
export type Layout = 'starter' | 'open' | 'roofed' | 'collector' | 'broken' | Lesson;
export interface Ground {
  surface: 'grass' | 'stone' | 'ditch' | 'spring';
  cover: 'none' | 'tree' | 'roof';
  fixture:
    | 'none'
    | 'fence'
    | 'chest'
    | Exclude<FieldTool, 'carrot' | 'hedge' | 'flower' | 'thistle'>;
  plant: 'none' | 'carrot' | 'hedge' | 'flower' | 'thistle';
  furrow: boolean;
  buriedBrass?: boolean;
  height: number;
  crop: number;
  growth: number;
  modified: boolean;
  laidStone: boolean;
}
export interface Tile extends Ground {
  wet: boolean;
  damp: boolean;
  shaded: boolean;
  lamplit: boolean;
  moss: boolean;
  flow: Point | null;
}
const SIZE = WIDTH * DEPTH;
export const neighbors: readonly number[][] = Array.from({ length: SIZE }, (_, i) => {
  const { x, z } = point(i);
  return [
    [x + 1, z],
    [x, z + 1],
    [x - 1, z],
    [x, z - 1],
  ]
    .filter(([a, b]) => inside(a, b))
    .map(([a, b]) => cell(a, b));
});
export const blank = (): Tile => ({
  surface: 'grass',
  plant: 'none',
  furrow: false,
  cover: 'none',
  fixture: 'none',
  height: 0,
  crop: -1,
  growth: 0,
  modified: false,
  laidStone: false,
  wet: false,
  damp: false,
  shaded: false,
  lamplit: false,
  moss: false,
  flow: null,
});

export function groundFor(layout: Layout): Tile[] {
  const tiles = Array.from({ length: SIZE }, blank);
  const set = (x: number, z: number, ground: Partial<Ground>) =>
    Object.assign(tiles[cell(x, z)], ground);
  set(0, 4, { surface: 'spring' });
  // A working irrigation ditch already waters wheat. The first two digs extend it towards the tree.
  for (const x of [0, 1]) set(x, 3, { surface: 'ditch', modified: true });
  if (layout === 'starter' || layout === 'open') set(0, 2, { crop: 1, modified: true });
  // The starting patch has one natural tree shading a rock. The other examples are ordinary edits.
  if (layout === 'starter' || layout === 'open' || layout === 'broken')
    set(3, 2, { surface: 'stone', cover: 'tree' });
  if (layout === 'broken') set(2, 2, { fixture: 'fence', modified: true });
  if (layout === 'open') for (const x of [2, 3]) set(x, 3, { surface: 'ditch', modified: true });
  if (layout === 'roofed') {
    for (const z of [2, 1]) set(1, z, { surface: 'ditch', modified: true });
    set(2, 1, { surface: 'stone', cover: 'roof', modified: true });
    for (const [x, z] of [
      [1, 0],
      [2, 0],
      [3, 0],
      [3, 1],
    ])
      set(x, z, { fixture: 'fence', modified: true });
  }
  if (layout === 'collector') {
    for (let x = 2; x <= 8; x++) set(x, 3, { surface: 'ditch', height: -1, modified: true });
    set(3, 2, { surface: 'stone', cover: 'roof', modified: true });
    set(8, 4, { fixture: 'chest', height: -1, modified: true });
  }
  if (layout === 'terrace') {
    for (let x = 2; x <= 8; x++) set(x, 3, { surface: 'ditch', height: -1, modified: true });
    set(1, 2, { surface: 'ditch', modified: true });
    for (const x of [3, 4, 5]) set(x, 2, { surface: 'ditch', crop: 3, modified: true });
    set(8, 4, { fixture: 'chest', height: -1, modified: true });
  }
  if (layout === 'thistle') for (const x of [2, 8]) set(x, 3, { plant: 'thistle' });
  if (layout === 'pit') set(4, 3, { surface: 'stone', height: -1, modified: true });
  if (layout === 'apiary')
    for (const [x, z] of [
      [5, 2],
      [6, 3],
      [4, 4],
    ])
      set(x, z, { plant: 'flower' });
  if (layout === 'pond') set(1, 4, { surface: 'ditch', modified: true });
  if (layout === 'furrow') {
    set(8, 3, { plant: 'thistle' });
    set(6, 3, { buriedBrass: true });
  }
  if (layout === 'trap') set(4, 3, { fixture: 'chest', modified: true });
  if (layout === 'roots') set(4, 2, { cover: 'roof', modified: true });
  if (layout === 'kitchen') set(1, 2, { crop: 3, modified: true });
  return tiles;
}

const BASE = 52;
const ROOF = BASE + 4;
const coverBlock = { none: AIR, tree: blockId('oak_leaves'), roof: blockId('oak_plank') };
const stone = blockId('stone'),
  mossyStone = blockId('mossy_stone'),
  dirt = blockId('dirt');
const water = blockId('water'),
  grass = blockId('grass'),
  soil = blockId('tilled_soil');

export function createBoard(tiles: Tile[]) {
  const world = new World(21);
  world.load(0, 0);
  // A frontier stores distance from the spring. Flow goes down first, then farther along level channels.
  const distance = new Int16Array(SIZE);
  function refresh() {
    distance.fill(-1);
    const queue: number[] = [];
    for (let i = 0; i < SIZE; i++) {
      const t = tiles[i];
      t.wet = false;
      t.flow = null;
      if (t.surface === 'spring') {
        queue.push(i);
        distance[i] = 0;
      }
    }
    for (let n = 0; n < queue.length; n++) {
      const i = queue[n],
        t = tiles[i];
      t.wet = true;
      for (const j of neighbors[i]) {
        const next = tiles[j];
        if (distance[j] >= 0 || next.surface !== 'ditch' || next.height > t.height) continue;
        distance[j] = distance[i] + 1;
        queue.push(j);
      }
    }
    for (let i = 0; i < SIZE; i++) {
      const t = tiles[i],
        { x, z } = point(i);
      if (t.wet) {
        let best = -1;
        for (const j of neighbors[i]) {
          const other = tiles[j];
          if (!other.wet || other.height > t.height) continue;
          if (other.height === t.height && distance[j] <= distance[i]) continue;
          if (best < 0 || other.height < tiles[best].height) best = j;
        }
        if (best >= 0) t.flow = point(best);
      }
      t.lamplit = t.fixture === 'lamp' || neighbors[i].some((j) => tiles[j].fixture === 'lamp');
      t.damp =
        t.wet ||
        neighbors[i].some((j) => tiles[j].wet && Math.abs(t.height - tiles[j].height) <= 1);
      world.setBlock(x, ROOF, z, coverBlock[t.cover]);
      // Clear the old top if the player lowered a column or restored a saved version.
      for (let y = BASE + 1; y > BASE + t.height; y--) world.setBlock(x, y, z, AIR);
      t.shaded = !world.openSky(x, BASE + t.height + 1, z);
      t.moss = t.surface === 'stone' && t.damp && t.shaded;
      const top = t.wet
        ? water
        : t.surface === 'stone'
          ? t.moss
            ? mossyStone
            : stone
          : t.crop >= 0
            ? soil
            : t.surface === 'ditch'
              ? dirt
              : grass;
      world.setBlock(x, BASE + t.height, z, top);
    }
  }
  refresh();
  return { refresh };
}
