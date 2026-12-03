// The land (docs/round-nov29/farming-campaign.md 1): one board of lab tiles over the homestead, one tile a block
// column, with the Farming Lab's rules run on it unchanged. The world is the truth for shape; the board is the
// truth for ditch water, moss, loose goods, creatures and crops on the land. This file knows no game: the farms
// system (index.sim.ts) feeds it columns and reads its events.
//
// The board is any size (slice S1): its grid is made from the land's bounds, and `grid.lab` is the lab's grid of
// the same size, which every rule reads.
import { makeSound, spawnActor } from '../farming-lab/actors.sim.ts';
import { LIGHT_LAMP, LIGHT_SUN, blankTile, emptyLand, derive, hasMoss, makeGrid, type Grid as LabGrid, type Land, type Tile } from '../farming-lab/board.sim.ts';
import type { ChestPort } from '../farming-lab/chests.sim.ts';
import { cutWheat } from '../farming-lab/crops.sim.ts';
import { findFarms, type Farm } from '../farming-lab/farms.sim.ts';
import { give } from '../farming-lab/goods.sim.ts';
import { stepRun } from '../farming-lab/lab.sim.ts';
import { CAMPAIGN_PROFILE, MOSS, steps, type Profile } from '../farming-lab/numbers.sim.ts';
import { skip, type Paid } from '../farming-lab/skip.sim.ts';
import { newRun, newState, refresh, type Actor, type Good, type LabEvent, type LabState, type Run, type Species } from '../farming-lab/state.sim.ts';
import { stroke } from '../farming-lab/strokes.sim.ts';
import type { LandBounds } from '../content/farmland.ts';
import type { Sampled } from './sampler.sim.ts';

/** The board's size and the world column of its first tile. */
export interface Grid {
  x0: number;
  z0: number;
  width: number;
  depth: number;
  size: number;
  /** The lab's grid of this size: neighbours, `within`, `cell`, `point`. */
  lab: LabGrid;
}

/** The grid a land of these bounds runs on. */
export function gridOf(b: LandBounds): Grid {
  const width = b.x1 - b.x0 + 1,
    depth = b.z1 - b.z0 + 1;
  return { x0: b.x0, z0: b.z0, width, depth, size: width * depth, lab: makeGrid(width, depth) };
}

export const SAMPLED_KEYS = ['h', 'surface', 'cover', 'part', 'face'] as const;

/** Writes a column's sampled fields into its tile. True when anything changed. */
export function applySample(t: Tile, s: Sampled): boolean {
  let changed = false;
  for (const k of SAMPLED_KEYS)
    if (t[k] !== s[k]) {
      (t as unknown as Record<string, unknown>)[k] = s[k];
      changed = true;
    }
  return changed;
}

export type MadeEvent = Extract<LabEvent, { kind: 'made' }>;
export type GotEvent = Extract<LabEvent, { kind: 'got' }>;
export type SeenEvent = Extract<LabEvent, { kind: 'seen' }>;

export interface Board {
  grid: Grid;
  run: Run;
  /** The tile index of a world column, or -1 off the land. */
  index(x: number, z: number): number;
  /** The world column of a tile. */
  colX(i: number): number;
  colZ(i: number): number;
  /** Writes a sampled column. The board is worked out again before the next rule reads it. */
  sample(i: number, s: Sampled): boolean;
  /** Steps the rules once (1/20 s) at this light, with the player's tile for `seen`, and returns the events it made. */
  step(night: boolean, watch: number): LabEvent[];
  /** Events made outside a step: a pickup, an arm's cut. Same as `step`'s list. */
  drain(): LabEvent[];
  /** Runs a hand action and returns why nothing happened, or ''. */
  act(tool: 'pull' | 'set' | 'shove', i: number, extra?: { period?: number; face?: number }): string;
  spawn(kind: Species, at: number, fields?: Partial<Actor>): Actor;
  /** Farms found by counting, by the campaign's numbers: a hold of 3 game days, pips over one game day. */
  farms(): Farm[];
  /** Skipped time (1.6): each hands-free farm is paid its counted rate straight into its chest; no step runs. */
  skip(lightSeconds: number, darkSeconds: number): Paid[];
  /** Columns kept damp by a working sprinkler, by its id. Soil only. */
  damp: Map<string, number[]>;
}

export interface BoardOptions {
  /** The numbers the rules read differently in the campaign (1.4, 1.8): the campaign's unless a test says so. */
  profile?: Profile;
  /** Crop times are multiplied by this: the profile's, 50 in the campaign (1.4). */
  cropScale?: number;
  /** How the rules reach a chest: the storage module in the game, the lab's own stores when left out. */
  chests?: ChestPort;
}

export function createBoard(bounds: LandBounds, tiles: Tile[], untouched: Tile[], night: boolean, options: BoardOptions = {}): Board {
  const grid = gridOf(bounds);
  // Night is whatever the game's clock said at the last step, kept as the lab's dial.
  const run = newRun(newState('land', tiles, night ? 'night' : 'day'), untouched, {
    grid: grid.lab,
    isNight: (s) => s.dial === 'night',
    profile: options.profile ?? CAMPAIGN_PROFILE,
    cropScale: options.cropScale,
    chests: options.chests,
  });
  const damp = new Map<string, number[]>();
  // The last event already handed out, so each list is only what is new.
  let last: LabEvent | undefined;
  const drain = (): LabEvent[] => {
    const ev = run.s.events;
    let from = 0;
    if (last) {
      const k = ev.lastIndexOf(last);
      from = k + 1;
    }
    if (from >= ev.length) return [];
    last = ev[ev.length - 1];
    return ev.slice(from);
  };
  /** A sprinkler's damp on soil, laid over what `derive` worked out. */
  const wet = () => {
    if (!damp.size) return;
    for (const list of damp.values()) for (const i of list) if (run.s.tiles[i].surface === 'soil') run.land.damp[i] = 1;
  };
  return {
    grid,
    run,
    damp,
    index(x, z) {
      const tx = Math.floor(x) - grid.x0,
        tz = Math.floor(z) - grid.z0;
      return tx < 0 || tz < 0 || tx >= grid.width || tz >= grid.depth ? -1 : tz * grid.width + tx;
    },
    colX: (i) => grid.x0 + (i % grid.width),
    colZ: (i) => grid.z0 + Math.floor(i / grid.width),
    sample(i, s) {
      const changed = applySample(run.s.tiles[i], s);
      if (changed) run.dirty = true;
      return changed;
    },
    step(night, watch) {
      const dial = night ? 'night' : 'day';
      if (run.s.dial !== dial) {
        run.s.dial = dial;
        run.dirty = true;
      }
      run.s.watch = watch;
      if (run.dirty) {
        refresh(run);
        wet();
      }
      stepRun(run);
      if (run.dirty) refresh(run);
      wet();
      return drain();
    },
    drain,
    act(tool, i, extra) {
      const why = stroke(run, { tool, tiles: [i], period: extra?.period, face: extra?.face });
      if (run.dirty) {
        refresh(run);
        wet();
      }
      return why;
    },
    spawn: (kind, at, fields) => spawnActor(run, kind, at, fields),
    farms: () => findFarms(run.s, run.profile, run.g),
    skip(light, dark) {
      // Worked out, with the sprinklers' damp laid, before the skip reads the farms: its own refresh would drop it.
      if (run.dirty) {
        refresh(run);
        wet();
      }
      const paid = skip(run, light, dark);
      if (run.dirty) refresh(run);
      wet();
      return paid;
    },
  };
}

/** A blank board of the grid's size. */
export const blankBoard = (g: Grid): Tile[] => Array.from({ length: g.size }, blankTile);

// ---------------------------------------------------------------------------------------- what the lens shows

const mossFull = steps(MOSS.grow);
export function lensOf(b: Board, i: number) {
  const { s, land } = b.run;
  const t = s.tiles[i];
  const flow = land.flow[i];
  return {
    x: b.colX(i),
    z: b.colZ(i),
    h: t.h,
    surface: t.surface,
    water: land.water[i] ? 'wet' : land.damp[i] ? 'damp' : 'dry',
    light: land.light[i] === LIGHT_SUN ? 'sun' : land.light[i] === LIGHT_LAMP ? 'lamp' : 'none',
    flow: flow >= 0 ? { x: b.colX(flow), z: b.colZ(flow) } : null,
    moss: t.surface === 'stone' ? (hasMoss(t) ? 1 : Math.min(1, t.moss / mossFull)) : 0,
    soil: t.surface === 'soil' ? t.soil : 'none',
    part: t.part,
    plant: t.plant,
    stage: t.stage,
  } as const;
}

/** A good's state for the view: resting, rolling, floating on running water, queued behind another, or held. */
export function goodState(b: Board, g: Good): 'resting' | 'rolling' | 'floating' | 'queued' | 'held' {
  if (g.held) return 'held';
  const { land, s } = b.run;
  if (land.water[g.at]) {
    const next = land.flow[g.at];
    if (next < 0) return 'resting';
    return s.goods.some((o) => o !== g && o.at === next) ? 'queued' : 'floating';
  }
  return g.rolling ? 'rolling' : 'resting';
}

/** An arm cuts ripe wheat on a tile: it leaves stubble and the wheat lies there as a good. */
export function armCut(b: Board, i: number): number {
  const t = b.run.s.tiles[i];
  if (t.plant !== 'wheat' || t.stage < 3) return 0;
  const { count, earned } = cutWheat(b.run, i);
  return give(b.run, i, 'wheat', count, 'wheat', earned) ? count : 0;
}

export function boardSound(b: Board, i: number, radius: number) {
  makeSound(b.run, i, radius, 'clapper');
}

// ---------------------------------------------------------------------------------------- the untouched land

/** Works out the untouched land's day and night again after its tiles change. */
export function setUntouched(b: Board, untouched: Tile[]) {
  const p = b.run.pristine;
  p.tiles = untouched;
  p.day = emptyLand(b.run.g);
  p.night = emptyLand(b.run.g);
  derive(untouched, false, p.day);
  derive(untouched, true, p.night);
}
export const pristineLand = (b: Board): Land => (b.run.land.night ? b.run.pristine.night : b.run.pristine.day);

// ---------------------------------------------------------------------------------------- saving

/** The owned fields of a tile: the ones the board keeps and the world does not. */
const OWNED = ['soil', 'plant', 'stage', 'grow', 'sown', 'timer', 'set', 'moss', 'dry', 'churnAge', 'brass'] as const;
const blank = blankTile();

/** The board's sampled fields as one run-length string a row: `h,surface,cover,part,face*count;...`. */
export function packSampled(b: Board): string[] {
  const { width, depth } = b.grid;
  const rows: string[] = [];
  for (let z = 0; z < depth; z++) {
    const runs: string[] = [];
    let prev = '',
      n = 0;
    for (let x = 0; x < width; x++) {
      const t = b.run.s.tiles[z * width + x];
      const key = `${t.h},${t.surface},${t.cover},${t.part},${t.face}`;
      if (key === prev) n++;
      else {
        if (n) runs.push(n > 1 ? `${prev}*${n}` : prev);
        prev = key;
        n = 1;
      }
    }
    if (n) runs.push(n > 1 ? `${prev}*${n}` : prev);
    rows.push(runs.join(';'));
  }
  return rows;
}
export function unpackSampled(rows: readonly string[], g: Grid, into: Tile[]) {
  for (let z = 0; z < Math.min(rows.length, g.depth); z++) {
    let x = 0;
    for (const part of rows[z].split(';')) {
      if (!part) continue;
      const [key, count] = part.split('*');
      const [h, surface, cover, p, face] = key.split(',');
      for (let k = 0; k < (count ? Number(count) : 1) && x < g.width; k++, x++)
        Object.assign(into[z * g.width + x], { h: Number(h), surface, cover, part: p, face: Number(face) });
    }
  }
}

/** Owned fields that differ from blank, by world column: [x, z, field, value, ...]. */
export function packOwned(b: Board): (string | number | boolean)[][] {
  const out: (string | number | boolean)[][] = [];
  b.run.s.tiles.forEach((t, i) => {
    let row: (string | number | boolean)[] | null = null;
    for (const k of OWNED) {
      if (t[k] === blank[k]) continue;
      row ??= [b.colX(i), b.colZ(i)];
      row.push(k, t[k]);
    }
    if (row) out.push(row);
  });
  return out;
}
export function unpackOwned(rows: readonly (string | number | boolean)[][], b: Board) {
  for (const row of rows) {
    const i = b.index(Number(row[0]), Number(row[1]));
    if (i < 0) continue;
    const t = b.run.s.tiles[i] as unknown as Record<string, unknown>;
    for (let k = 2; k + 1 < row.length; k += 2) if ((OWNED as readonly string[]).includes(String(row[k]))) t[String(row[k])] = row[k + 1];
  }
}

/** Everything else the run holds, with tile indices turned into world columns so a grown land can read it back. */
export interface LandSave {
  version: 1;
  bounds: LandBounds;
  sampled: string[];
  owned: (string | number | boolean)[][];
  /** The lab state less its tiles. Tile indices inside it are this save's bounds' indices. */
  state: Omit<LabState, 'tiles'>;
}
export function saveBoard(b: Board, bounds: LandBounds): LandSave {
  const { tiles: _tiles, ...rest } = b.run.s;
  return { version: 1, bounds, sampled: packSampled(b), owned: packOwned(b), state: structuredClone(rest) };
}
/**
 * Puts a save back. A save of the same bounds comes back whole. A save of other bounds (the land grew) keeps only
 * its owned fields, by world column; the caller samples the new land from the world.
 */
export function loadBoard(b: Board, save: LandSave, bounds: LandBounds): boolean {
  const same =
    save.bounds.x0 === bounds.x0 && save.bounds.z0 === bounds.z0 && save.bounds.x1 === bounds.x1 && save.bounds.z1 === bounds.z1;
  const tiles = b.run.s.tiles.map(() => blankTile());
  if (same) {
    unpackSampled(save.sampled, b.grid, tiles);
    b.run.s = { ...structuredClone(save.state), tiles } as LabState;
  } else b.run.s.tiles = tiles;
  unpackOwned(save.owned, b);
  b.run.heard = [];
  b.run.dirty = true;
  return same;
}
