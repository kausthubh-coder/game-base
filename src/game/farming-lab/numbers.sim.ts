// Every number the Farming Lab's rules use, from section 3 of docs/round-nov29/farming-design.md. Tuning changes
// only this file. Times are lab seconds; `steps()` turns them into kernel steps at 20 a second.
import { STEP } from '../kernel.sim.ts';
import { CHESTS } from '../storage/numbers.sim.ts';

export const steps = (seconds: number) => Math.round(seconds / STEP);

/**
 * The three taste calls of section 9, each one switch. The lab builds the designer's recommendation.
 * - `soundStartles`: option A, a sound makes a rested creature give and drives an unrested one off. Option B
 *   (false): a sound only drives creatures off.
 * - `cropClock`: option B for crops in the campaign (the day clock); the lab always runs crops in lab seconds,
 *   as a fast-forward. `creatureClock`: option A, creature farms run in seconds in the campaign too.
 * - `rateTag`: option A, the tag shows goods a minute and pips. 'pictures' hides the number.
 */
export const TASTE = {
  soundStartles: true as boolean,
  creatureClock: 'seconds' as 'seconds' | 'day',
  cropClock: 'day' as 'seconds' | 'day',
  rateTag: 'number-and-pips' as 'number-and-pips' | 'pictures',
};

export const BOARD = { width: 16, depth: 12, minHeight: -2, maxHeight: 3 };

export const WATER = {
  /** Tiles of level ditch a stream reaches from its source or from its last drop. */
  reach: 10,
  /** Tiles a second a good floats on flowing water. */
  floatSpeed: 2.5,
  /** Height difference across which a neighbour still dampens a tile. */
  dampRise: 1,
};

export const LIGHT = { lampRadius: 2, treeShadeRadius: 1 };

export const MOSS = { grow: 3, fade: 2 };

export const DIAL = { cycleDay: 120, cycleNight: 60 };

export const SOUND = { clock: 3, strike: 2, clapper: 4 };

export const GOODS = {
  /** A good at rest this long starts to roll to a lower neighbour. */
  rollRest: 0.5,
  /** Seconds a rolling good takes for each tile. */
  rollStep: 0.3,
  /** A collector chest holds 40 (section 3.2). */
  chestHolds: CHESTS.small.holds as number,
  /**
   * The big chest (his call, 2026-11-30) holds 400, for builds that fill a chest in under five minutes. It costs
   * two collector chests and 4 moss fiber, and opens with the water clock at the bench (quest 7). A proposal.
   */
  bigChestHolds: CHESTS.big.holds as number,
  /**
   * The design says 4 spots (section 3.4), but its kitchen V2 and V3 bake 75 and 145 loaves with nobody clearing
   * the table. Raised for the same reason as the chest; an open question for the designer.
   */
  tableHolds: 400,
  strokeTiles: 4,
};

/** Tiles a second. A wading walker goes at half its speed. */
export const SPEED = {
  mossling: 1.5,
  thistlehog: 2,
  bolt: 6,
  burrower: 2,
  fox: 3,
  gearling: 3,
  flier: 4,
  wren: 2,
  person: 2.5,
  wade: 0.5,
};

export const WHEAT = {
  stepTime: 4,
  stages: 3,
  stubbleRegrow: 16,
  sownYield: 2,
  stubbleYield: 1,
  churnedBonus: 1,
};

export const MOSSLING = {
  settle: 3,
  rest: 24,
  /** A Mossling that has gone this long since it last gave sheds at a sound. */
  restedForSound: 8,
  /** A startled, unrested Mossling is away at the pond this long. */
  pond: 20,
  inMeadow: 6,
  arriveEvery: 10,
  rethink: 0.5,
};

export const THISTLEHOG = {
  grazeRange: 8,
  eat: 2,
  quillsPerThistle: 3,
  maxQuills: 6,
  scratch: 1.5,
  postReach: 1,
  bolt: 10,
  winded: 4,
  thistleRegrow: 10,
};

export const BURROWER = {
  smell: 6,
  ringEvery: 8,
  soundReach: 3,
  down: 5,
  shareRoots: 5,
  inMeadow: 3,
  eat: 1,
};

export const FOX = { range: 8, eat: 2, dig: 2, hedgeRegrow: 10, soundReach: 3, hide: 6 };

export const GEARLING = {
  hearWheel: 12,
  windAfter: 6,
  faceRun: 3,
  inMeadow: 3,
  arriveEvery: 15,
};

export const WHEEL = { power: 4, dropPower: 6 };

export const FROG = { arrive: 5, snap: 2, digest: 2, between: 5, shareEnds: 2 };

export const LANTERNFLY = { leaveEvery: 6, inAir: 4, lampRange: 8, circle: 4, nextLamp: 5, dustPerFly: 2 };

export const BEE = {
  perBox: 2,
  flowersNeeded: 3,
  flowerRange: 4,
  loadsPerComb: 3,
  growthGift: 2,
  soundReach: 3,
  stayIn: 4,
  flowerRefill: 8,
  shareBoxes: 3,
  atFlower: 0.5,
};

export const ROOTSNARE = { damp: 5, dry: 10, lengths: 3, grabReach: 1 };

export const BRAMBLE = { wearPerTip: 8, grassOver: 150 };

export const PEOPLE = {
  haulLoad: 4,
  sowTime: 1,
  /** A sower leaves freshly cut stubble this long before sowing it (round 2, for Bramble's furrow). */
  stubbleRest: 10,
  sowReach: 4,
  tendReach: 4,
  tendRipe: 3,
  tendEvery: 10,
  bake: 2,
  wheatPerLoaf: 2,
  meal: 120,
  hungrySpeed: 0.5,
};

export const PARTS = {
  gateOpen: 3,
  hatchShut: 3,
  clockPeriods: [6, 12, 24] as const,
};

/** The standard hand of section 4: one visit a minute, strokes a visit by tier. */
export const HAND = {
  visitEvery: 60,
  strokes: { V1: 4, V2: 2, V3: 0 } as Record<'V1' | 'V2' | 'V3', number>,
  /** Goods one carry stroke lifts out of a chest. */
  carry: 8,
  /** Seconds a tier run lasts. */
  run: 300,
};

/** How farms are found by counting, section 7. */
/**
 * `join` is 3, not the design's 2: the lamp pond's comb puts its frogs 3 apart (section 4.7), and check 23 wants
 * each V2 to register as one farm.
 */
export const FARMS = { period: 60, join: 3, livingPeriods: 3, pipShare: 0.6, handsFree: 0.8, seen: 6 };

/**
 * Section 4.13's targets: goods in the bag or a chest after 5 minutes, V1, V2, V3. Pips are read against them.
 * Check 5 holds the ratios, not these numbers.
 */
export const TARGETS: Record<string, readonly [number, number, number]> = {
  moss: [5, 12, 48],
  wheat: [40, 80, 290],
  thistle: [5, 15, 150],
  bait: [5, 20, 110],
  fox: [5, 50, 100],
  gearling: [5, 110, 270],
  pond: [5, 15, 50],
  bees: [5, 100, 300],
  trap: [5, 50, 100],
  rootsnare: [5, 12, 50],
  bramble: [2, 5, 9],
  kitchen: [20, 75, 145],
};
