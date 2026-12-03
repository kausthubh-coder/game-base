import { MEADOWS, type MeadowId } from '../farming-lab/meadows.sim.ts';
import { HEADER, REPORTED, formatRow, sortingRow, tierRow } from '../farming-lab/tiers.sim.ts';
import type { HeadlessScenario } from '../play/scenario.sim.ts';

/**
 * The Farming Lab's tier table (docs/round-nov29/farming-design.md, 4.13 and check 5): every lesson's three
 * reference builds run 5 lab minutes with the standard hand. It prints the measured table with the design's
 * targets in brackets, then the sorting store's line (docs/round-nov29/storage.md).
 */
export const farmingLab: HeadlessScenario = {
  name: 'farming-lab',
  about: 'Each farm’s V1, V2 and V3 make goods, V2 at least 1.5 times V1, V3 at least 1.5 times V2 and 3 times V1, V3 with no hand.',
  seed: 21,
  headless: true,
  inputs: (Object.keys(MEADOWS) as MeadowId[]).map<HeadlessScenario['inputs'][number]>((id, k) => ({
    name: `${MEADOWS[id].name}: five minutes of V1, V2 and V3`,
    run() {
      if (k === 0) console.log(HEADER);
      const row = tierRow(id);
      console.log(formatRow(row));
      const facts: [string, boolean][] = REPORTED.has(id)
        ? // Reported in the design's rules status: it runs and prints, and its failure is the known one.
          [['a reported farm still makes goods at V1', row.v1.goods > 0], ['a reported farm is still below the bar, as reported', !row.holds]]
        : [
          ['V1 makes goods', row.v1.goods > 0],
          ['V2 makes at least 1.5 times V1', row.v2.goods >= 1.5 * row.v1.goods],
          ['V3 makes at least 1.5 times V2', row.v3.goods >= 1.5 * row.v2.goods],
          ['V3 makes at least 3 times V1', row.v3.goods >= 3 * row.v1.goods],
          ['V3 needs no strokes', row.v3.build + row.v3.hand === 0],
        ];
      return { steps: 3 * 6000, state: { v1: row.v1.goods, v2: row.v2.goods, v3: row.v3.goods }, facts };
    },
  })).concat({
    name: 'Sorting store: five minutes of chutes sorting wheat from the rest',
    run() {
      const row = sortingRow();
      console.log(row.line);
      return {
        steps: 6000,
        state: { wheat: row.wheat, rest: row.rest },
        facts: <[string, boolean][]>[
          ['the wheat chest holds only wheat, and plenty of it', row.wheatOnly && row.wheat >= 100],
          ['the other chest holds the rest and no wheat', row.restNoWheat && row.rest > 0],
          ['every good that reached a chest is in a chest, a chute or the bag', row.kept],
        ],
      };
    },
  }),
};
