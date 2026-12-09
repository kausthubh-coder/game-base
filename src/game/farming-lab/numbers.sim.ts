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
  /**
   * A Mossling sheds calmly, on settling or after its rest, only when it has heard no sound this long: one
   * second more than the 12 s beat. Otherwise it keeps its tuft for the next sound (farming-campaign.md, 4.2).
   */
  quiet: 13,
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

/**
 * How farms are found by counting (farming-campaign.md, 1.8). A period is 60 s. `join` is 3, not the design's 2:
 * the lamp pond's comb puts its frogs 3 apart (section 4.7), and check 23 wants each V2 to register as one farm.
 * A farm is hands-free when this share of the goods of its last period with any reached a chest with no hand.
 */
export const FARMS = { period: 60, join: 3, handsFree: 0.8, seen: 6 };

/**
 * The reference builds' measured goods in 5 minutes with the standard hand, V1, V2, V3 (the scenario
 * `farming-lab`, 2026-12-03). The tier table prints them beside what each build makes now. Check 5 holds the
 * ratios, not these numbers.
 */
export const TARGETS: Record<string, readonly [number, number, number]> = {
  moss: [5, 13, 50],
  wheat: [40, 80, 207],
  thistle: [5, 15, 78],
  bait: [5, 19, 89],
  fox: [5, 53, 105],
  gearling: [2, 35, 159],
  pond: [5, 15, 46],
  bees: [5, 41, 234],
  trap: [5, 50, 98],
  rootsnare: [6, 11, 19],
  bramble: [2, 4, 8],
  kitchen: [20, 66, 103],
};

/**
 * Pip lines: goods in 5 minutes, read as a farm's pips read them (its best three periods in a row), from which it
 * earns 1, 2 and 3 pips. Each is 60 percent of what that reference build reads after 5 minutes with the standard
 * hand, rounded up, and always above what the build below it reads, so each build earns exactly its own pips.
 * A build made of several farms (bait's three rings, the bee boxes, the lamp trap) is read as their sum. The
 * Gearling pit's V1 and Bramble's V1 and V2 make a good less often than once a hold, so they never read as
 * living: their lines are 60 percent of their 5-minute counts (farming-campaign.md, 1.8; reported 2026-12-03).
 */
export const PIP_LINES: Record<string, readonly [number, number, number]> = {
  // Reads: V1, V2, V3.
  moss: [3, 8, 30], // 5, 13, 50
  wheat: [36, 61, 131], // 60, 80, 218: a hand harvest each minute reads 60, the flush 80
  thistle: [3, 9, 45], // 5, 15, 75
  bait: [3, 12, 57], // 5, 20, 95
  fox: [3, 26, 62], // 5, 43, 103
  gearling: [2, 21, 102], // (2), 35, 170
  pond: [3, 9, 30], // 5, 15, 50
  bees: [3, 15, 143], // 5, 25, 238
  trap: [3, 30, 60], // 5, 50, 100
  rootsnare: [5, 9, 16], // 8, 15, 25
  bramble: [2, 3, 5], // (2), (4), 8
  kitchen: [12, 44, 74], // 20, 73, 103
};

/**
 * The numbers the lab and the campaign read differently (farming-campaign.md, 1.4 and 1.8). Creature numbers are
 * the same in both. Times are seconds.
 */
export interface Profile {
  name: 'lab' | 'campaign';
  /** Crop growth times are multiplied by this. A bee's gift to a crop is not. */
  cropScale: number;
  /** A root crop's growth: steps of this many seconds of damp sun. 0 steps: it is planted grown. */
  rootStep: number;
  rootSteps: number;
  /** Seconds a living farm may make nothing before it stops living. */
  hold: number;
  /** Seconds back that a farm's best three periods in a row are looked for, and its rates for a skip read. */
  pipsWindow: number;
  /** Goods in 5 minutes from which a farm earns 1, 2 and 3 pips, by target row. A row in `byDay` counts goods
   * made in the last game day instead. A good with no row is not a farm's good. */
  pips: Record<string, readonly [number, number, number]>;
  byDay: readonly string[];
  /** Seconds in a game day: the campaign's clock (src/game/time, DAY_LENGTH). */
  dayLength: number;
  /** Night as fractions of the game day: from dusk to dawn. */
  dusk: number;
  dawn: number;
}

export const LAB_PROFILE: Profile = {
  name: 'lab',
  cropScale: 1,
  rootStep: 0,
  rootSteps: 0,
  hold: 180,
  pipsWindow: 180,
  pips: PIP_LINES,
  byDay: [],
  dayLength: DIAL.cycleDay + DIAL.cycleNight,
  dusk: DIAL.cycleDay / (DIAL.cycleDay + DIAL.cycleNight),
  dawn: 0,
};

const DAY = 1200;
export const CAMPAIGN_PROFILE: Profile = {
  name: 'campaign',
  // Taste call 2's default: 200 s of damp, sunlit time a wheat step, so wheat sown at dawn is ripe by dusk.
  cropScale: 50,
  // Carrot and sunroot: 4 steps of 300 s, two days of light.
  rootStep: 300,
  rootSteps: 4,
  hold: 3 * DAY,
  pipsWindow: DAY,
  // Creature farms run in seconds, as in the lab; the kitchen is not a farm here, as bread feeds people.
  pips: {
    ...Object.fromEntries(Object.entries(PIP_LINES).filter(([k]) => k !== 'kitchen' && k !== 'wheat')),
    // By the day: three sown tiles, the Order's pumped field, a terrace people or arms sow.
    wheat: [5, 36, 120],
  },
  byDay: ['wheat'],
  dayLength: DAY,
  dusk: 0.73,
  dawn: 0.23,
};

/** Night by the campaign's clock, from dusk to dawn. */
export const darkAt = (timeOfDay: number, p: Profile = CAMPAIGN_PROFILE) => timeOfDay >= p.dusk || timeOfDay < p.dawn;
