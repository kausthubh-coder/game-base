import type { Grid } from './board.sim.ts';

/** Scratch for the search, kept for each board size: the step each tile was reached from, and the search that
 * last reached it. */
const scratch = new WeakMap<Grid, { via: Int32Array; seen: Uint32Array; queue: Int32Array; search: number }>();

/** A shortest reachable route across the actual edited tiles. An empty path means already there. */
export function routeTo(
  grid: Grid,
  start: number,
  goal: (i: number) => boolean,
  pass: (from: number, to: number) => boolean,
) {
  let s = scratch.get(grid);
  if (!s) {
    s = { via: new Int32Array(grid.size), seen: new Uint32Array(grid.size), queue: new Int32Array(grid.size), search: 0 };
    scratch.set(grid, s);
  }
  const { via, seen, queue } = s;
  const search = ++s.search;
  seen[start] = search;
  via[start] = -1;
  queue[0] = start;
  let tail = 1;
  for (let n = 0; n < tail; n++) {
    const i = queue[n];
    if (goal(i)) {
      const path: number[] = [];
      for (let at = i; at !== start; at = via[at]) path.push(at);
      return { goal: i, path: path.reverse() };
    }
    for (const j of grid.neighbors[i]) {
      if (seen[j] === search || !pass(i, j)) continue;
      seen[j] = search;
      via[j] = i;
      queue[tail++] = j;
    }
  }
  return null;
}

/** True when some tile of the square `n` round `at` meets the goal: a route search that could find nothing is
 * skipped. The answer is the same as searching, only cheaper on a large board. */
export function anyNear(grid: Grid, at: number, n: number, goal: (i: number) => boolean) {
  let found = false;
  grid.square(at, n, (i) => {
    if (!found && goal(i)) found = true;
  });
  return found;
}
