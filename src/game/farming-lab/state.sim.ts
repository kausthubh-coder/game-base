// Everything a lab run holds, in one plain object that `save` copies and `load` puts back. The board's worked-out
// states live beside it in a `Land` and are rebuilt from the tiles after a load.
import { LAB_GRID, blankTile, derive, emptyLand, type Grid, type Land, type Tile } from './board.sim.ts';
import { labChests, type ChestPort } from './chests.sim.ts';
import { DIAL, LAB_PROFILE, steps, type Profile } from './numbers.sim.ts';
import type { ChuteState } from '../storage/chute.sim.ts';
import type { Inventory } from '../storage/inventory.sim.ts';

export const ITEMS = {
  moss_fiber: 'Moss fiber',
  wheat: 'Wheat',
  copper: 'Copper',
  quill: 'Quill',
  gear_spring: 'Gear spring',
  carrot_seeds: 'Carrot seeds',
  sunroot_seeds: 'Sunroot seeds',
  old_brass: 'Old brass',
  honey: 'Honey',
  wax: 'Wax',
  frog_slick: 'Frog slick',
  glow_dust: 'Glow dust',
  vine_rope: 'Vine rope',
  tusk_tip: 'Tusk tip',
  bread: 'Bread',
} as const;
export type Item = keyof typeof ITEMS;
export type Counts = Record<Item, number>;
export const emptyCounts = () =>
  Object.fromEntries(Object.keys(ITEMS).map((k) => [k, 0])) as Counts;

/** A loose good on the board. A comb carries its wax as `also`. */
export interface Good {
  id: number;
  at: number;
  item: Item;
  count: number;
  also?: Item;
  /** The `made` event it came from. */
  made: number;
  /** Steps at rest on land, or steps since its last move on water. */
  t: number;
  rolling: boolean;
  /** The actor holding it, or 0. */
  held: number;
}

export type Species =
  | 'mossling'
  | 'thistlehog'
  | 'burrower'
  | 'fox'
  | 'gearling'
  | 'frog'
  | 'lanternfly'
  | 'bee'
  | 'rootsnare'
  | 'bramble'
  | 'wren'
  | 'dax'
  | 'hobb';
/** Whatever makes a good: a creature, a person, or a crop. */
export type Producer = Species | 'wheat';
/** The seven states every creature shows (section 3.3). Startled covers bolting, hiding and running off. */
export type Mood = 'seek' | 'go' | 'settle' | 'give' | 'rest' | 'startled' | 'blocked';

export interface Actor {
  id: number;
  kind: Species;
  /** Position in tiles. `at` is the tile it stands on, -1 while it is away from the board. */
  x: number;
  z: number;
  at: number;
  mood: Mood;
  /** Steps in the current mood, and a countdown for the mood's own timer. */
  t: number;
  wait: number;
  /** The tile it is going to or working at, and the tiles still to walk. */
  target: number;
  path: number[];
  /** Steps since it last gave, or a large number when it never has. */
  since: number;
  /** The tile it belongs to: a den, a box, a post, a stone, the reeds. */
  home: number;
  /** Small per-kind numbers: quills held, wound, tiles rolled, direction, vine count, cargo, loads. */
  n: number;
  m: number;
  k: number;
  dir: number;
  /** Tiles it has used this pass: posts scratched, lamps visited, vine tiles. */
  marks: number[];
  /** What a person does, the post it works from and the second post of a route. */
  job?: 'haul' | 'sow' | 'tend' | 'cook' | 'walk';
  post?: number;
  post2?: number;
  /** Steps of the day's meal left. */
  fed?: number;
}

export type Dial = 'day' | 'night' | 'cycle';
export type GotBy = 'hand' | 'chest' | 'table' | 'mouth';
export type LabEvent =
  | { kind: 'made'; id: number; tick: number; item: Item; count: number; at: number; by: Producer; earned: boolean }
  | { kind: 'got'; tick: number; made: number; item: Item; count: number; by: GotBy; at: number }
  | { kind: 'seen'; tick: number; at: number; by: Producer };

/** What one tile made in one period: earned goods by kind, those made in the dark, and those that then reached a
 * chest or table with no hand. */
export interface PeriodTally {
  p: number;
  made: Partial<Record<Item, number>>;
  dark: Partial<Record<Item, number>>;
  free: number;
}
/** The registry's count for one tile where earned goods are made (farming-campaign.md, 1.8). */
export interface Tally {
  /** The tick of the last earned good made here. */
  last: number;
  /** The period its unbroken run of goods began in: a gap of one hold breaks a run. */
  begun: number;
  /** The last good made here and who made it, and the chest or table that last took one, or -1. */
  item: Item;
  by: Producer;
  chest: number;
  /** Its periods inside the pips window, oldest first. */
  periods: PeriodTally[];
}

export interface Sound {
  at: number;
  radius: number;
  by: string;
}

export interface LabState {
  version: 3;
  meadow: string;
  tick: number;
  dial: Dial;
  tiles: Tile[];
  goods: Good[];
  actors: Actor[];
  /** Chests and tables by tile: storage inventories (src/game/storage). */
  stores: Record<number, Inventory<Item>>;
  /** Each chute line's filter and the goods inside it, by the line's first tile. */
  chutes: Record<number, ChuteState<Item>>;
  bag: Counts;
  /** Totals since the start: goods made, and goods that reached a hand, a chest or a table. */
  made: Counts;
  got: Counts;
  events: LabEvent[];
  strokes: number;
  nextId: number;
  /** Countdowns kept by name: arrivals, fly departures. */
  clocks: Record<string, number>;
  /** Where wild creatures come from, by kind: the wood's edge, the reeds, the hill. */
  spawns: Partial<Record<Species, number>>;
  /** Where the player watches from, for `seen`; -1 for nobody. */
  watch: number;
  /** The farm registry: earned goods counted by tile and period. */
  tally: Record<number, Tally>;
  /** Steps of each period that were night, for the rates a skip pays. */
  darkSteps: Record<number, number>;
  /** Sounds made this step, heard next step. */
  sounds: Sound[];
}

export function newState(meadow: string, tiles: Tile[], dial: Dial): LabState {
  return {
    version: 3,
    meadow,
    tick: 0,
    dial,
    tiles,
    goods: [],
    actors: [],
    stores: {},
    chutes: {},
    bag: emptyCounts(),
    made: emptyCounts(),
    got: emptyCounts(),
    events: [],
    strokes: 0,
    nextId: 1,
    clocks: {},
    spawns: {},
    watch: -1,
    tally: {},
    darkSteps: {},
    sounds: [],
  };
}
export const blankTiles = (grid: Grid = LAB_GRID) => Array.from({ length: grid.size }, blankTile);

const cycleDay = steps(DIAL.cycleDay),
  cycleLength = steps(DIAL.cycleDay + DIAL.cycleNight);
export function isNight(s: LabState) {
  if (s.dial === 'cycle') return s.tick % cycleLength >= cycleDay;
  return s.dial === 'night';
}

/** The run: its state, the board worked out from it, and the untouched land of its meadow. */
export interface Run {
  s: LabState;
  /** The board's size and tile arithmetic. Every rule reads tiles through it. */
  g: Grid;
  land: Land;
  /** The meadow as it was before any stroke, worked out for day and for night. */
  pristine: { tiles: Tile[]; day: Land; night: Land };
  /** Set by any edit, gate or hatch move; the board is worked out again before the next rule reads it. A caller
   * that writes tiles itself sets it too. */
  dirty: boolean;
  /** The sounds made last step, which creatures hear this step. */
  heard: Sound[];
  /** Whether it is night now: the lab's dial, or the campaign's clock. */
  isNight: (s: LabState) => boolean;
  /** The numbers the lab and the campaign read differently. */
  profile: Profile;
  /** Crop growth times are multiplied by this: the profile's, 1 in the lab. */
  cropScale: number;
  /** How the rules reach chests and tables. */
  chests: ChestPort;
  /** Scratch: the good on each tile during a goods step. */
  occupied: Int32Array;
}

/** How a run differs from the lab's: its board size, its night, its crop clock and its chests. */
export interface RunOptions {
  grid?: Grid;
  profile?: Profile;
  isNight?: (s: LabState) => boolean;
  cropScale?: number;
  chests?: ChestPort;
}

export function newRun(s: LabState, untouched: Tile[], options: RunOptions = {}): Run {
  const g = options.grid ?? LAB_GRID;
  if (s.tiles.length !== g.size || untouched.length !== g.size) throw new Error('The tiles do not fit the board.');
  const night = options.isNight ?? isNight;
  const day = emptyLand(g),
    dark = emptyLand(g),
    land = emptyLand(g);
  derive(untouched, false, day);
  derive(untouched, true, dark);
  derive(s.tiles, night(s), land);
  return {
    s,
    g,
    land,
    pristine: { tiles: untouched, day, night: dark },
    dirty: false,
    heard: [],
    isNight: night,
    profile: options.profile ?? LAB_PROFILE,
    cropScale: options.cropScale ?? (options.profile ?? LAB_PROFILE).cropScale,
    chests: options.chests ?? labChests,
    occupied: new Int32Array(g.size),
  };
}
export function refresh(r: Run) {
  derive(r.s.tiles, r.isNight(r.s), r.land);
  r.dirty = false;
}
