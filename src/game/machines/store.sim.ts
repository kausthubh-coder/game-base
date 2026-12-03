// Storage in the game: the small chest (the collector chest, 40 goods) and the big chest (400), chute lines with
// filters between them, and the storehouse that reads every chest near it as one store. The rules and numbers are
// the storage module's (src/game/storage, docs/round-nov29/storage.md); this file is the game's board for them:
// which placed things are chests and chutes, where each chute line starts and ends, and which chests a storehouse
// reaches. It never draws.
//
// - A chest's mouth is the tile it faces. A good enters by its mouth, a chute or a hand, never by distance
//   (docs/round-nov29/farming-campaign.md 5.3).
// - A chute line starts at a chute tile that no other chute feeds, and follows each tile's facing until it meets a
//   chest (its end) or anything else (a broken line). A chest behind its first tile is the one it takes from.
// - Each line has one filter, kept by its first tile. Everything, Only these, or Everything else.
// - A chute tile takes a good offered to it while its line ends in a chest with room, and carries it there.
// - The storehouse links every chest within 6 tiles, then every chest chuted to one of those, nearest first. The
//   workbench pays from the storehouses near the player, after the bag.

import type { Vec3 } from '../../engine/types.ts';
import type { Game, ItemId, Placed } from '../api.sim.ts';
import {
  CHESTS, CHUTE, STOREHOUSE, add, count, createChest, createInventory, deposit, merged, newChute, remove, room, setFilter,
  stepChutes, takeFrom, total, travel, type ChestKind, type ChuteLink, type ChuteState, type Filter, type Inventory,
  type Stack as Goods,
} from '../storage/storage.sim.ts';
import { FRONT } from './parts.sim.ts';

/** The placed kinds that are chests, and the storage module's size of each. */
export const CHEST_KINDS: Readonly<Record<string, ChestKind>> = { collector_chest: 'small', big_chest: 'big' };

/** The bag's first slots are the quick slots, which a deposit leaves in hand. */
const QUICK_SLOTS = 9;

declare module '../api.sim.ts' {
  interface GameEvents {
    /** What a chest holds changed: a chute, a mouth, a hand or the storehouse. For its lid and its panel. */
    'chest.changed': { chest: string };
  }
  interface MachinesApi {
    /** The chests, the chute lines and the storehouses. Optional so a fake without it still fits. */
    store?: StoreApi;
  }
}

/** How far from the player a storehouse may stand and still pay at the workbench, in blocks. */
export const STOREHOUSE_PAYS = 8;

export interface ChestView {
  id: string;
  kind: ChestKind;
  x: number;
  y: number;
  z: number;
  /** The tile its mouth opens on: the one it faces. */
  mouth: { x: number; z: number };
  held: number;
  holds: number;
}

export interface ChuteLine {
  /** The line's id: its first tile's placed id. Its filter is kept under it. */
  id: string;
  /** Its tiles' placed ids, first to last. */
  tiles: readonly string[];
  /** The chest behind its first tile, which it takes from, and the chest at its end, or null. */
  from: string | null;
  to: string | null;
  filter: Filter<ItemId>;
  /** idle, moving, full (its end chest has no room), broken (no chest at its end). */
  status: ChuteState['status'];
  /** Goods inside it now. */
  carrying: number;
}

export interface StorehouseView {
  id: string;
  /** The linked chests, nearest first. */
  chests: readonly string[];
  /** Every good across them, one row each. */
  stacks: readonly Goods<ItemId>[];
  held: number;
  holds: number;
}

/** The game's storage, as `game.systems.machines.store`. Every count is goods. */
export interface StoreApi {
  chests(): readonly ChestView[];
  /** The chest standing in this column, at about this height when one is given, or null. */
  chestAt(x: number, z: number, y?: number): string | null;
  holds(chest: string): number;
  /** What a chest holds, one stack a kind of good, in the order each first came in. Do not change it. */
  contents(chest: string): readonly Goods<ItemId>[];
  room(chest: string): number;
  count(chest: string, item: ItemId): number;
  /** Puts up to `n` in, as room allows. Returns how many went in. */
  put(chest: string, item: ItemId, n: number): number;
  /** Takes up to `n` out. Returns how many came out. */
  take(chest: string, item: ItemId, n: number): number;

  lines(): readonly ChuteLine[];
  /** The line a chute tile is on. */
  lineOf(chute: string): ChuteLine | null;
  /** Sets the filter of the line this chute tile is on. */
  setFilter(chute: string, filter: Filter<ItemId>): boolean;
  /**
   * A good offered to the chute tile in this column: the chute takes as many as its line can carry to the chest at
   * its end, and returns how many it took. A line with no chest at its end takes none.
   */
  offer(x: number, z: number, item: ItemId, n: number): number;

  storehouse(id: string): StorehouseView | null;
  /** The storehouses within `radius` blocks of a point, nearest first. */
  storehousesNear(at: Vec3, radius: number): readonly string[];
  /** Moves up to `n` of a good from a storehouse's chests into the bag, nearest chest first. Returns how many. */
  takeOut(storehouse: string, item: ItemId, n: number): number;
  /** Puts what the bag holds into a storehouse's chests: first where that good already is, then the nearest with room. */
  depositBag(storehouse: string): number;
  /** Goods of this kind in the chests of every storehouse near the player, for a workbench price. */
  stocked(item: ItemId): number;
  /** Takes up to `n` of a good from the chests of the storehouses near the player. Returns how many. */
  spend(item: ItemId, n: number): number;
  /** Puts back goods `spend` took, when what they paid for could not be made. Returns how many went back. */
  refund(item: ItemId, n: number): number;
}

export interface StoreSave {
  chests: [string, [ItemId, number][]][];
  filters: [string, Filter<ItemId>][];
  /** Goods inside each line, by its id, so nothing is lost on a save. They go back to the line's end or start. */
  carrying: [string, ItemId[]][];
}

interface Line extends ChuteLine {
  tiles: string[];
  state: ChuteState<ItemId>;
  link: ChuteLink<ItemId>;
}

const key = (x: number, z: number): string => `${x},${z}`;

export function createStore(game: Game): {
  api: StoreApi;
  /** The placed things changed: find the chests, the chutes and their lines again. */
  rebuild(placed: readonly Placed[]): void;
  /** One kernel step of every chute. */
  step(): void;
  /** A chest is gone: what it held, for the caller to drop where it stood. */
  removed(): readonly { at: Placed; stacks: Goods<ItemId>[] }[];
  save(): StoreSave;
  /** Reads a save, or an old one's collector chests. */
  load(save: Partial<StoreSave> | null, oldChests?: readonly [string, [ItemId, number][]][]): void;
} {
  const { events } = game;
  const inventories = new Map<string, Inventory<ItemId>>();
  const chestPlaced = new Map<string, Placed>();
  const chestByColumn = new Map<string, Placed[]>();
  const chuteByColumn = new Map<string, Placed[]>();
  const chuteById = new Map<string, Placed>();
  const storehouses: Placed[] = [];
  const views: ChestView[] = [];
  const lines: Line[] = [];
  const lineByTile = new Map<string, Line>();
  const filters = new Map<string, Filter<ItemId>>();
  const states = new Map<string, ChuteState<ItemId>>();
  const gone: { at: Placed; stacks: Goods<ItemId>[] }[] = [];
  /** Where each chest stood at the last rebuild, so one picked up spills where it was. */
  const lastSeen = new Map<string, Placed>();
  /** Goods a save had inside lines, put back once the lines are known. */
  let pending: [string, ItemId[]][] = [];
  /** A line with no chest behind it takes nothing: it reads this, which is always empty. */
  const nothing = createInventory<ItemId>(0);

  const changed = (chest: string): void => { events.emit('chest.changed', { chest }); };

  function at(map: Map<string, Placed[]>, x: number, z: number, y?: number): Placed | undefined {
    const list = map.get(key(x, z));
    if (!list) return undefined;
    if (y === undefined) return list[0];
    for (const p of list) if (Math.abs(p.y - y) <= 1) return p;
    return undefined;
  }

  function rebuild(placed: readonly Placed[]): void {
    const keep = new Set<string>();
    chestPlaced.clear();
    chestByColumn.clear();
    chuteByColumn.clear();
    chuteById.clear();
    storehouses.length = 0;
    for (const p of placed) {
      const kind = CHEST_KINDS[p.kind];
      if (kind) {
        keep.add(p.id);
        chestPlaced.set(p.id, p);
        let list = chestByColumn.get(key(p.x, p.z));
        if (!list) chestByColumn.set(key(p.x, p.z), (list = []));
        list.push(p);
        if (!inventories.has(p.id)) inventories.set(p.id, createChest<ItemId>(kind));
        else inventories.get(p.id)!.capacity = CHESTS[kind].holds;
      } else if (p.kind === 'chute') {
        chuteById.set(p.id, p);
        let list = chuteByColumn.get(key(p.x, p.z));
        if (!list) chuteByColumn.set(key(p.x, p.z), (list = []));
        list.push(p);
      } else if (p.kind === 'storehouse') {
        storehouses.push(p);
      }
    }
    // A chest that was picked up hands back what it held, for the caller to drop.
    for (const [id, inv] of inventories) {
      if (keep.has(id)) continue;
      inventories.delete(id);
      const was = lastSeen.get(id);
      if (was && inv.stacks.length) gone.push({ at: was, stacks: inv.stacks });
    }
    lastSeen.clear();
    for (const p of chestPlaced.values()) lastSeen.set(p.id, p);
    views.length = 0;
    for (const p of chestPlaced.values()) {
      const [dx, dz] = FRONT[p.quarterTurns & 3];
      const inv = inventories.get(p.id)!;
      views.push({ id: p.id, kind: CHEST_KINDS[p.kind], x: p.x, y: p.y, z: p.z, mouth: { x: p.x + dx, z: p.z + dz }, held: total(inv), holds: inv.capacity });
    }
    buildLines();
  }

  /** The chute a tile carries into, a step up or down allowed, or the chest it ends in. */
  function next(tile: Placed): { chute?: Placed; chest?: Placed } {
    const [dx, dz] = FRONT[tile.quarterTurns & 3];
    const x = tile.x + dx, z = tile.z + dz;
    const chute = at(chuteByColumn, x, z, tile.y);
    if (chute) return { chute };
    const chest = at(chestByColumn, x, z, tile.y);
    return chest ? { chest } : {};
  }

  function buildLines(): void {
    const fed = new Set<string>();
    for (const tile of chuteById.values()) {
      const n = next(tile).chute;
      if (n) fed.add(n.id);
    }
    const old = new Map(lines.map((line) => [line.id, line]));
    lines.length = 0;
    lineByTile.clear();
    const heads = [...chuteById.values()].filter((tile) => !fed.has(tile.id));
    // A ring of chutes feeds itself and has no head: it is one broken line from its first tile.
    for (const tile of chuteById.values()) if (fed.has(tile.id) && !heads.includes(tile) && !reached(tile, heads)) heads.push(tile);
    for (const head of heads) {
      if (lineByTile.has(head.id)) continue;
      const tiles: string[] = [];
      let tile: Placed | undefined = head;
      let end: Placed | undefined;
      while (tile && !lineByTile.has(tile.id) && !tiles.includes(tile.id)) {
        tiles.push(tile.id);
        const n = next(tile);
        if (n.chest) { end = n.chest; break; }
        tile = n.chute;
      }
      const [bx, bz] = FRONT[head.quarterTurns & 3];
      const behind = at(chestByColumn, head.x - bx, head.z - bz, head.y);
      // A line longer than the longest carries nothing: it is broken.
      const to = end && tiles.length <= CHUTE.longest ? end.id : null;
      const state = states.get(head.id) ?? old.get(head.id)?.state ?? newChute<ItemId>(filters.get(head.id) ?? { mode: 'all' });
      states.set(head.id, state);
      const line: Line = {
        id: head.id, tiles, from: behind?.id ?? null, to, filter: state.filter, status: state.status, carrying: state.carrying.length, state,
        link: { chute: state, from: behind ? inventories.get(behind.id)! : nothing, to: to ? inventories.get(to)! : null, length: tiles.length },
      };
      lines.push(line);
      for (const id of tiles) lineByTile.set(id, line);
    }
    // A line that is gone hands its goods back to a chest it knew, so nothing is lost.
    for (const [id, line] of old) {
      if (lines.some((l) => l.id === id)) continue;
      states.delete(id);
      const back = line.to && inventories.has(line.to) ? line.to : line.from && inventories.has(line.from) ? line.from : null;
      for (const good of line.state.carrying) {
        if (back && add(inventories.get(back)!, good.good, 1)) continue;
        const last = chuteById.get(line.tiles[0]) ?? chestPlaced.get(back ?? '');
        if (last) gone.push({ at: last, stacks: [{ good: good.good, count: 1 }] });
      }
    }
    if (pending.length) {
      for (const [id, goods] of pending) {
        const line = lines.find((l) => l.id === id);
        const into = line?.link.to ?? line?.link.from;
        for (const good of goods) if (!into || into === nothing || !add(into, good, 1)) gone.push({ at: chuteById.get(id) ?? { id, kind: 'chute', x: 0, y: 0, z: 0, quarterTurns: 0 }, stacks: [{ good, count: 1 }] });
      }
      pending = [];
    }
  }

  /** True when walking from any head reaches this tile. */
  function reached(target: Placed, heads: readonly Placed[]): boolean {
    for (const head of heads) {
      let tile: Placed | undefined = head;
      const seen = new Set<string>();
      while (tile && !seen.has(tile.id)) {
        if (tile.id === target.id) return true;
        seen.add(tile.id);
        tile = next(tile).chute;
      }
    }
    return false;
  }

  function step(): void {
    if (!lines.length) return;
    const before = lines.map((l) => [l.link.from === nothing ? 0 : total(l.link.from), l.link.to ? total(l.link.to) : 0]);
    stepChutes(lines.map((l) => l.link));
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      line.status = line.state.status;
      line.carrying = line.state.carrying.length;
      if (line.from && total(line.link.from) !== before[i][0]) changed(line.from);
      if (line.to && line.link.to && total(line.link.to) !== before[i][1]) changed(line.to);
    }
    refreshViews();
  }

  function refreshViews(): void {
    for (const view of views) view.held = total(inventories.get(view.id)!);
  }

  /** The chests a storehouse links, nearest first: within its reach, then every chest chuted to one of those. */
  function linked(house: Placed): string[] {
    const reach = STOREHOUSE.reach;
    const found: { id: string; d: number }[] = [];
    for (const p of chestPlaced.values()) {
      if (Math.abs(p.x - house.x) <= reach && Math.abs(p.z - house.z) <= reach && Math.abs(p.y - house.y) <= reach) found.push({ id: p.id, d: Math.hypot(p.x - house.x, p.z - house.z) });
    }
    const ids = new Set(found.map((f) => f.id));
    for (let grew = true; grew;) {
      grew = false;
      for (const line of lines) {
        if (!line.from || !line.to) continue;
        const a = ids.has(line.from), b = ids.has(line.to);
        if (a === b) continue;
        const add = (a ? line.to : line.from) as string;
        const p = chestPlaced.get(add)!;
        ids.add(add);
        found.push({ id: add, d: Math.hypot(p.x - house.x, p.z - house.z) });
        grew = true;
      }
    }
    return found.sort((a, b) => a.d - b.d || a.id.localeCompare(b.id)).map((f) => f.id);
  }

  const invsOf = (ids: readonly string[]): Inventory<ItemId>[] => ids.map((id) => inventories.get(id)!);

  /** Every chest of the storehouses near the player, nearest first, each once. */
  function payingChests(): Inventory<ItemId>[] {
    const ids: string[] = [];
    for (const house of api.storehousesNear(game.player.pos, STOREHOUSE_PAYS)) {
      const p = storehouses.find((s) => s.id === house)!;
      for (const id of linked(p)) if (!ids.includes(id)) ids.push(id);
    }
    return invsOf(ids);
  }

  const api: StoreApi = {
    chests: () => views,
    chestAt: (x, z, y) => at(chestByColumn, Math.floor(x), Math.floor(z), y === undefined ? undefined : Math.floor(y))?.id ?? null,
    holds: (chest) => inventories.get(chest)?.capacity ?? 0,
    contents: (chest) => inventories.get(chest)?.stacks ?? [],
    room: (chest) => { const inv = inventories.get(chest); return inv ? room(inv) : 0; },
    count: (chest, item) => { const inv = inventories.get(chest); return inv ? count(inv, item) : 0; },
    put(chest, item, n) {
      const inv = inventories.get(chest);
      const k = inv ? add(inv, item, n) : 0;
      if (k) { refreshViews(); changed(chest); }
      return k;
    },
    take(chest, item, n) {
      const inv = inventories.get(chest);
      const k = inv ? remove(inv, item, n) : 0;
      if (k) { refreshViews(); changed(chest); }
      return k;
    },

    lines: () => lines,
    lineOf: (chute) => lineByTile.get(chute) ?? null,
    setFilter(chute, filter) {
      const line = lineByTile.get(chute);
      if (!line) return false;
      setFilter(line.state, filter);
      line.filter = line.state.filter;
      filters.set(line.id, line.state.filter);
      return true;
    },
    offer(x, z, item, n) {
      const tile = at(chuteByColumn, Math.floor(x), Math.floor(z));
      const line = tile && lineByTile.get(tile.id);
      if (!tile || !line?.link.to || (line.filter.mode === 'only' && !line.filter.goods.includes(item))) return 0;
      const index = line.tiles.indexOf(tile.id);
      const left = line.tiles.length - index;
      let took = 0;
      while (took < n && line.state.carrying.length < line.tiles.length && room(line.link.to) > line.state.carrying.length) {
        line.state.carrying.push({ good: item, left: travel(left) });
        took++;
      }
      // Goods inside a chute must reach its end in the order they arrive there.
      line.state.carrying.sort((a, b) => a.left - b.left);
      if (took) { line.carrying = line.state.carrying.length; line.state.status = 'moving'; line.status = 'moving'; }
      return took;
    },

    storehouse(id) {
      const house = storehouses.find((s) => s.id === id);
      if (!house) return null;
      const chests = linked(house);
      const invs = invsOf(chests);
      let held = 0, holds = 0;
      for (const inv of invs) { held += total(inv); holds += inv.capacity; }
      return { id, chests, stacks: merged(invs), held, holds };
    },
    storehousesNear(point, radius) {
      return storehouses
        .map((s) => ({ id: s.id, d: Math.hypot(s.x + 0.5 - point.x, s.z + 0.5 - point.z) }))
        .filter((s) => s.d <= radius)
        .sort((a, b) => a.d - b.d)
        .map((s) => s.id);
    },
    takeOut(storehouse, item, n) {
      const house = storehouses.find((s) => s.id === storehouse);
      const bag = game.systems.inventory;
      if (!house || !bag) return 0;
      const ids = linked(house);
      const invs = invsOf(ids);
      const before = invs.map(total);
      // Only as many as the bag has room for: take, add, and put back what did not fit.
      const got = takeFrom(invs, item, n);
      const left = got ? bag.add(item, got) : 0;
      if (left) deposit(invs, item, left);
      if (left === got && got > 0) events.emit('toast', { text: 'Your bag is full.' });
      invs.forEach((inv, i) => { if (total(inv) !== before[i]) changed(ids[i]); });
      refreshViews();
      return got - left;
    },
    depositBag(storehouse) {
      const house = storehouses.find((s) => s.id === storehouse);
      const bag = game.systems.inventory;
      if (!house || !bag) return 0;
      const ids = linked(house);
      const invs = invsOf(ids);
      const before = invs.map(total);
      let put = 0;
      // As a chest's "deposit all" in a block game: the quick slots and every tool stay in hand, the rest goes in.
      for (let i = QUICK_SLOTS; i < bag.slots.length; i++) {
        const slot = bag.slots[i];
        if (!slot || game.systems.items?.get(slot.id).tool !== undefined) continue;
        const k = deposit(invs, slot.id, slot.count);
        if (k > 0) bag.remove(slot.id, k);
        put += k;
      }
      invs.forEach((inv, i) => { if (total(inv) !== before[i]) changed(ids[i]); });
      refreshViews();
      return put;
    },
    stocked(item) {
      let n = 0;
      for (const inv of payingChests()) n += count(inv, item);
      return n;
    },
    spend(item, n) {
      const invs = payingChests();
      const got = takeFrom(invs, item, n);
      if (got) {
        refreshViews();
        for (const [id, inv] of inventories) if (invs.includes(inv)) changed(id);
      }
      return got;
    },
    refund(item, n) {
      const put = deposit(payingChests(), item, n);
      if (put) refreshViews();
      return put;
    },
  };

  return {
    api,
    rebuild,
    step,
    removed() {
      const out = gone.splice(0);
      return out;
    },
    save(): StoreSave {
      return {
        chests: [...inventories].map(([id, inv]) => [id, inv.stacks.map((s) => [s.good, s.count] as [ItemId, number])]),
        filters: [...filters],
        carrying: lines.filter((l) => l.state.carrying.length).map((l) => [l.id, l.state.carrying.map((c) => c.good)]),
      };
    },
    load(save, oldChests) {
      inventories.clear();
      filters.clear();
      states.clear();
      lines.length = 0;
      lineByTile.clear();
      views.length = 0;
      gone.length = 0;
      // Capacity is set when the chest is found among the placed things.
      for (const [id, stacks] of save?.chests ?? oldChests ?? []) {
        const inv = createInventory<ItemId>(CHESTS.small.holds);
        // An old collector chest held up to 60: it keeps what it had, and takes more once it is under 40.
        for (const [good, n] of stacks) inv.stacks.push({ good, count: n });
        inventories.set(id, inv);
      }
      for (const [id, filter] of save?.filters ?? []) filters.set(id, filter);
      pending = (save?.carrying ?? []).map(([id, goods]) => [id, [...goods]]);
    },
  };
}
