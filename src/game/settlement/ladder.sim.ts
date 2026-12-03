// The Heartstone's ladder (docs/round-nov29/farming-campaign.md 3.1): what has to be alive on the land for each
// step, worked out from a few facts the settlement gathers. Steps 1 to 5 come from what lives on the land, and
// each needs the one below it. The sixth comes when the Stag is free. The Order's pump, while it runs, holds the
// stone a step down.
//
// The numbers keep the Custodian's recorded lines true ("Three farms living", "Six farms. Goods walking on their
// own."), with the pips the land counts beside them.

import type { HeartNextView } from '../api.sim.ts';
import { HEART_LADDER } from '../content/people.ts';

/** What the settlement knows about the land, each a count or a yes. */
export interface HeartFacts {
  /** The first night's stone has been touched. Before that it is dormant. */
  seen: boolean;
  /** Soil the player wetted that the untouched land keeps dry (`farm.soil.earned`). */
  water: boolean;
  fire: boolean;
  kitchen: boolean;
  /** Beds under a roof. */
  beds: number;
  /** Farms the land counts as living. */
  living: number;
  /** Their pips, added up. */
  pips: number;
  settlers: number;
  /** Settlers with every need met. */
  met: number;
  wheel: boolean;
  /** The wheat field's pips, read by the day. */
  wheat: number;
  households: number;
  /** Living farms whose goods reach a chest with no hand. */
  handsFree: number;
  hearts: number;
  stag: boolean;
  pump: boolean;
}

export const NO_FACTS: HeartFacts = {
  seen: false, water: false, fire: false, kitchen: false, beds: 0, living: 0, pips: 0, settlers: 0, met: 0, wheel: false,
  wheat: 0, households: 0, handsFree: 0, hearts: 0, stag: false, pump: false,
};

/** What each step asks for, in numbers (3.1). */
export const LADDER = {
  2: { beds: 3, living: 1 },
  3: { living: 3, pips: 4 },
  4: { wheat: 2 },
  5: { households: 3, living: 6, pips: 12, handsFree: 2, hearts: 60 },
} as const;

type Part = { label: string; have: number; need: number };
const yes = (label: string, held: boolean): Part => ({ label, have: held ? 1 : 0, need: 1 });
const count = (label: string, have: number, need: number): Part => ({ label, have: Math.min(have, need), need });

/** What a step asks for, each part with how much of it holds. */
export function partsOf(level: number, f: HeartFacts): Part[] {
  switch (level) {
    case 1: return [yes('Water in a field', f.water), yes('A fire', f.fire)];
    case 2: return [yes('A kitchen', f.kitchen), count('Beds under a roof', f.beds, LADDER[2].beds), count('A living farm', f.living, LADDER[2].living)];
    case 3: return [count('Living farms', f.living, LADDER[3].living), count('Pips', f.pips, LADDER[3].pips), yes('Everyone\'s needs met', f.settlers > 0 && f.met === f.settlers)];
    case 4: return [yes('A wheel turning', f.wheel), count('Wheat pips', f.wheat, LADDER[4].wheat)];
    case 5: {
      const n = LADDER[5];
      return [
        count('Households', f.households, n.households), count('Living farms', f.living, n.living), count('Pips', f.pips, n.pips),
        count('Hands-free farms', f.handsFree, n.handsFree), count('Hearts', f.hearts, n.hearts),
      ];
    }
    case 6: return [yes('The god of the land set free', f.stag)];
    default: return [];
  }
}

const holds = (level: number, f: HeartFacts): boolean => partsOf(level, f).every((p) => p.have >= p.need);

/** The level the land itself has reached, before the pump. */
export function landLevel(f: HeartFacts): number {
  if (!f.seen) return 0;
  if (f.stag) return 6;
  let level = 0;
  while (level < 5 && holds(level + 1, f)) level++;
  return level;
}

/** The level the stone reads: the land's, one lower while the pump runs. */
export function heartLevel(f: HeartFacts): number {
  const land = landLevel(f);
  return f.pump ? Math.max(0, land - 1) : land;
}

/** What the next step asks for, or null at the top. */
export function nextStep(f: HeartFacts): HeartNextView | null {
  const level = landLevel(f) + 1;
  if (!f.seen || level > 6) return null;
  const step = HEART_LADDER[level - 1];
  return { level, reach: step.reach, parts: partsOf(level, f), pump: f.pump };
}
