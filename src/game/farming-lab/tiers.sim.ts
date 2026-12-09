// The tier table of section 4.13, measured: each reference build runs 5 lab minutes with the standard hand,
// and counts the farm's good in the bag, a chest or a table.
import { createHand } from './hand.sim.ts';
import { cell } from './board.sim.ts';
import { createLab } from './lab.sim.ts';
import { MEADOWS, type MeadowId, type Tier } from './meadows.sim.ts';
import { HAND, TARGETS, steps } from './numbers.sim.ts';

export interface Measure {
  meadow: MeadowId;
  tier: Tier;
  goods: number;
  /** Strokes the build itself took (V1 only), and strokes the hand spent. */
  build: number;
  hand: number;
}

/** Goods of the farm's kind that reached a hand, a chest or a table. Seed packets count both kinds. */
export function counted(id: MeadowId, got: Record<string, number>) {
  const good = MEADOWS[id].good;
  return good === 'carrot_seeds' ? got.carrot_seeds + got.sunroot_seeds : got[good];
}

export function measure(id: MeadowId, tier: Tier, seconds = HAND.run): Measure {
  const lab = createLab(id, tier);
  const build = lab.s.strokes;
  const hand = createHand(lab, tier, MEADOWS[id].good);
  const every = steps(HAND.visitEvery);
  for (let i = 1; i <= steps(seconds); i++) {
    lab.step();
    if (i % every === 0) hand.visit();
  }
  return { meadow: id, tier, goods: counted(id, lab.s.got), build, hand: hand.strokes };
}

/**
 * Farms whose tier ratio numbers alone cannot reach: stopped and reported, not rescued with a new rule (the
 * design's stop rule, section 8). The reasons are in the rules status of docs/round-nov29/farming-design.md.
 */
export const REPORTED: ReadonlySet<MeadowId> = new Set<MeadowId>([]);

export interface Row {
  meadow: MeadowId;
  name: string;
  v1: Measure;
  v2: Measure;
  v3: Measure;
  /** Check 5: V1 above 0, V2 at least 1.5 x V1, V3 at least 1.5 x V2 and 3 x V1, V3 with no strokes. */
  holds: boolean;
}
export function tierRow(id: MeadowId): Row {
  const [v1, v2, v3] = (['V1', 'V2', 'V3'] as const).map((t) => measure(id, t));
  const holds =
    v1.goods > 0 &&
    v2.goods >= 1.5 * v1.goods &&
    v3.goods >= 1.5 * v2.goods &&
    v3.goods >= 3 * v1.goods &&
    v3.build + v3.hand === 0;
  return { meadow: id, name: MEADOWS[id].name, v1, v2, v3, holds };
}

export function formatRow(row: Row) {
  const target = TARGETS[row.meadow];
  const cell = (m: Measure, k: number) => `${String(m.goods).padStart(4)} (${String(target[k]).padStart(3)})`;
  const ratio = (a: number, b: number) => (b ? (a / b).toFixed(1) : '-').padStart(5);
  const verdict = row.holds ? 'holds' : REPORTED.has(row.meadow) ? 'FAILS (reported)' : 'FAILS';
  return `${row.name.padEnd(18)} ${MEADOWS[row.meadow].good.padEnd(13)} ${cell(row.v1, 0)} ${cell(row.v2, 1)} ${cell(row.v3, 2)} ${ratio(row.v2.goods, row.v1.goods)} ${ratio(row.v3.goods, row.v2.goods)} ${verdict}`;
}
export const HEADER = `${'Farm'.padEnd(18)} ${'Good'.padEnd(13)} ${'V1 (target)'.padEnd(10)} ${'V2 (target)'.padEnd(10)} ${'V3 (target)'.padEnd(10)} V2/V1 V3/V2 ratio`;

/**
 * The sorting store (docs/round-nov29/storage.md): 5 lab minutes of Bramble's furrow at V3, its collector chest
 * emptied by an Only wheat chute into a big chest and an Everything else chute into a small one.
 */
export function sortingRow(seconds = HAND.run) {
  const lab = createLab('sorting');
  lab.step(steps(seconds));
  const at = (x: number, z: number) => lab.s.stores[cell(x, z)]?.stacks ?? [];
  const grain = at(14, 4),
    rest = at(14, 8);
  const sum = (stacks: { count: number }[]) => stacks.reduce((n, s) => n + s.count, 0);
  let held = sum(at(12, 6)) + sum(grain) + sum(rest);
  for (const c of Object.values(lab.s.chutes)) held += c.carrying.length;
  for (const k in lab.s.bag) held += lab.s.bag[k as keyof typeof lab.s.bag];
  const wheat = sum(grain.filter((s) => s.good === 'wheat')),
    others = sum(rest);
  const row = {
    wheat,
    rest: others,
    wheatOnly: grain.every((s) => s.good === 'wheat'),
    restNoWheat: rest.every((s) => s.good !== 'wheat'),
    // Every good that reached a chest or the bag since the start, against where they are now.
    kept: held === Object.values(lab.s.got).reduce((n, k) => n + k, 0),
  };
  const what = rest.map((s) => `${s.count} ${s.good}`).join(', ') || 'nothing';
  const verdict = row.wheatOnly && row.restNoWheat && row.kept && wheat >= 100 && others > 0 ? 'sorted' : 'FAILS';
  return { ...row, line: `${'Sorting store'.padEnd(18)} ${'wheat | rest'.padEnd(13)} ${String(wheat).padStart(4)} wheat in the big chest, ${what} in the other ${verdict}` };
}
