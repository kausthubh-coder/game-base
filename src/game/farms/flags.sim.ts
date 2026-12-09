// The names of the flags the farms system keeps (docs/round-nov29/farming-campaign.md 2.1), one place to spell
// them. Quest steps read them as data; `FarmFlag` in api.sim.ts is their type.
import type { FarmId, ItemId } from '../content/ids.ts';
import type { FarmFlag } from '../api.sim.ts';

export const FARM_FLAG = {
  /** Count of earned goods of this farm's kind that were made. */
  made: (id: FarmId): FarmFlag => `farm.${id}.made`,
  /** Count of those that then reached the bag or a chest. */
  got: (id: FarmId): FarmFlag => `farm.${id}.got`,
  /** True from the first `got`. */
  built: (id: FarmId): FarmFlag => `farm.${id}.built`,
  /** The best living farm of this kind: living, and its pips. */
  living: (id: FarmId): FarmFlag => `farm.${id}.living`,
  pips: (id: FarmId): FarmFlag => `farm.${id}.pips`,
  /** The player stood within 6 tiles when a creature of this kind gave, earned or not. */
  seen: (creature: string): FarmFlag => `farm.seen.${creature}`,
  /** Living farms, their pips added up, and how many are hands-free. */
  allLiving: 'farm.living' as FarmFlag,
  allPips: 'farm.pips' as FarmFlag,
  handsFree: 'farm.handsfree' as FarmFlag,
  /** True once one farm has been hands-free for a whole game day. */
  handsFreeDay: 'farm.handsfree.day' as FarmFlag,
  /** Count of soil tiles damp now that are dry on the untouched land. */
  soilEarned: 'farm.soil.earned' as FarmFlag,
  /** A wheel is turning. */
  wheel: 'farm.wheel' as FarmFlag,
  /** Count of tiles Bramble has churned. */
  churned: 'farm.churned' as FarmFlag,
  /** Lamps standing on the land. */
  lamps: 'farm.lamps' as FarmFlag,
  /** Count of crops an arm has cut. */
  armCut: 'farm.arm.cut' as FarmFlag,
  /** The player has made this at a bench. Set by the quests system, not here. */
  crafted: (item: ItemId): FarmFlag => `crafted.${item}`,
} as const;
