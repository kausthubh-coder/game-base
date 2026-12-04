// The Farming Lab's rules in one run: a meadow's tiles, the board worked out from them, and every rule stepped
// at the kernel's 20 steps a second. The page and the tier runner both drive a lab through `createLab`.
import { spawnActor } from './actors.sim.ts';
import { cell } from './board.sim.ts';
import { newChute } from '../storage/chute.sim.ts';
import { Ground, PLACES, type Meadow, type PlaceId, type Tier } from './meadows.sim.ts';
import { play, stepRun } from './run.sim.ts';
import { blankTiles, newRun, newState, refresh, type Dial, type LabState, type Run, type Species } from './state.sim.ts';
import { skip } from './skip.sim.ts';
import type { Stroke } from './strokes.sim.ts';

export { createRun, play, stepRun } from './run.sim.ts';

/** A lesson meadow, unbuilt or with one of its reference builds. V1 is played as its strokes. */
export function createLab(
  id: PlaceId,
  build: Tier | 'none' = 'none',
  edit?: (g: Ground) => void,
  /** Changes the meadow itself, before the untouched land is kept. */
  meadowEdit?: (g: Ground) => void,
) {
  const m: (typeof PLACES)[PlaceId] = PLACES[id];
  const g = new Ground();
  m.ground(g);
  meadowEdit?.(g);
  const untouched = structuredClone(g.tiles);
  if (build === 'V2') m.v2(g);
  if (build === 'V3') m.v3(g);
  edit?.(g);
  const r = newRun(newState(id, g.tiles, m.dial), untouched);
  const cast = [...(m.actors ?? []), ...(build === 'none' ? [] : (m.cast?.[build] ?? []))];
  for (const [kind, x, z, fields] of cast) spawnActor(r, kind, cell(x, z), fields);
  for (const [kind, [x, z]] of Object.entries(m.spawns ?? {}) as [Species, [number, number]][])
    r.s.spawns[kind] = cell(x, z);
  Object.assign(r.s.clocks, m.clocks);
  for (const [x, z, filter] of (m as { chutes?: Meadow['chutes'] }).chutes ?? []) r.s.chutes[cell(x, z)] = newChute(filter);
  Object.assign(r.s.bag, (m as { bag?: object }).bag);
  if (build === 'V1') for (const st of m.v1) play(r, st);
  return wrap(r);
}

export type Lab = ReturnType<typeof wrap>;
function wrap(r: Run) {
  return {
    run: r,
    get s(): LabState {
      return r.s;
    },
    tile: (x: number, z: number) => r.s.tiles[cell(x, z)],
    step(n = 1) {
      for (let i = 0; i < n; i++) stepRun(r);
    },
    stroke: (st: Stroke) => play(r, st),
    /** Skipped time: pays hands-free farms and grows crops, with no steps played. */
    skip: (lightSeconds: number, darkSeconds = 0) => skip(r, lightSeconds, darkSeconds),
    setDial(dial: Dial) {
      r.s.dial = dial;
      refresh(r);
    },
    save: () => structuredClone(r.s),
    load(data: LabState) {
      if (data.version !== 3 || data.tiles.length !== r.s.tiles.length) throw new Error('Unknown Farming Lab save.');
      r.s = structuredClone(data);
      // Saves from before the farm registry.
      r.s.tally ??= {};
      r.s.darkSteps ??= {};
      r.heard = [];
      refresh(r);
    },
  };
}

export { blankTiles, type LabState };
