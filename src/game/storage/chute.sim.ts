// A chute carries goods from one inventory to another through a filter, 2 a second (docs/round-nov29/storage.md).
// The caller says which inventories a chute joins and how long it is; this file keeps the goods inside it and
// steps them one kernel step at a time.
import { add, remove, room, type Inventory } from './inventory.sim.ts';
import { CHUTE, steps } from './numbers.sim.ts';

export type Filter<G extends string = string> =
  | { mode: 'all' }
  | { mode: 'only'; goods: G[] }
  /** The goods no other chute leaving the same inventory can take right now: the sorter's catch-all and overflow. */
  | { mode: 'else' };

export type ChuteStatus = 'idle' | 'moving' | 'full' | 'broken';
/** What a chute saves: its filter, the goods inside it with steps left to the end, and steps to its next take. */
export interface ChuteState<G extends string = string> {
  filter: Filter<G>;
  carrying: { good: G; left: number }[];
  wait: number;
  status: ChuteStatus;
}
/** One chute this step: its state, the inventory it takes from, the one it fills (null when the line is broken),
 * and its length in tiles. */
export interface ChuteLink<G extends string = string> {
  chute: ChuteState<G>;
  from: Inventory<G>;
  to: Inventory<G> | null;
  length: number;
}

export const newChute = <G extends string = string>(filter: Filter<G> = { mode: 'all' }): ChuteState<G> => ({
  filter,
  carrying: [],
  wait: 0,
  status: 'idle',
});
export function setFilter<G extends string>(chute: ChuteState<G>, filter: Filter<G>) {
  chute.filter = filter.mode === 'only' ? { mode: 'only', goods: [...new Set(filter.goods)] } : { mode: filter.mode };
}
/** Whether a filter lets a good through on its own terms. "Everything else" is decided against its neighbours. */
export function allows<G extends string>(filter: Filter<G>, good: G) {
  return filter.mode === 'only' ? filter.goods.includes(good) : true;
}

const beat = steps(1 / CHUTE.rate);
/** Steps a good takes to cross a chute of `length` tiles. */
export const travel = (length: number) => steps(length / CHUTE.speed);
const fits = (l: ChuteLink<string>) =>
  l.to !== null && l.chute.carrying.length < l.length && room(l.to) > l.chute.carrying.length;

/** Whether `link` would take `good` now, as far as its filter goes. */
function wants<G extends string>(link: ChuteLink<G>, good: G, links: readonly ChuteLink<G>[]) {
  const f = link.chute.filter;
  if (f.mode !== 'else') return allows(f, good);
  for (const o of links)
    if (o !== link && o.from === link.from && o.chute.filter.mode !== 'else' && allows(o.chute.filter, good) && fits(o))
      return false;
  return true;
}

/** One kernel step of every chute: goods inside move on and drop into the end chest, then each chute takes one
 * good on its beat. Links are stepped in the order given, so a run is the same every time. */
export function stepChutes<G extends string>(links: readonly ChuteLink<G>[]) {
  for (const l of links) {
    const c = l.chute;
    let blocked = false;
    for (const g of c.carrying) if (g.left > 0) g.left--;
    while (c.carrying.length && c.carrying[0].left === 0) {
      // A broken line hands its goods back to the chest they came from.
      const into = l.to ?? l.from;
      if (!add(into, c.carrying[0].good, 1)) {
        blocked = true;
        break;
      }
      c.carrying.shift();
    }
    c.status = !l.to ? 'broken' : blocked ? 'full' : c.carrying.length ? 'moving' : 'idle';
  }
  for (const l of links) {
    const c = l.chute;
    if (c.wait > 0) {
      c.wait--;
      continue;
    }
    if (!l.to) continue;
    if (!fits(l)) {
      if (room(l.to) <= c.carrying.length) c.status = 'full';
      continue;
    }
    for (const s of l.from.stacks) {
      if (!wants(l, s.good, links)) continue;
      const good = s.good;
      remove(l.from, good, 1);
      c.carrying.push({ good, left: travel(l.length) });
      c.wait = beat - 1;
      c.status = 'moving';
      break;
    }
  }
}
