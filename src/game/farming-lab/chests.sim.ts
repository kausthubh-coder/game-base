// The chest port (docs/round-nov29/farming-campaign.md, 5.1): the one way the rules reach a chest or a table on a
// tile. The lab's own stores, `LabState.stores`, are its default. The campaign binds it to the storage module.
import { capacity, forceAdd } from './goods.sim.ts';
import type { Item, Run } from './state.sim.ts';
import { count, remove, total } from '../storage/inventory.sim.ts';

export interface ChestPort {
  /** How many more of `item` the chest or table on tile `i` takes. */
  room(r: Run, i: number, item: Item): number;
  /** How many of `item` it holds, or how many goods in all when `item` is left out. */
  count(r: Run, i: number, item?: Item): number;
  /** What it holds, stack by stack, in the order the goods first came in. */
  stacks(r: Run, i: number): readonly { good: Item; count: number }[];
  /** Puts `n` of `item` in and returns how many it took. The rules ask `room` first. */
  put(r: Run, i: number, item: Item, n: number): number;
  /** Takes up to `n` of `item` out and returns how many came out. */
  take(r: Run, i: number, item: Item, n: number): number;
}

const NONE: readonly { good: Item; count: number }[] = [];

/** The lab's stores: room is counted in goods of any kind, and a good handed over is always put in. */
export const labChests: ChestPort = {
  room(r, i) {
    const c = r.s.stores[i];
    return capacity(r, i) - (c ? total(c) : 0);
  },
  count(r, i, item) {
    const c = r.s.stores[i];
    if (!c) return 0;
    return item ? count(c, item) : total(c);
  },
  stacks: (r, i) => r.s.stores[i]?.stacks ?? NONE,
  put(r, i, item, n) {
    forceAdd(r, i, item, n);
    return n;
  },
  take(r, i, item, n) {
    const c = r.s.stores[i];
    return c ? remove(c, item, n) : 0;
  },
};
