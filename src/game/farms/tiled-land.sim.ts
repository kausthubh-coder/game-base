// The homestead's board with the lab's meadows laid on it at their third build (farming-lab/tiled.sim.ts): every
// farm's rule at work on the land at once, for the crops test and tools/farm-step-bench.ts. The game never loads it.
import { spawnActor } from '../farming-lab/actors.sim.ts';
import { tiledMeadows } from '../farming-lab/tiled.sim.ts';
import { setUntouched, type Board } from './land.sim.ts';

/** Lays the 32 meadows over the board's tiles, with their casts. The board must be 128 by 48. */
export function layTiledMeadows(b: Board) {
  const m = tiledMeadows();
  if (b.run.g.width !== m.grid.width || b.run.g.depth !== m.grid.depth) throw new Error('the land is not 128 by 48');
  for (let i = 0; i < m.grid.size; i++) Object.assign(b.run.s.tiles[i], m.tiles[i]);
  setUntouched(b, m.untouched);
  for (const [kind, at, fields] of m.cast) spawnActor(b.run, kind, at, fields);
  b.run.dirty = true;
}
