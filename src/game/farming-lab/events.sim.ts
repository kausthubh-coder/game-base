// The lab's one list of events (section 7): `made` when a good appears, `got` when it reaches a hand, a chest or
// a table, `seen` when the player stood near a creature that gave. Earned goods are also counted in the farm
// registry, by tile and period (farming-campaign.md, 1.8), which outlives the list.
import { FARMS, steps } from './numbers.sim.ts';
import { TARGET_ROW, periodOf } from './farms.sim.ts';
import type { GotBy, Item, LabEvent, Producer, Run } from './state.sim.ts';

/** The registry's count for tile `at` in the period of `tick`, made when first needed. */
function periodAt(r: Run, at: number, tick: number) {
  const t = r.s.tally[at];
  if (!t) return undefined;
  const p = periodOf(tick);
  for (let k = t.periods.length - 1; k >= 0; k--) {
    if (t.periods[k].p === p) return t.periods[k];
    if (t.periods[k].p < p) break;
  }
  return undefined;
}

export function recordMade(
  r: Run,
  item: Item,
  count: number,
  at: number,
  by: Producer,
  earned: boolean,
  also?: Item,
) {
  const s = r.s;
  const id = s.nextId++;
  s.events.push({ kind: 'made', id, tick: s.tick, item, count, at, by, earned });
  s.made[item] += count;
  if (also) s.made[also] += 1;
  if (s.watch >= 0 && r.g.within(s.watch, at, FARMS.seen)) s.events.push({ kind: 'seen', tick: s.tick, at, by });
  if (earned && r.profile.pips[TARGET_ROW[item] ?? '']) tally(r, at, item, count, by, r.land.night);
  return id;
}

/**
 * Counts earned goods in the registry. A gap of one hold since the tile's last good starts a new run, unless a
 * tile of the same farm, within the join, is still in one: then it joins that run, so a farm whose goods move
 * from stone to stone stays one run.
 */
export function tally(r: Run, at: number, item: Item, count: number, by: Producer, dark: boolean, tick = r.s.tick) {
  const hold = steps(r.profile.hold);
  let t = r.s.tally[at];
  if (!t || tick - t.last > hold) {
    let begun = periodOf(tick);
    for (const key in r.s.tally) {
      const o = r.s.tally[key];
      if (tick - o.last <= hold && r.g.within(Number(key), at, FARMS.join)) begun = Math.min(begun, o.begun);
    }
    t = r.s.tally[at] = { last: tick, begun, item, by, chest: t?.chest ?? -1, periods: [] };
  }
  t.last = Math.max(t.last, tick);
  t.item = item;
  t.by = by;
  let p = periodAt(r, at, tick);
  if (!p) {
    p = { p: periodOf(tick), made: {}, dark: {}, free: 0 };
    t.periods.push(p);
    t.periods.sort((a, b) => a.p - b.p);
  }
  p.made[item] = (p.made[item] ?? 0) + count;
  if (dark) p.dark[item] = (p.dark[item] ?? 0) + count;
}

export function recordGot(
  r: Run,
  made: number,
  item: Item,
  count: number,
  by: GotBy,
  at: number,
  also?: Item,
) {
  const s = r.s;
  s.events.push({ kind: 'got', tick: s.tick, made, item, count, by, at });
  s.got[item] += count;
  if (also) s.got[also] += 1;
  if (by === 'hand') return;
  // A good that reached a chest or table with no hand counts toward its farm being hands-free.
  const e = madeEvent(s.events, made);
  if (!e || !e.earned) return;
  const p = periodAt(r, e.at, e.tick);
  if (p) p.free += count;
  if (s.tally[e.at]) s.tally[e.at].chest = at;
}

type Made = Extract<LabEvent, { kind: 'made' }>;
/** The `made` event with this id, if it is still in the list. Ids grow with the list, so search from the end. */
function madeEvent(events: readonly LabEvent[], id: number): Made | undefined {
  for (let k = events.length - 1; k >= 0; k--) {
    const e = events[k];
    if (e.kind === 'made' && e.id === id) return e;
    if (e.kind === 'made' && e.id < id) return undefined;
  }
  return undefined;
}
