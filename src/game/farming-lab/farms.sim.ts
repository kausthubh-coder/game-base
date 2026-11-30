// Farms are found by counting (section 7): group the tiles where goods were made in the last window, joining
// tiles within 2. A group that made goods in each of the last three windows is a living farm. Nothing in the
// rules marks a farm; a chest's place never makes one.
import { within } from './board.sim.ts';
import { FARMS, TARGETS, TASTE, steps } from './numbers.sim.ts';
import type { Item, LabEvent, LabState } from './state.sim.ts';

/** Which row of the targets a farm's main good is read against. */
export const TARGET_ROW: Partial<Record<Item, string>> = {
  moss_fiber: 'moss',
  wheat: 'wheat',
  quill: 'thistle',
  copper: 'bait',
  carrot_seeds: 'fox',
  sunroot_seeds: 'fox',
  gear_spring: 'gearling',
  frog_slick: 'pond',
  honey: 'bees',
  glow_dust: 'trap',
  vine_rope: 'rootsnare',
  tusk_tip: 'bramble',
  bread: 'kitchen',
};

const windowSteps = steps(FARMS.window);
type Made = Extract<LabEvent, { kind: 'made' }>;

export interface Farm {
  /** Tiles where its goods were made in the last window; the first is where most were made. */
  tiles: number[];
  origin: number;
  good: Item;
  /** Goods a minute over the last three windows. */
  perMinute: number;
  pips: number;
  handsFree: boolean;
  /** What the rate tag shows, by the third taste call. */
  tag: { good: Item; perMinute?: number; pips: number; handsFree: boolean };
}

export function findFarms(s: LabState): Farm[] {
  const now = s.tick;
  const windows = FARMS.livingWindows;
  const made = s.events.filter((e): e is Made => e.kind === 'made' && now - e.tick < windows * windowSteps);
  const last = made.filter((e) => now - e.tick < windowSteps);
  const got = new Map<number, string>();
  for (const e of s.events) if (e.kind === 'got') got.set(e.made, e.by);
  // Group the last window's tiles, joining tiles within 2 of each other.
  const tiles = [...new Set(last.map((e) => e.at))];
  const seen = new Set<number>();
  const farms: Farm[] = [];
  for (const start of tiles) {
    if (seen.has(start)) continue;
    const group = [start];
    seen.add(start);
    for (let k = 0; k < group.length; k++)
      for (const t of tiles)
        if (!seen.has(t) && within(group[k], t, FARMS.join)) {
          seen.add(t);
          group.push(t);
        }
    const inGroup = (e: Made) => group.some((t) => within(t, e.at, 0));
    const mine = made.filter(inGroup);
    let living = true;
    for (let w = 0; w < windows; w++)
      if (!mine.some((e) => now - e.tick >= w * windowSteps && now - e.tick < (w + 1) * windowSteps)) living = false;
    if (!living) continue;
    const byItem = new Map<Item, number>();
    const byTile = new Map<number, number>();
    for (const e of mine) {
      byItem.set(e.item, (byItem.get(e.item) ?? 0) + e.count);
      byTile.set(e.at, (byTile.get(e.at) ?? 0) + 1);
    }
    const good = [...byItem].sort((a, b) => b[1] - a[1])[0][0];
    const perMinute = (byItem.get(good) ?? 0) / ((windows * FARMS.window) / 60);
    const row = TARGETS[TARGET_ROW[good] ?? ''];
    let pips = 0;
    if (row) for (let p = 0; p < 3; p++) if (perMinute * 5 >= FARMS.pipShare * row[p]) pips = p + 1;
    const lastMade = mine.filter((e) => now - e.tick < windowSteps);
    const free = lastMade.filter((e) => {
      const by = got.get(e.id);
      return by !== undefined && by !== 'hand';
    }).length;
    const handsFree = lastMade.length > 0 && free / lastMade.length >= FARMS.handsFree;
    const ordered = [...byTile].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([t]) => t);
    farms.push({
      tiles: ordered,
      origin: ordered[0],
      good,
      perMinute,
      pips,
      handsFree,
      tag: {
        good,
        perMinute: TASTE.rateTag === 'number-and-pips' ? Math.round(perMinute * 10) / 10 : undefined,
        pips,
        handsFree,
      },
    });
  }
  return farms;
}

/** Quest step "your first farm": a good of this kind was made, earned, and that same good was got. */
export function madeAndGot(s: LabState, item: Item) {
  const earned = new Set(
    s.events.filter((e): e is Made => e.kind === 'made' && e.item === item && e.earned).map((e) => e.id),
  );
  return s.events.some((e) => e.kind === 'got' && earned.has(e.made));
}

/** Drops events older than the farms and quests look at. */
export function trimEvents(s: LabState) {
  const keep = (FARMS.livingWindows + 3) * windowSteps;
  let n = 0;
  while (n < s.events.length && s.tick - s.events[n].tick > keep) n++;
  if (n) s.events.splice(0, n);
}
