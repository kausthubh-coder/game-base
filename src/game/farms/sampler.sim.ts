// The sampler (docs/round-nov29/farming-campaign.md 1.2): one block column of the world, with the hole the spade
// dug there and the thing placed on it, read into the sampled fields of a lab tile. The owned fields (crops, moss,
// timers) are the board's and never come from here.
import { blockId } from '../../content/blocks.ts';
import { LIQUID, SOLID } from '../../features/world/chunk.sim.ts';
import type { Cover, Part, Surface } from '../farming-lab/board.sim.ts';

/** What the sampler reads of a world: the real one, or the untouched land built from the seed alone. */
export interface ColumnWorld {
  getBlock(x: number, y: number, z: number): number;
  /** One above the column's top solid block. */
  heightAt(x: number, z: number): number;
  /** True under the crown of a painted tree. */
  canopyAt(x: number, y: number, z: number): boolean;
}

export interface Sampled {
  h: number;
  surface: Surface;
  cover: Cover;
  part: Part;
  /** Lab direction: 0 east, 1 south, 2 west, 3 north. */
  face: number;
}

/** A placed thing standing in a column. */
export interface PlacedHere {
  kind: string;
  /** Its lowest cell and its height in blocks. */
  y: number;
  high: number;
  quarterTurns: number;
}

export interface ColumnExtras {
  /** The lowest cell the spade opened in this column, or null when it was never dug. */
  holeY: number | null;
  placed: PlacedHere | null;
  /** The column's height on the untouched land, or null while sampling the untouched land itself. A solid block more
   * than 2 above it is a roof over the column, not its ground. With no height, a solid block over air is a roof. */
  ref: number | null;
  /** A switchable lamp counts as a lamp only while it is lit. */
  lit?: boolean;
}

const AIR = 0;
const LAMP = blockId('lamp');
const TILLED = blockId('tilled_soil');
const STONES = new Set([blockId('stone'), blockId('cobble'), blockId('stone_brick'), blockId('mossy_stone')]);
const LEAVES = new Set([blockId('oak_leaves'), blockId('pine_needles')]);
const TOP = 63;
/** How far above its untouched height a column may be built up and still be ground. */
const MOUND = 2;

/** Placed kinds the board knows, by the lab part they are. Anything else placed is an obstacle that does nothing. */
const PART_OF: Readonly<Record<string, Part>> = {
  fence: 'fence',
  post: 'post',
  plank_bridge: 'bridge',
  collector_chest: 'chest',
  big_chest: 'bigchest',
  switch_lamp: 'lamp',
  bee_box: 'beebox',
  oven: 'stove',
  table: 'table',
  floodgate: 'gate',
  water_clock: 'clock',
  waterwheel: 'wheel',
  den: 'den',
  job_post: 'jobpost',
  chute: 'chute',
  storehouse: 'storehouse',
};
/** Placed kinds that are a cover over the column, not a part on it. */
const COVER_OF: Readonly<Record<string, Cover>> = { hatch: 'hatch', roof_panel: 'roof' };

/** A placeable's quarter turns (0 north, 1 east, 2 south, 3 west, as the machines' FRONT) as the lab's direction. */
export const faceOf = (quarterTurns: number): number => ((quarterTurns & 3) + 3) % 4;
/** The other way: a lab direction as quarter turns. */
export const turnsOf = (face: number): number => (face + 1) & 3;

export function sampleColumn(world: ColumnWorld, x: number, z: number, extras: ColumnExtras): Sampled {
  const { holeY, placed, ref } = extras;
  let covered = false,
    lamp = false,
    water = -1,
    ground = -1;
  const top = Math.min(TOP, Math.max(world.heightAt(x, z) + 2, holeY ?? 0));
  for (let y = top; y >= 0; y--) {
    const b = world.getBlock(x, y, z);
    if (b === AIR) continue;
    // The barrier a placed thing stands in is the thing, not ground.
    if (placed && y >= placed.y && y < placed.y + placed.high) continue;
    if (b === LAMP) {
      lamp = true;
      continue;
    }
    if (LEAVES.has(b)) {
      covered = true;
      continue;
    }
    if (LIQUID[b]) {
      if (water < 0) water = y;
      continue;
    }
    if (!SOLID[b]) continue;
    if (ref !== null && water < 0 && y > ref + MOUND) {
      covered = true;
      continue;
    }
    // The untouched land has no height to measure a roof against: there a block with open air under it is a roof
    // over the column, as the Rootsnare's plank roof over its bed is, and the ground is further down.
    if (ref === null && water < 0 && y > 0 && world.getBlock(x, y - 1, z) === AIR) {
      covered = true;
      continue;
    }
    ground = y;
    break;
  }
  let surface: Surface;
  let h: number;
  if (holeY !== null) {
    surface = 'ditch';
    h = holeY;
  } else if (water >= 0) {
    surface = 'spring';
    h = water;
  } else {
    const b = world.getBlock(x, ground, z);
    surface = b === TILLED ? 'soil' : STONES.has(b) ? 'stone' : 'grass';
    h = ground;
  }
  let part: Part = 'none';
  let cover: Cover = 'none';
  let face = 1;
  if (placed) {
    const c = COVER_OF[placed.kind];
    if (c) cover = c;
    else {
      part = PART_OF[placed.kind] ?? 'fence';
      if (placed.kind === 'switch_lamp' && extras.lit === false) part = 'fence';
    }
    face = faceOf(placed.quarterTurns);
  } else if (lamp) part = 'lamp';
  if (cover === 'none' && (covered || world.canopyAt(x, h + 1.5, z))) cover = 'roof';
  return { h, surface, cover, part, face };
}
