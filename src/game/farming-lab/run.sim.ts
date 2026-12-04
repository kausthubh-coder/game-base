// One step of the Farming Lab's rules on any board: the meadows' page and the homestead's land (farms/land.sim.ts)
// both step a run here. Kept apart from lab.sim.ts, which builds the lesson meadows, so the game's land does not
// load the meadows.
import { stepMoss, type Tile } from './board.sim.ts';
import { stepCreatures } from './creatures.sim.ts';
import { stepCrops } from './crops.sim.ts';
import { periodOf, trimEvents } from './farms.sim.ts';
import { stepGoods } from './goods.sim.ts';
import { stepParts } from './parts.sim.ts';
import { stepStorage } from './storage.sim.ts';
import { newRun, newState, refresh, type Dial, type Run, type RunOptions } from './state.sim.ts';
import { stroke, type Stroke } from './strokes.sim.ts';

/** A run on bare tiles, for tests of single rules, or on a board of another size with `options.grid`. */
export function createRun(tiles: Tile[], dial: Dial = 'day', untouched?: Tile[], meadow = 'test', options?: RunOptions) {
  return newRun(newState(meadow, tiles, dial), untouched ?? structuredClone(tiles), options);
}

export function stepRun(r: Run) {
  const s = r.s;
  const night = r.isNight(s);
  s.tick++;
  r.heard = s.sounds;
  s.sounds = [];
  if (r.dirty || night !== r.isNight(s)) refresh(r);
  if (r.land.night) {
    const p = periodOf(s.tick);
    s.darkSteps[p] = (s.darkSteps[p] ?? 0) + 1;
  }
  stepParts(r);
  if (r.dirty) refresh(r);
  stepMoss(s.tiles, r.land);
  stepCrops(r);
  if (r.dirty) refresh(r);
  stepCreatures(r);
  if (r.dirty) refresh(r);
  stepGoods(r);
  stepStorage(r);
  if (s.tick % 20 === 0) trimEvents(s, r.profile);
}

export function play(r: Run, st: Stroke) {
  const why = stroke(r, st);
  if (r.dirty) refresh(r);
  return why;
}
