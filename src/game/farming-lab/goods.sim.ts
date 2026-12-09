// Goods (section 3.2): one per spot, rolling to lower ground, floating downstream, queueing, and taken only by a
// chest's mouth. A chest has no radius.
import { isChest } from './board.sim.ts';
import { recordGot, recordMade } from './events.sim.ts';
import { GOODS, WATER, steps } from './numbers.sim.ts';
import type { Good, GotBy, Item, Run, Producer } from './state.sim.ts';
import { add, createInventory, total, type Inventory } from '../storage/inventory.sim.ts';

const rollRest = steps(GOODS.rollRest),
  rollStep = steps(GOODS.rollStep),
  floatStep = Math.max(1, steps(1 / WATER.floatSpeed));

/** The loose good on tile `i`, or undefined. */
export function goodAt(r: Run, i: number) {
  return r.s.goods.find((g) => g.at === i);
}
export function spotFree(r: Run, i: number) {
  for (const g of r.s.goods) if (g.at === i) return false;
  return true;
}

/** A producer gives a good on tile `at`. Nothing is made while a good lies there. */
export function give(
  r: Run,
  at: number,
  item: Item,
  count: number,
  by: Producer,
  earned: boolean,
  also?: Item,
): Good | null {
  if (!spotFree(r, at)) return null;
  const made = recordMade(r, item, count, at, by, earned, also);
  const good: Good = { id: made, at, item, count, also, made, t: 0, rolling: false, held: 0 };
  r.s.goods.push(good);
  return good;
}

/** A good made straight into the bag or a store, as a hand harvest or a baker's loaf. */
export function giveInto(
  r: Run,
  at: number,
  item: Item,
  count: number,
  by: Producer,
  earned: boolean,
  into: GotBy,
  store = -1,
) {
  const made = recordMade(r, item, count, at, by, earned);
  if (into === 'hand') r.s.bag[item] += count;
  else r.chests.put(r, store, item, count);
  recordGot(r, made, item, count, into, into === 'hand' ? at : store);
}

/** The storage inventory of the chest or table on tile `i`, made when first used. Its room follows the part. */
export function storeOf(r: Run, i: number): Inventory<Item> {
  const inv = (r.s.stores[i] ??= createInventory<Item>(0));
  inv.capacity = capacity(r, i);
  return inv;
}
/** How many goods the chest or table on tile `i` holds, through the run's chest port. */
export const stored = (r: Run, i: number) => r.chests.count(r, i);
/** How many of one good the chest or table on tile `i` holds. */
export const storedOf = (r: Run, i: number, item: Item) => r.chests.count(r, i, item);
export function capacity(r: Run, i: number) {
  const t = r.s.tiles[i];
  return t.part === 'chest' ? GOODS.chestHolds : t.part === 'bigchest' ? GOODS.bigChestHolds : t.part === 'table' ? GOODS.tableHolds : 0;
}
/** Sets what a store holds, past its room if asked: for tests and reference builds. */
export function fillStore(r: Run, i: number, goods: Partial<Record<Item, number>>) {
  const inv = storeOf(r, i);
  inv.stacks = [];
  for (const [k, n] of Object.entries(goods) as [Item, number][]) if (n > 0) inv.stacks.push({ good: k, count: n });
  return inv;
}
/** A good reaching a lab store is always put in: the rules check room before they hand it over. */
export function forceAdd(r: Run, i: number, item: Item, n: number) {
  const inv = storeOf(r, i);
  const keep = inv.capacity;
  inv.capacity = Math.max(keep, total(inv) + n);
  add(inv, item, n);
  inv.capacity = keep;
}

/** A chest's mouth: the tile it faces, if that tile is level with the chest. */
export function mouthOf(r: Run, chest: number) {
  const t = r.s.tiles[chest];
  const m = r.g.toward(chest, t.face);
  return m >= 0 && r.s.tiles[m].h === t.h ? m : -1;
}

export function take(r: Run, g: Good, by: GotBy, at: number) {
  if (by === 'hand') {
    r.s.bag[g.item] += g.count;
    if (g.also) r.s.bag[g.also] += 1;
  } else {
    r.chests.put(r, at, g.item, g.count);
    if (g.also) r.chests.put(r, at, g.also, 1);
  }
  recordGot(r, g.made, g.item, g.count, by, at, g.also);
  g.at = -1;
}

/** A tile a rolling good may move onto: no part but a bridge. */
const rollable = (r: Run, i: number) => {
  const p = r.s.tiles[i].part;
  return p === 'none' || p === 'bridge';
};

export function stepGoods(r: Run) {
  const { s, land, occupied } = r;
  const { neighbors } = r.g;
  if (!s.goods.length) return;
  // `occupied` is all zero between steps: each step clears what it marked.
  for (const g of s.goods) if (g.at >= 0) occupied[g.at] = g.id;
  for (const g of s.goods) {
    if (g.at < 0 || g.held) continue;
    const i = g.at;
    g.t++;
    if (land.water[i]) {
      g.rolling = false;
      const next = land.flow[i];
      if (next < 0 || g.t < floatStep || occupied[next]) continue;
      occupied[i] = 0;
      occupied[next] = g.id;
      g.at = next;
      g.t = 0;
      continue;
    }
    let low = -1;
    for (const j of neighbors[i]) {
      if (s.tiles[j].h >= s.tiles[i].h || !rollable(r, j)) continue;
      if (low < 0 || s.tiles[j].h < s.tiles[low].h) low = j;
    }
    if (low < 0) {
      g.rolling = false;
      continue;
    }
    if (g.t < (g.rolling ? rollStep : rollRest) || occupied[low]) continue;
    occupied[i] = 0;
    occupied[low] = g.id;
    g.at = low;
    g.t = 0;
    g.rolling = true;
  }
  // A chest takes what floats through or comes to rest on its mouth, until it is full.
  for (const c of land.busy) {
    if (!isChest(s.tiles[c].part)) continue;
    const m = mouthOf(r, c);
    if (m < 0 || !occupied[m]) continue;
    const g = s.goods.find((x) => x.at === m && !x.held);
    if (!g || r.chests.room(r, c, g.item) < g.count) continue;
    take(r, g, 'chest', c);
    occupied[m] = 0;
  }
  for (const g of s.goods) if (g.at >= 0) occupied[g.at] = 0;
  if (s.goods.some((g) => g.at < 0)) s.goods = s.goods.filter((g) => g.at >= 0);
}
