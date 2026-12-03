// Farms are found by counting (farming-campaign.md, 1.8). A farm is a group of tiles where earned goods were made,
// joining tiles within 3; goods the untouched land would have made anyway never count. It is living once it has
// made goods in two different periods, and stays living until it has made nothing for one hold. Its pips come
// from its best three periods in a row inside the pips window. Nothing in the rules marks a farm; a chest's place
// never makes one.
import { LAB_GRID, type Grid } from './board.sim.ts';
import { FARMS, LAB_PROFILE, TASTE, steps, type Profile } from './numbers.sim.ts';
import type { Item, LabEvent, LabState, PeriodTally } from './state.sim.ts';

/** Which row of the pip table a good is read against. A good with no row is no farm's good. */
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

const periodSteps = steps(FARMS.period);
export const periodOf = (tick: number) => Math.floor(tick / periodSteps);
type Made = Extract<LabEvent, { kind: 'made' }>;

export interface Farm {
  /** Tiles where its goods were made; the first is where most were made. */
  tiles: number[];
  origin: number;
  good: Item;
  /** Goods a minute of its good over its best three periods in a row, or over the day for a good read by day. */
  perMinute: number;
  pips: number;
  handsFree: boolean;
  /** Goods a minute made in the light and in the dark over the pips window, for a skip. */
  rates: { light: Partial<Record<Item, number>>; dark: Partial<Record<Item, number>> };
  /** The producer of its last good, and the chest or table that last took one with no hand, or -1. */
  by: string;
  chest: number;
  /** What the rate tag shows, by the third taste call. */
  tag: { good: Item; perMinute?: number; pips: number; handsFree: boolean };
}

/** Pips for `n` goods against a row: 1, 2 or 3 from its numbers. */
const pipsFor = (row: readonly number[] | undefined, n: number) => {
  let pips = 0;
  if (row) for (let p = 0; p < 3; p++) if (n >= row[p] - 1e-9) pips = p + 1;
  return pips;
};

export function findFarms(s: LabState, profile: Profile = LAB_PROFILE, g: Grid = LAB_GRID): Farm[] {
  const now = s.tick,
    cur = periodOf(now);
  const hold = steps(profile.hold),
    window = Math.max(3, Math.round(profile.pipsWindow / FARMS.period));
  // Tiles still in an unbroken run, in tile order.
  const tiles = Object.keys(s.tally)
    .map(Number)
    .filter((i) => now - s.tally[i].last <= hold)
    .sort((a, b) => a - b);
  const seen = new Set<number>();
  const farms: Farm[] = [];
  for (const start of tiles) {
    if (seen.has(start)) continue;
    const group = [start];
    seen.add(start);
    for (let k = 0; k < group.length; k++)
      for (const t of tiles)
        if (!seen.has(t) && g.within(group[k], t, FARMS.join)) {
          seen.add(t);
          group.push(t);
        }
    const tallies = group.map((i) => s.tally[i]);
    const last = Math.max(...tallies.map((t) => t.last));
    // Living: goods in two different periods of one unbroken run.
    if (Math.min(...tallies.map((t) => t.begun)) >= periodOf(last)) continue;
    // Goods by period across the group, inside the pips window.
    const from = cur - window + 1;
    const byPeriod: Map<number, PeriodTally> = new Map();
    const byTile = new Map<number, number>();
    for (const [k, t] of tallies.entries())
      for (const p of t.periods) {
        if (p.p < from) continue;
        let into = byPeriod.get(p.p);
        if (!into) byPeriod.set(p.p, (into = { p: p.p, made: {}, dark: {}, free: 0 }));
        let n = 0;
        for (const [item, c] of Object.entries(p.made) as [Item, number][]) {
          into.made[item] = (into.made[item] ?? 0) + c;
          n += c;
        }
        for (const [item, c] of Object.entries(p.dark) as [Item, number][]) into.dark[item] = (into.dark[item] ?? 0) + c;
        into.free += p.free;
        byTile.set(group[k], (byTile.get(group[k]) ?? 0) + n);
      }
    const madeIn = (p: number, item: Item) => {
      const t = byPeriod.get(p);
      if (!t) return 0;
      // Seed packets come as carrot and sunroot in turn; both are the fox's.
      if (item === 'carrot_seeds' || item === 'sunroot_seeds') return (t.made.carrot_seeds ?? 0) + (t.made.sunroot_seeds ?? 0);
      return t.made[item] ?? 0;
    };
    // Seconds of the window that have passed: the current period is only partly gone.
    const intoCur = (now - cur * periodSteps) / periodSteps;
    const best = (item: Item) => {
      const row = TARGET_ROW[item] ?? '';
      if (profile.byDay.includes(row)) {
        let n = 0;
        for (let p = from; p <= cur; p++) n += madeIn(p, item);
        const minutes = (window - 1 + intoCur) * (FARMS.period / 60);
        return { fiveMin: n, perMinute: n / Math.max(1e-9, minutes) };
      }
      // The best three periods in a row inside the window, as goods in 5 minutes.
      let top = 0;
      for (let q = cur; q >= from + 2; q--) {
        const n = madeIn(q, item) + madeIn(q - 1, item) + madeIn(q - 2, item);
        const minutes = (q === cur ? 2 + intoCur : 3) * (FARMS.period / 60);
        top = Math.max(top, n / Math.max(1e-9, minutes));
      }
      return { fiveMin: top * 5, perMinute: top };
    };
    // Its good is the one that earns the most pips, then the one made most.
    const totals = new Map<Item, number>();
    for (const t of byPeriod.values())
      for (const [item, c] of Object.entries(t.made) as [Item, number][]) totals.set(item, (totals.get(item) ?? 0) + c);
    const lastTally = tallies.find((t) => t.last === last)!;
    // A living farm with nothing in the window keeps its last good, at no pips.
    let good: Item = totals.size ? [...totals.keys()][0] : lastTally.item,
      pips = -1,
      perMinute = 0,
      most = -1;
    for (const [item, n] of totals) {
      const b = best(item);
      const p = pipsFor(profile.pips[TARGET_ROW[item] ?? ''], b.fiveMin);
      if (p > pips || (p === pips && n > most)) {
        good = item;
        pips = p;
        perMinute = b.perMinute;
        most = n;
      }
    }
    if (pips < 0) pips = 0;
    // Hands-free: its last period with any goods.
    const lastPeriod = tallies
      .flatMap((t) => t.periods)
      .filter((p) => p.p === Math.max(...tallies.flatMap((t) => t.periods.map((q) => q.p))));
    let lastMade = 0,
      lastFree = 0;
    for (const p of lastPeriod) {
      for (const c of Object.values(p.made)) lastMade += c ?? 0;
      lastFree += p.free;
    }
    const handsFree = lastMade > 0 && lastFree / lastMade >= FARMS.handsFree;
    // Rates in the light and the dark over the window, from when its run began.
    const begun = Math.max(from, Math.min(...tallies.map((t) => t.begun)));
    let darkSteps = 0,
      allSteps = 0;
    for (let p = begun; p <= cur; p++) {
      const len = p === cur ? now - cur * periodSteps : periodSteps;
      allSteps += len;
      darkSteps += Math.min(len, s.darkSteps[p] ?? 0);
    }
    const lightMin = ((allSteps - darkSteps) * FARMS.period) / periodSteps / 60,
      darkMin = (darkSteps * FARMS.period) / periodSteps / 60;
    const rates: Farm['rates'] = { light: {}, dark: {} };
    for (const t of byPeriod.values()) {
      if (t.p < begun) continue;
      for (const [item, c] of Object.entries(t.made) as [Item, number][]) {
        const d = t.dark[item] ?? 0;
        if (lightMin > 0) rates.light[item] = (rates.light[item] ?? 0) + (c - d) / lightMin;
        if (darkMin > 0) rates.dark[item] = (rates.dark[item] ?? 0) + d / darkMin;
      }
    }
    for (const i of group) if (!byTile.has(i)) byTile.set(i, 0);
    const ordered = [...byTile].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([t]) => t);
    const chest = tallies.map((t) => t.chest).find((c) => c >= 0) ?? -1;
    farms.push({
      tiles: ordered,
      origin: ordered[0],
      good,
      perMinute,
      pips,
      handsFree,
      rates,
      by: lastTally.by,
      chest,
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

/** Events the farms and quests still look at. */
const KEEP_PERIODS = 6;
/** Drops events older than the quests look at, and registry counts older than the window or a hold. */
export function trimEvents(s: LabState, profile: Profile = LAB_PROFILE) {
  const keep = KEEP_PERIODS * periodSteps;
  let n = 0;
  while (n < s.events.length && s.tick - s.events[n].tick > keep) n++;
  if (n) s.events.splice(0, n);
  const hold = steps(profile.hold),
    from = periodOf(s.tick) - Math.max(3, Math.round(profile.pipsWindow / FARMS.period));
  for (const key in s.tally) {
    const t = s.tally[key];
    if (s.tick - t.last > hold) {
      delete s.tally[key];
      continue;
    }
    if (t.periods.length && t.periods[0].p < from) t.periods = t.periods.filter((p) => p.p >= from);
  }
  for (const key in s.darkSteps) if (Number(key) < from) delete s.darkSteps[key];
}
