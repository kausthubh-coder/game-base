// The twelve lesson meadows of section 4, each with its reference builds. A meadow starts unbuilt. V1 is at
// most two strokes from it; V2 and V3 are loaded as ordinary terrain. The rules never read a meadow's name.
import { cell, type Tile } from './board.sim.ts';
import { blankTiles, type Dial, type Item, type Species } from './state.sim.ts';
import type { Stroke } from './strokes.sim.ts';

/** Paints a meadow's ground. */
export class Ground {
  tiles: Tile[] = blankTiles();
  at(x: number, z: number) {
    return this.tiles[cell(x, z)];
  }
  set(x: number, z: number, t: Partial<Tile>) {
    Object.assign(this.at(x, z), t);
    return this;
  }
  /** A row or column of ditch at height h, from (x0,z0) to (x1,z1) inclusive. */
  ditch(x0: number, z0: number, x1: number, z1: number, h = 0) {
    return this.each(x0, z0, x1, z1, (x, z) => this.set(x, z, { surface: 'ditch', h }));
  }
  each(x0: number, z0: number, x1: number, z1: number, f: (x: number, z: number) => void) {
    for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++)
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) f(x, z);
    return this;
  }
  /** Heights for a block of tiles. */
  raise(x0: number, z0: number, x1: number, z1: number, h: number) {
    return this.each(x0, z0, x1, z1, (x, z) => this.set(x, z, { h }));
  }
  wheat(x: number, z: number, stage = 3, sown = true) {
    return this.set(x, z, { surface: this.at(x, z).surface === 'ditch' ? 'ditch' : 'soil', plant: 'wheat', stage, sown });
  }
  plant(x: number, z: number, plant: Tile['plant']) {
    const keep = this.at(x, z).surface;
    return this.set(x, z, {
      surface: plant === 'reeds' || keep === 'ditch' ? keep : 'soil',
      plant,
      stage: 1,
    });
  }
  part(x: number, z: number, part: Tile['part'], face = 1, set = 0) {
    return this.set(x, z, { part, face, set });
  }
}

export type Tier = 'V1' | 'V2' | 'V3';
export interface Meadow {
  name: string;
  /** The good its tier table counts. */
  good: Item;
  dial: Dial;
  ground(g: Ground): void;
  /** Creatures and people on the board at the start, and where wild ones come from. */
  actors?: [Species, number, number, Record<string, unknown>?][];
  spawns?: Partial<Record<Species, [number, number]>>;
  /** At most two strokes from the meadow. */
  v1: Stroke[];
  v2(g: Ground): void;
  v3(g: Ground): void;
  /** Creatures and people that only a build brings, such as a worker at a job post. */
  cast?: Partial<Record<Tier, [Species, number, number, Record<string, unknown>?][]>>;
  /** Starting countdowns, by name. */
  clocks?: Record<string, number>;
}

const t = (x: number, z: number) => cell(x, z);
const line = (x0: number, z0: number, x1: number, z1: number) => {
  const out: number[] = [];
  for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++)
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) out.push(t(x, z));
  return out;
};

// 4.1 Mossling stones. A spring feeds a working wheat ditch east along row 4; a dry stone stands under a tree two
// tiles past its end. V3 extends the same ditch as the feeder, with four roofed stones north of it and a
// deepened drain beyond them running back west to one chest.
const moss: Meadow = {
  name: 'Mossling stones',
  good: 'moss_fiber',
  dial: 'day',
  ground(g) {
    g.set(2, 4, { surface: 'spring' }).ditch(3, 4, 6, 4);
    for (const x of [3, 4, 5]) g.wheat(x, 5, 1);
    g.set(8, 3, { surface: 'stone', cover: 'tree' });
  },
  actors: [['mossling', 13, 1]],
  spawns: { mossling: [14, 0] },
  v1: [{ tool: 'dig', tiles: line(7, 4, 8, 4) }],
  v2(g) {
    g.ditch(7, 4, 7, 4).ditch(8, 4, 8, 4, -1).set(9, 4, { part: 'chest', face: 2, h: -1 });
  },
  v3(g) {
    g.ditch(7, 4, 12, 4).ditch(13, 2, 13, 4, -1).ditch(6, 2, 12, 2, -1);
    for (const x of [6, 8, 10, 12]) g.set(x, 3, { surface: 'stone', cover: 'roof' });
    g.set(5, 2, { part: 'chest', face: 0, h: -1 }).part(9, 2, 'bridge');
  },
};

// 4.2 Wheat field. A hillside: the spring stands one step up at the west edge. V1 branches a ditch off it and
// sows its bank. V2 is the flushed terrace: a lower ditch at ground level runs east to a chest, with a sown
// furrow of eight one step above it on each side, each behind a floodgate on the upper ditch by the spring. V3
// adds a water clock in the upper ditch between the gates, and Dax sowing the stubble.
const wheatField = (g: Ground) => {
  g.raise(2, 4, 11, 5, 1).raise(2, 7, 11, 8, 1);
  g.ditch(1, 6, 1, 6, 1).ditch(2, 6, 11, 6, 0).set(12, 6, { part: 'chest', face: 2, h: 0 });
  for (const z of [5, 7]) {
    g.ditch(1, z, 9, z, 1).part(1, z, 'gate');
    for (let x = 2; x <= 9; x++) g.wheat(x, z, 0);
  }
};
const wheat: Meadow = {
  name: 'Wheat field',
  good: 'wheat',
  dial: 'day',
  ground(g) {
    g.raise(0, 0, 1, 11, 1).set(0, 6, { surface: 'spring', h: 1 });
  },
  v1: [
    { tool: 'dig', tiles: line(1, 6, 4, 6) },
    { tool: 'sow', tiles: line(1, 5, 4, 5) },
  ],
  v2: wheatField,
  v3(g) {
    wheatField(g);
    g.part(1, 6, 'clock', 1, 12).part(6, 9, 'jobpost');
  },
  cast: { V3: [['dax', 6, 9, { job: 'sow', post: cell(6, 9) }]] },
};

export const MEADOWS = { moss, wheat } satisfies Record<string, Meadow>;
export type MeadowId = keyof typeof MEADOWS;
export const isMeadow = (id: string): id is MeadowId => Object.hasOwn(MEADOWS, id);
export { line, t as tileAt };
