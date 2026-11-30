// The Farming Lab's rules in one run: a meadow's tiles, the board worked out from them, and every rule stepped
// at the kernel's 20 steps a second. The page and the tier runner both drive a lab through this.
import { stepMoss } from './board.sim.ts';
import { stepCrops } from './crops.sim.ts';
import { stepGoods } from './goods.sim.ts';
import { blankTiles, isNight, newRun, newState, refresh, type Dial, type LabState, type Run } from './state.sim.ts';
import { stroke, type Stroke } from './strokes.sim.ts';
import type { Tile } from './board.sim.ts';

export function createRun(tiles: Tile[], dial: Dial = 'day', untouched?: Tile[], meadow = 'test') {
  return newRun(newState(meadow, tiles, dial), untouched ?? structuredClone(tiles));
}

export function stepRun(r: Run) {
  const s = r.s;
  const night = isNight(s);
  s.tick++;
  if (r.dirty || night !== isNight(s)) refresh(r);
  stepMoss(s.tiles, r.land);
  stepCrops(r);
  if (r.dirty) refresh(r);
  stepGoods(r);
}

export function play(r: Run, st: Stroke) {
  const why = stroke(r, st);
  if (r.dirty) refresh(r);
  return why;
}

export { blankTiles, type LabState };
