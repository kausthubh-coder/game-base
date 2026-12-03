// An inventory: goods of any kind up to a capacity counted in goods. One stack per kind of good, in the order it
// first came in. Plain data, so a save copies it with structuredClone.
import { CHESTS, type ChestKind } from './numbers.sim.ts';

export interface Stack<G extends string = string> {
  good: G;
  count: number;
}
export interface Inventory<G extends string = string> {
  capacity: number;
  stacks: Stack<G>[];
}

export function createInventory<G extends string = string>(capacity: number): Inventory<G> {
  return { capacity, stacks: [] };
}
export function createChest<G extends string = string>(kind: ChestKind): Inventory<G> {
  return createInventory<G>(CHESTS[kind].holds);
}

export function total(inv: Inventory) {
  let n = 0;
  for (const s of inv.stacks) n += s.count;
  return n;
}
export const room = (inv: Inventory) => Math.max(0, inv.capacity - total(inv));
export function count<G extends string>(inv: Inventory<G>, good: G) {
  for (const s of inv.stacks) if (s.good === good) return s.count;
  return 0;
}

/** Puts up to `n` of `good` in, as room allows. Returns how many went in. */
export function add<G extends string>(inv: Inventory<G>, good: G, n: number) {
  const k = Math.min(Math.max(0, Math.floor(n)), room(inv));
  if (!k) return 0;
  const s = inv.stacks.find((x) => x.good === good);
  if (s) s.count += k;
  else inv.stacks.push({ good, count: k });
  return k;
}

/** Takes up to `n` of `good` out. Returns how many came out. An emptied stack is dropped. */
export function remove<G extends string>(inv: Inventory<G>, good: G, n: number) {
  const at = inv.stacks.findIndex((x) => x.good === good);
  if (at < 0) return 0;
  const s = inv.stacks[at];
  const k = Math.min(Math.max(0, Math.floor(n)), s.count);
  s.count -= k;
  if (s.count === 0) inv.stacks.splice(at, 1);
  return k;
}

/** Moves up to `n` of `good`, limited by what `from` holds and what `to` has room for. */
export function transfer<G extends string>(from: Inventory<G>, to: Inventory<G>, good: G, n: number) {
  const k = Math.min(n, count(from, good), room(to));
  if (k <= 0) return 0;
  remove(from, good, k);
  add(to, good, k);
  return k;
}

export type SortBy = 'name' | 'most';
/** A sorted copy of some stacks: by name, or most first with the name breaking ties. */
export function sortedStacks<G extends string>(
  stacks: readonly Stack<G>[],
  by: SortBy,
  nameOf: (good: G) => string = (g) => g,
) {
  const byName = (a: Stack<G>, b: Stack<G>) => nameOf(a.good).localeCompare(nameOf(b.good));
  return [...stacks].sort(by === 'name' ? byName : (a, b) => b.count - a.count || byName(a, b));
}

/** The stacks whose name or id holds the query, ignoring case. An empty query keeps them all. */
export function search<G extends string>(
  stacks: readonly Stack<G>[],
  query: string,
  nameOf: (good: G) => string = (g) => g,
) {
  const q = query.trim().toLowerCase();
  if (!q) return [...stacks];
  return stacks.filter((s) => nameOf(s.good).toLowerCase().includes(q) || s.good.toLowerCase().includes(q));
}
