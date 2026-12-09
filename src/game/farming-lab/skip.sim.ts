// Skipped time (farming-campaign.md, 1.6): a sleep or a wait replays no steps. Each hands-free farm is paid its
// counted rate for the skipped light and dark, straight into the chest that takes its goods, up to the chest's
// room. A farm that waits on a hand is paid nothing. Crops gain the skipped sunlit seconds in one sum. Creatures
// carry on from where they stood.
import { isChest } from './board.sim.ts';
import { rootGrown } from './crops.sim.ts';
import { findFarms, periodOf } from './farms.sim.ts';
import { BEE, BRAMBLE, FARMS, FOX, THISTLEHOG, WHEAT, steps } from './numbers.sim.ts';
import { refresh, type Item, type PeriodTally, type Run } from './state.sim.ts';

export interface Paid {
  origin: number;
  chest: number;
  item: Item;
  count: number;
}

/** Splits `n` over the periods of steps `from` (exclusive) to `to` (inclusive), by the steps of each inside. */
function spread(from: number, to: number, n: number) {
  const out: [number, number][] = [];
  const all = to - from;
  if (all <= 0 || n <= 0) return out;
  const per = steps(FARMS.period);
  let cum = 0,
    given = 0;
  for (let p = periodOf(from + 1); p <= periodOf(to); p++) {
    cum += Math.min(to, (p + 1) * per - 1) - Math.max(from + 1, p * per) + 1;
    const upto = Math.round((n * cum) / all);
    if (upto > given) out.push([p, upto - given]);
    given = upto;
  }
  return out;
}

export function skip(r: Run, lightSeconds: number, darkSeconds: number): Paid[] {
  const s = r.s;
  const light = Math.max(0, lightSeconds),
    dark = Math.max(0, darkSeconds);
  const from = s.tick,
    to = from + steps(light + dark);
  if (to <= from) return [];
  if (r.dirty) refresh(r);
  const farms = findFarms(s, r.profile, r.g);
  s.tick = to;
  // The night of the skipped time, spread evenly over its periods.
  for (const [p, n] of spread(from, to, steps(dark))) s.darkSteps[p] = (s.darkSteps[p] ?? 0) + n;
  const paid: Paid[] = [];
  for (const f of farms) {
    if (!f.handsFree || f.chest < 0) continue;
    const part = s.tiles[f.chest].part;
    if (!isChest(part) && part !== 'table') continue;
    const items = new Set([...Object.keys(f.rates.light), ...Object.keys(f.rates.dark)] as Item[]);
    for (const item of items) {
      const inLight = ((f.rates.light[item] ?? 0) * light) / 60,
        inDark = ((f.rates.dark[item] ?? 0) * dark) / 60;
      const count = Math.min(Math.round(inLight + inDark), Math.max(0, r.chests.room(r, f.chest, item)));
      if (count <= 0) continue;
      // One made and one got event for each farm and good, and the registry counts it over the skipped periods,
      // so its pips hold through the night.
      const id = s.nextId++;
      s.events.push({ kind: 'made', id, tick: to, item, count, at: f.origin, by: f.by as never, earned: true });
      s.made[item] += count;
      r.chests.put(r, f.chest, item, count);
      s.events.push({ kind: 'got', tick: to, made: id, item, count, by: 'chest', at: f.chest });
      s.got[item] += count;
      const t = (s.tally[f.origin] ??= { last: to, begun: periodOf(from), item, by: f.by as never, chest: f.chest, periods: [] });
      t.last = to;
      t.item = item;
      t.chest = f.chest;
      const darkShare = inLight + inDark > 0 ? inDark / (inLight + inDark) : 0;
      for (const [p, n] of spread(from, to, count)) {
        let into = t.periods.find((q) => q.p === p);
        if (!into) {
          into = { p, made: {}, dark: {}, free: 0 } satisfies PeriodTally;
          t.periods.push(into);
        }
        into.made[item] = (into.made[item] ?? 0) + n;
        into.dark[item] = (into.dark[item] ?? 0) + Math.round(n * darkShare);
        into.free += n;
      }
      t.periods.sort((a, b) => a.p - b.p);
      paid.push({ origin: f.origin, chest: f.chest, item, count });
    }
  }
  growThrough(r, steps(light), to - from);
  r.dirty = true;
  refresh(r);
  return paid;
}

/** Plants carry on through skipped time: crops gain the sunlit steps, thistles regrow, nectar refills. */
function growThrough(r: Run, sunSteps: number, allSteps: number) {
  const { s, land } = r;
  const sownStep = steps(WHEAT.stepTime) * r.cropScale,
    stubbleStep = steps(WHEAT.stubbleRegrow / WHEAT.stages) * r.cropScale;
  for (const i of land.busy) {
    const t = s.tiles[i];
    // Sun by day: not shaded, whatever the hour of the skip.
    const sunlit = land.damp[i] === 1 && !land.water[i] && !land.shade[i];
    switch (t.plant) {
      case 'wheat': {
        if (t.stage >= WHEAT.stages || !sunlit) break;
        const need = t.sown ? sownStep : stubbleStep;
        t.grow += sunSteps;
        while (t.stage < WHEAT.stages && t.grow >= need) {
          t.stage++;
          t.grow -= need;
        }
        break;
      }
      case 'carrot':
        if (t.stage === 0 && r.profile.rootSteps > 0 && sunlit && (t.grow += sunSteps) >= rootGrown(r))
          Object.assign(t, { stage: 1, grow: 0 });
        break;
      case 'thistle':
        t.timer = Math.max(0, t.timer - allSteps);
        if (t.stage === 0 && (t.grow += allSteps) >= steps(THISTLEHOG.thistleRegrow)) Object.assign(t, { stage: 1, grow: 0 });
        break;
      case 'hedge':
        if (t.stage === 0 && sunlit && (t.grow += sunSteps) >= steps(FOX.hedgeRegrow))
          Object.assign(t, { stage: 1, grow: 0 });
        break;
      case 'flower':
        t.timer = Math.max(0, t.timer - Math.min(allSteps, steps(BEE.flowerRefill)));
        break;
      case 'none':
        if (t.soil === 'churned' && t.part === 'none' && (t.churnAge += allSteps) >= steps(BRAMBLE.grassOver))
          Object.assign(t, { surface: 'grass', soil: 'plain', churnAge: 0 });
        break;
    }
    // Gates and hatches pulled before the skip have long shut or opened again.
    if ((t.part === 'gate' || t.cover === 'hatch') && t.timer > 0) t.timer = 0;
  }
}
