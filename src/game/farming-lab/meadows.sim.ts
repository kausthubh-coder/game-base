// The twelve lesson meadows of section 4, each with its reference builds. A meadow starts unbuilt. V1 is at
// most two strokes from it; V2 and V3 are loaded as ordinary terrain. The rules never read a meadow's name.
import { cell, type Tile } from './board.sim.ts';
import { blankTiles, type Dial, type Item, type Species } from './state.sim.ts';
import type { Stroke } from './strokes.sim.ts';
import type { Filter } from '../storage/chute.sim.ts';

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
  /** What the player's bag holds at the start. */
  bag?: Partial<Record<Item, number>>;
  /** Starting countdowns, by name. */
  clocks?: Record<string, number>;
  /** Filters of the chute lines the meadow starts with, by each line's first tile. */
  chutes?: [number, number, Filter<Item>][];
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
    g.set(5, 2, { part: 'bigchest', face: 0, h: -1 }).part(9, 2, 'bridge');
  },
};

// 4.2 Wheat field. A hillside: the spring stands one step up at the west edge. V1 branches a ditch off it and
// sows its bank. V2 is the flushed terrace: a lower ditch at ground level runs east to a chest, with a sown
// furrow of eight one step above it on each side, each behind a floodgate on the upper ditch by the spring. V3
// adds a water clock in the upper ditch between the gates, and Dax sowing the stubble.
const wheatField = (g: Ground, chest: 'chest' | 'bigchest' = 'bigchest') => {
  g.raise(2, 4, 11, 5, 1).raise(2, 7, 11, 8, 1);
  g.ditch(1, 6, 1, 6, 1).ditch(2, 6, 11, 6, 0).set(12, 6, { part: chest, face: 2, h: 0 });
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

// 4.3 Thistle run. A calmed Thistlehog and one patch of thistles at the west end of a strip of grass. V1 plants
// a second patch six tiles east and a post beside the path. V2 has three posts. V3 is a straight fenced lane
// with six posts along its north side, a water clock in the ditch at the west end, and the ditch deepened
// along the low south side to a chest.
const thistle: Meadow = {
  name: 'Thistle run',
  good: 'quill',
  dial: 'day',
  ground(g) {
    g.plant(2, 5, 'thistle').plant(2, 4, 'thistle');
    g.set(0, 6, { surface: 'spring' });
  },
  actors: [['thistlehog', 3, 5]],
  v1: [
    { tool: 'plant', plant: 'thistle', tiles: line(8, 4, 8, 5) },
    { tool: 'part', part: 'post', tiles: [cell(5, 6)] },
  ],
  v2(g) {
    g.plant(8, 5, 'thistle').plant(8, 4, 'thistle');
    for (const x of [4, 5, 6]) g.part(x, 6, 'post');
  },
  v3(g) {
    g.set(2, 4, { plant: 'none', surface: 'grass' }).plant(3, 5, 'thistle');
    g.ditch(1, 6, 10, 6, -1).set(11, 6, { part: 'bigchest', face: 2, h: -1 }).part(1, 6, 'clock', 1, 12);
    for (let x = 1; x <= 12; x++) g.part(x, 4, x >= 4 && x <= 9 ? 'post' : 'fence');
    g.plant(10, 5, 'thistle').plant(11, 5, 'thistle').part(12, 5, 'fence').part(1, 5, 'fence');
  },
};

// 4.6 Gearling pit. A slope from the hill in the north down to a stream along row 9. V1 sets a wheel in the
// stream and a stone slab at the foot of the step on the Gearling's way down. V2 lays a lap: a raised bank above
// the stream ends in a drop onto stone with a fence beyond, so the Gearling strikes, turns into the stream below
// the wheel, is carried down, climbs out and rolls back. Its springs float to the still end and wait there for a
// hand. V3 ends the same stream at a chest. (The design's V3 is a lap of three strikes; see the rules status.)
const gearlingSlope = (g: Ground) => {
  g.raise(0, 0, 15, 2, 2).raise(0, 3, 15, 4, 1);
  g.set(4, 9, { surface: 'spring' }).ditch(5, 9, 14, 9);
};
const lap = (g: Ground) => {
  g.part(5, 9, 'wheel').ditch(8, 9, 14, 9, -1).part(15, 9, 'fence');
  g.raise(9, 8, 13, 8, 1).set(8, 8, { surface: 'stone' }).part(7, 8, 'fence').part(14, 10, 'fence');
};
const gearling: Meadow = {
  name: 'Gearling pit',
  good: 'gear_spring',
  dial: 'day',
  ground: gearlingSlope,
  spawns: { gearling: [12, 0] },
  v1: [
    { tool: 'part', part: 'wheel', tiles: [cell(5, 9)] },
    { tool: 'stone', tiles: [cell(12, 5)] },
  ],
  v2: lap,
  v3(g) {
    lap(g);
    g.set(15, 9, { part: 'bigchest', face: 2, h: -1 });
  },
};

// 4.4 Bait field. One Burrower at the wood's edge to the north, rival wild roots in the open sun far off. V1
// plants a carrot and roofs it. V2 shuts the carrot in with four stone slabs and roofs the ring two steps out.
// V3 rings three carrots 5 apart: round each, every ring tile is paved but one, roofed, on a ledge over a ditch
// that runs to a chest.
const ringed = (g: Ground, x: number, z: number) => {
  g.plant(x, z, 'carrot');
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    g.set(x + dx, z + dz, { surface: 'stone' });
};
const bait: Meadow = {
  name: 'Bait field',
  good: 'copper',
  dial: 'day',
  ground(g) {
    g.plant(1, 10, 'carrot').plant(14, 10, 'carrot');
  },
  actors: [['burrower', 8, 1, { post: -1, dir: -1 }]],
  spawns: { burrower: [8, 0] },
  v1: [
    { tool: 'plant', plant: 'carrot', tiles: [cell(8, 5)] },
    { tool: 'roof', tiles: [cell(8, 5)] },
  ],
  v2(g) {
    ringed(g, 8, 5);
    for (const [dx, dz] of [
      [0, -2],
      [1, -1],
      [2, 0],
      [1, 1],
      [0, 2],
      [-1, 1],
      [-2, 0],
      [-1, -1],
    ])
      g.set(8 + dx, 5 + dz, { cover: 'roof' });
  },
  v3(g) {
    g.set(0, 8, { surface: 'spring' }).ditch(1, 8, 7, 8, -1).ditch(8, 8, 15, 8, -2).set(15, 9, { part: 'bigchest', face: 3, h: -2 });
    for (const x of [3, 8, 13]) {
      ringed(g, x, 5);
      for (const [dx, dz] of [
        [0, -2],
        [1, -1],
        [2, 0],
        [1, 1],
        [-1, 1],
        [-2, 0],
        [-1, -1],
      ])
        g.set(x + dx, 5 + dz, { surface: 'stone' });
      g.set(x, 7, { cover: 'roof' });
    }
  },
};

// 4.5 Fox hedge. A calmed fox and its den, a hollow log facing south, north of a short ditch from the spring.
// V1 branches the ditch past the den and plants a hedge on its bank. V2 has three hedges within 2 of the den
// and the ditch deepened past the den's mouth to a chest. V3 adds a second den 4 tiles east sharing a row of
// hedges with flowers between them, and a bee box across the ditch.
const foxDitch = (g: Ground, to: number, chest: 'chest' | 'bigchest' = 'chest') =>
  g.ditch(5, 6, 7, 6).ditch(8, 6, to, 6, -1).set(to + 1, 6, { part: chest, face: 2, h: -1 });
const fox: Meadow = {
  name: 'Fox hedge',
  good: 'carrot_seeds',
  dial: 'day',
  ground(g) {
    g.set(0, 6, { surface: 'spring' }).ditch(1, 6, 4, 6).part(8, 4, 'den', 1);
  },
  actors: [['fox', 8, 5, { home: cell(8, 4) }]],
  v1: [
    { tool: 'dig', tiles: line(5, 6, 8, 6) },
    { tool: 'plant', plant: 'hedge', tiles: [cell(7, 5)] },
  ],
  v2(g) {
    foxDitch(g, 11);
    for (const x of [7, 9, 10]) g.plant(x, 5, 'hedge');
  },
  v3(g) {
    foxDitch(g, 14, 'bigchest');
    g.part(12, 4, 'den', 1);
    for (const x of [7, 9, 11, 13]) g.plant(x, 5, 'hedge');
    for (const x of [6, 10, 14]) g.plant(x, 5, 'flower');
    g.part(10, 7, 'beebox', 3);
  },
  cast: { V3: [['fox', 12, 5, { home: cell(12, 4) }]] },
};

// 4.8 Bee boxes. A clump of three wild flowers on the bank of a short ditch. V1 stands a box within 4. V2 has a
// box beside the deepened ditch with eight flowers on the damp banks round it, its front over the water, and a
// chest downstream. V3 has three such boxes 4 apart along a ditch fed from the middle, with a chest at each end.
const bees: Meadow = {
  name: 'Bee boxes',
  good: 'honey',
  dial: 'day',
  ground(g) {
    g.set(0, 6, { surface: 'spring' }).ditch(1, 6, 5, 6);
    for (const x of [3, 4, 5]) g.plant(x, 5, 'flower');
  },
  v1: [{ tool: 'part', part: 'beebox', tiles: [cell(7, 3)] }],
  v2(g) {
    g.ditch(6, 6, 7, 6).ditch(8, 6, 12, 6, -1).set(13, 6, { part: 'chest', face: 2, h: -1 });
    g.part(8, 5, 'beebox', 1);
    for (const [x, z] of [
      [6, 5],
      [7, 5],
      [9, 5],
      [10, 5],
      [11, 5],
      [7, 7],
      [8, 7],
      [9, 7],
    ])
      g.plant(x, z, 'flower');
  },
  v3(g) {
    g.set(0, 6, { surface: 'grass' }).set(7, 6, { surface: 'spring' }).ditch(1, 6, 6, 6, -1).ditch(8, 6, 14, 6, -1);
    g.set(0, 6, { part: 'bigchest', face: 0, h: -1 }).set(15, 6, { part: 'bigchest', face: 2, h: -1 });
    for (const x of [3, 7, 11]) g.set(x, 5, { plant: 'none', surface: 'grass' }).part(x, 5, 'beebox', 1);
    for (const x of [1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14]) g.plant(x, 5, 'flower').plant(x, 7, 'flower');
  },
};

// 4.7 Lamp pond. By night. A ditch runs east along row 10 from the spring; reeds stand at the far north-east
// edge. V1 digs a short dead end north off the ditch and stands a lamp beside its last tile. V2 is a comb of
// three dead ends 3 apart, each with its lamp. V3 runs a deepened ditch behind the frogs' banks to a chest.
const comb = (g: Ground) => {
  for (const x of [4, 7, 10]) g.ditch(x, 8, x, 9).part(x + 1, 8, 'lamp', 1);
};
const pond: Meadow = {
  name: 'Lamp pond',
  good: 'frog_slick',
  dial: 'night',
  ground(g) {
    // The ditch runs west from the spring, so its own still end lies far from the lamps.
    g.set(12, 10, { surface: 'spring' }).ditch(1, 10, 11, 10).plant(15, 2, 'reeds');
  },
  spawns: { lanternfly: [15, 2], frog: [15, 2] },
  v1: [
    { tool: 'dig', tiles: line(7, 8, 7, 9) },
    { tool: 'part', part: 'lamp', face: 1, tiles: [cell(8, 8)] },
  ],
  v2: comb,
  v3(g) {
    comb(g);
    // A branch from the spring up the east side drops into the drain behind the banks.
    g.ditch(12, 6, 12, 9).ditch(3, 6, 11, 6, -1).set(2, 6, { part: 'bigchest', face: 0, h: -1 });
  },
};

// 4.9 Lamp trap. By night. Reeds at the north-east edge and no water near them; a spring far west. V1 stands a
// lamp in the open. V2 stands it on the bank of a deepened ditch to a chest, its front over the water. V3 has
// two such lamps 4 apart in a line toward a frog at a dead end, with a third lamp by the frog.
const trapDitch = (g: Ground, chest: 'chest' | 'bigchest' = 'chest') =>
  g.ditch(4, 6, 13, 6, -1).set(3, 6, { part: chest, face: 0, h: -1 });
const trap: Meadow = {
  name: 'Lamp trap',
  good: 'glow_dust',
  dial: 'night',
  ground(g) {
    g.set(14, 6, { surface: 'spring' }).plant(14, 1, 'reeds');
  },
  spawns: { lanternfly: [14, 1], frog: [14, 1] },
  v1: [{ tool: 'part', part: 'lamp', face: 1, tiles: [cell(9, 4)] }],
  v2(g) {
    trapDitch(g);
    g.part(9, 5, 'lamp', 1);
  },
  v3(g) {
    trapDitch(g, 'bigchest');
    g.part(11, 5, 'lamp', 1).part(7, 5, 'lamp', 1).part(4, 4, 'lamp', 1);
  },
};

// 4.10 Rootsnare patch. The Cycle dial. A calmed Rootsnare under a roof on dry soil, north of a short ditch. V1
// takes the roof off and branches the ditch to its feet. V2 puts a hatch over it instead. V3 has a water clock in
// the deepened ditch beside it knocking the hatch, a fence to the north, and the ditch running to a chest so the
// ropes on its east and west roll in.
const rootsnare: Meadow = {
  name: 'Rootsnare patch',
  good: 'vine_rope',
  dial: 'cycle',
  ground(g) {
    g.set(0, 6, { surface: 'spring' }).ditch(1, 6, 4, 6).set(7, 5, { surface: 'soil', cover: 'roof' });
  },
  actors: [['rootsnare', 7, 5]],
  v1: [
    { tool: 'clear', tiles: [cell(7, 5)] },
    { tool: 'dig', tiles: line(5, 6, 7, 6) },
  ],
  v2(g) {
    g.ditch(5, 6, 7, 6).set(7, 5, { cover: 'hatch' });
  },
  v3(g) {
    g.ditch(5, 6, 5, 6).ditch(6, 6, 12, 6, -1).set(13, 6, { part: 'chest', face: 2, h: -1 });
    g.set(7, 5, { cover: 'hatch' }).part(7, 4, 'fence').part(7, 6, 'clock', 1, 12);
  },
};

// 4.11 Bramble's furrow. Wren and Bramble on a field of grass, a ditch along its south side. V1 sets Wren's
// two posts ten tiles apart. V2 sets them at the two ends of a sown wheat row the hand cuts, with Dax sowing
// there. V3 runs her route along the north furrow of the flushed terrace, between posts whose feet slope into
// the lower ditch, with Dax sowing behind them.
const bramble: Meadow = {
  name: 'Bramble’s furrow',
  good: 'tusk_tip',
  dial: 'day',
  ground(g) {
    g.set(0, 6, { surface: 'spring' }).ditch(1, 6, 10, 6);
    g.set(7, 4, { brass: true });
  },
  actors: [
    ['wren', 3, 5, { job: 'walk' }],
    ['bramble', 2, 5],
  ],
  v1: [
    { tool: 'part', part: 'post', tiles: [cell(2, 4)] },
    { tool: 'part', part: 'post', tiles: [cell(12, 4)] },
  ],
  v2(g) {
    // The row runs between the ditch and a fence with her posts in it; fences close its ends.
    for (let x = 1; x <= 12; x++) g.part(x, 4, x === 2 || x === 11 ? 'post' : 'fence');
    g.part(1, 5, 'fence').part(12, 5, 'fence').part(11, 6, 'fence').part(6, 8, 'jobpost');
    // The row sits one step above its ditch, so what Bramble knocks out rolls into the water.
    g.raise(2, 5, 11, 5, 1);
    for (let x = 4; x <= 10; x++) g.wheat(x, 5, 0);
  },
  v3(g) {
    // The terrace needs its spring one step up, as in the wheat meadow.
    g.raise(0, 0, 1, 11, 1).set(0, 6, { surface: 'spring', h: 1 });
    wheatField(g);
    // Her posts stand at the two ends of the north furrow, and a fence along its bank keeps her in it. A tip
    // left at a post's foot lies on the furrow, which drains into the lower ditch.
    g.part(1, 6, 'clock', 1, 12).part(1, 4, 'post').part(10, 4, 'post').part(6, 9, 'jobpost');
    for (let x = 2; x <= 9; x++) g.part(x, 4, 'fence');
    g.part(10, 5, 'fence');
  },
  cast: {
    V2: [['dax', 6, 8, { job: 'sow', post: cell(6, 8) }]],
    V3: [['dax', 6, 9, { job: 'sow', post: cell(6, 9) }]],
  },
};

// 4.12 The kitchen. Hobb and Dax beside the clocked wheat field of 4.2 with nobody sowing it, its chest east of
// the lower ditch, and a kitchen floor eight tiles off with its table and pantry chest. The player arrives with
// a carry of wheat. V1 places the stove and puts the wheat in the pantry; after that the hand carries it. V2
// gives Dax haul posts at the field chest and the pantry. V3 runs the field's drain on to the pantry chest and
// moves Dax to sowing.
const kitchenField = (g: Ground) => {
  wheatField(g, 'chest');
  g.part(1, 6, 'clock', 1, 12);
  g.part(3, 11, 'table').part(5, 11, 'chest', 3);
};
const kitchen: Meadow = {
  name: 'The kitchen',
  good: 'bread',
  dial: 'day',
  ground(g) {
    g.raise(0, 0, 1, 11, 1).set(0, 6, { surface: 'spring', h: 1 });
    kitchenField(g);
  },
  actors: [['hobb', 4, 10, { job: 'cook', post: cell(4, 11) }]],
  bag: { wheat: 8 },
  v1: [
    { tool: 'part', part: 'stove', tiles: [cell(4, 11)] },
    { tool: 'put', item: 'wheat', tiles: [cell(5, 11)] },
  ],
  v2(g) {
    g.part(4, 11, 'stove');
  },
  v3(g) {
    // The drain leaves the field past its chest, drops twice, and ends at the pantry's mouth.
    g.set(12, 6, { part: 'none' }).ditch(12, 6, 12, 10, -1).ditch(6, 10, 11, 10, -1).ditch(5, 10, 5, 10, -2);
    g.part(4, 11, 'stove').set(5, 11, { part: 'chest', face: 3, h: -2 });
  },
  cast: {
    V2: [['dax', 11, 7, { job: 'haul', post: cell(12, 6), post2: cell(5, 11) }]],
    V3: [['dax', 6, 9, { job: 'sow', post: cell(6, 9) }]],
  },
};

export const MEADOWS = {
  moss,
  wheat,
  thistle,
  bait,
  fox,
  gearling,
  pond,
  bees,
  trap,
  rootsnare,
  bramble,
  kitchen,
} satisfies Record<string, Meadow>;
export type MeadowId = keyof typeof MEADOWS;
export const isMeadow = (id: string): id is MeadowId => Object.hasOwn(MEADOWS, id);

// Check 2's bare meadow: grass, a spring, a ditch and every wild creature's way in, no plants and no stone.
const bare: Meadow = {
  name: 'Bare meadow',
  good: 'moss_fiber',
  dial: 'day',
  ground(g) {
    g.set(0, 6, { surface: 'spring' }).ditch(1, 6, 10, 6);
  },
  spawns: { mossling: [14, 0], burrower: [8, 0], gearling: [12, 0], lanternfly: [15, 2], frog: [15, 2] },
  actors: [
    ['mossling', 13, 1],
    ['burrower', 8, 1, { post: -1, dir: -1 }],
  ],
  v1: [],
  v2() {},
  v3() {},
};

// The open meadow of section 8: a hillside with every creature and person on it, where farms can meet.
const open: Meadow = {
  name: 'Open meadow',
  good: 'moss_fiber',
  dial: 'cycle',
  ground(g) {
    g.raise(0, 0, 15, 1, 1).set(0, 6, { surface: 'spring' }).ditch(1, 6, 10, 6).ditch(11, 6, 14, 6, -1);
    g.set(15, 6, { part: 'chest', face: 2, h: -1 });
    for (const x of [3, 6, 9]) g.set(x, 5, { surface: 'stone', cover: 'roof' });
    g.part(5, 9, 'den', 3).plant(4, 7, 'hedge').plant(6, 7, 'hedge');
    for (const x of [8, 9, 10]) g.plant(x, 7, 'flower');
    g.part(9, 9, 'beebox', 1).plant(13, 9, 'thistle').plant(13, 11, 'thistle').part(12, 10, 'post');
    g.set(2, 9, { surface: 'soil', cover: 'none' });
    g.plant(1, 10, 'carrot').set(1, 10, { cover: 'roof' });
    g.part(11, 5, 'wheel').part(2, 3, 'post').part(12, 3, 'post').part(7, 11, 'stove').part(8, 11, 'chest', 2);
    g.part(6, 11, 'table').part(12, 7, 'lamp', 3).plant(15, 1, 'reeds');
    for (const x of [3, 4]) g.wheat(x, 7, 1);
  },
  spawns: { mossling: [14, 0], burrower: [0, 11], gearling: [14, 1], lanternfly: [15, 1], frog: [15, 1] },
  actors: [
    ['mossling', 13, 1],
    ['mossling', 1, 1],
    ['thistlehog', 13, 10],
    ['burrower', 0, 11, { post: -1, dir: -1 }],
    ['fox', 5, 8, { home: cell(5, 9) }],
    ['gearling', 14, 1, { n: 1, dir: -1 }],
    ['rootsnare', 2, 7],
    ['wren', 3, 4, { job: 'walk' }],
    ['bramble', 2, 4],
    ['dax', 4, 8, { job: 'sow', post: cell(4, 8) }],
    ['hobb', 7, 10, { job: 'cook', post: cell(7, 11) }],
    ['mossling', 8, 1],
  ],
  v1: [],
  v2() {},
  v3() {},
};

// The sorting store (docs/round-nov29/storage.md): Bramble's furrow at V3, whose one chest fills with wheat and
// tusk tips. Its collector is a small chest, and two chutes leave it: Only wheat north into a big chest, Everything
// else south into a small one. A storehouse beside them links all three.
const sorting: Meadow = {
  name: 'Sorting store',
  good: 'wheat',
  dial: 'day',
  ground(g) {
    bramble.ground(g);
    bramble.v3(g);
    g.part(12, 6, 'chest', 2);
    g.part(13, 6, 'chute', 0).part(14, 6, 'chute', 3).part(14, 5, 'chute', 3).part(14, 4, 'bigchest', 1);
    g.part(12, 7, 'chute', 1).part(12, 8, 'chute', 0).part(13, 8, 'chute', 0).part(14, 8, 'chest', 1);
    g.part(15, 6, 'storehouse', 2);
  },
  actors: [...(bramble.actors ?? []), ...(bramble.cast?.V3 ?? [])],
  chutes: [
    [13, 6, { mode: 'only', goods: ['wheat'] }],
    [12, 7, { mode: 'else' }],
  ],
  v1: [],
  v2() {},
  v3() {},
};

/** Places that are not lessons: the open meadow, the sorting store and check 2's bare meadow. */
export const PLACES = { ...MEADOWS, open, sorting, bare };
export type PlaceId = keyof typeof PLACES;
export { line, t as tileAt };
