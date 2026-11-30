// Goods (section 3.2): one per spot, rolling to lower ground, floating downstream, queueing, and taken only by a
// chest's mouth. A chest has no radius.
import { SIZE, isChest, toward, neighbors } from './board.sim.ts';
import { recordGot, recordMade } from './events.sim.ts';
import { GOODS, WATER, steps } from './numbers.sim.ts';
import { emptyCounts, type Good, type GotBy, type Item, type Run, type Producer } from './state.sim.ts';

const rollRest = steps(GOODS.rollRest),
  rollStep = steps(GOODS.rollStep),
  floatStep = Math.max(1, steps(1 / WATER.floatSpeed));

const occupied = new Int32Array(SIZE);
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
  const made = recordMade(r.s, item, count, at, by, earned, also);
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
  const made = recordMade(r.s, item, count, at, by, earned);
  if (into === 'hand') r.s.bag[item] += count;
  else addTo(r, store, item, count);
  recordGot(r.s, made, item, count, into, into === 'hand' ? at : store);
}

export function storeOf(r: Run, i: number) {
  return (r.s.stores[i] ??= emptyCounts());
}
export function stored(r: Run, i: number) {
  const c = r.s.stores[i];
  if (!c) return 0;
  let n = 0;
  for (const k in c) n += c[k as Item];
  return n;
}
export function capacity(r: Run, i: number) {
  const t = r.s.tiles[i];
  return t.part === 'chest' ? GOODS.chestHolds : t.part === 'bigchest' ? GOODS.bigChestHolds : t.part === 'table' ? GOODS.tableHolds : 0;
}
function addTo(r: Run, i: number, item: Item, count: number) {
  storeOf(r, i)[item] += count;
}

/** A chest's mouth: the tile it faces, if that tile is level with the chest. */
export function mouthOf(r: Run, chest: number) {
  const t = r.s.tiles[chest];
  const m = toward(chest, t.face);
  return m >= 0 && r.s.tiles[m].h === t.h ? m : -1;
}

export function take(r: Run, g: Good, by: GotBy, at: number) {
  if (by === 'hand') {
    r.s.bag[g.item] += g.count;
    if (g.also) r.s.bag[g.also] += 1;
  } else {
    addTo(r, at, g.item, g.count);
    if (g.also) addTo(r, at, g.also, 1);
  }
  recordGot(r.s, g.made, g.item, g.count, by, at, g.also);
  g.at = -1;
}

/** A tile a rolling good may move onto: no part but a bridge. */
const rollable = (r: Run, i: number) => {
  const p = r.s.tiles[i].part;
  return p === 'none' || p === 'bridge';
};

export function stepGoods(r: Run) {
  const { s, land } = r;
  if (!s.goods.length) return;
  occupied.fill(0);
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
  for (let c = 0; c < SIZE; c++) {
    if (!isChest(s.tiles[c].part)) continue;
    const m = mouthOf(r, c);
    if (m < 0 || !occupied[m]) continue;
    const g = s.goods.find((x) => x.at === m && !x.held);
    if (!g || stored(r, c) + g.count > capacity(r, c)) continue;
    take(r, g, 'chest', c);
    occupied[m] = 0;
  }
  if (s.goods.some((g) => g.at < 0)) s.goods = s.goods.filter((g) => g.at >= 0);
}
