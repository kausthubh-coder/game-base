// The storehouse: many inventories read and used as one. The caller passes the linked inventories nearest first;
// takes come from the front, deposits go to a chest that already holds the good, else the first with room.
import { add, count, remove, room, type Inventory, type Stack } from './inventory.sim.ts';

/** Every good across the inventories, one stack each, in the order first met. */
export function merged<G extends string>(invs: readonly Inventory<G>[]) {
  const out: Stack<G>[] = [];
  for (const inv of invs)
    for (const s of inv.stacks) {
      const m = out.find((x) => x.good === s.good);
      if (m) m.count += s.count;
      else out.push({ good: s.good, count: s.count });
    }
  return out;
}

/** Takes up to `n` of `good`, from the first inventory that holds it onward. Returns how many came out. */
export function takeFrom<G extends string>(invs: readonly Inventory<G>[], good: G, n: number) {
  let got = 0;
  for (const inv of invs) {
    if (got >= n) break;
    got += remove(inv, good, n - got);
  }
  return got;
}

/** Puts up to `n` of `good` in: first where that good already is, then the first with room. Returns how many. */
export function deposit<G extends string>(invs: readonly Inventory<G>[], good: G, n: number) {
  let put = 0;
  for (const inv of invs) if (put < n && count(inv, good) > 0) put += add(inv, good, n - put);
  for (const inv of invs) if (put < n && room(inv) > 0) put += add(inv, good, n - put);
  return put;
}

/** Empties a bag into the inventories, good by good, as `deposit`. The bag keeps what did not fit. */
export function depositAll<G extends string>(invs: readonly Inventory<G>[], bag: Partial<Record<G, number>>) {
  let put = 0;
  for (const good of Object.keys(bag) as G[]) {
    const have = bag[good] ?? 0;
    if (have <= 0) continue;
    const k = deposit(invs, good, have);
    bag[good] = have - k;
    put += k;
  }
  return put;
}
