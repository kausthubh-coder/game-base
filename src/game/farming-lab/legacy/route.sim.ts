import { neighbors } from './board.sim.ts';
/** A shortest reachable route across the actual edited tiles. An empty path means already there. */
export function routeTo(
  start: number,
  goal: (i: number) => boolean,
  pass: (from: number, to: number) => boolean,
) {
  const via = new Map<number, number>([[start, -1]]),
    queue = [start];
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n];
    if (goal(i)) {
      const path: number[] = [];
      for (let at = i; at !== start; at = via.get(at)!) path.push(at);
      return { goal: i, path: path.reverse() };
    }
    for (const j of neighbors[i]) {
      if (via.has(j) || !pass(i, j)) continue;
      via.set(j, i);
      queue.push(j);
    }
  }
  return null;
}
