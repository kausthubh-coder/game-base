// What the quest system reads from the farms system's land: the lens on one tile and the loose goods
// (docs/round-nov29/farming-campaign.md 5.1). The farms system owns the types in api.sim.ts (`LandTile`, `LandGood`);
// the quests read the fields picked here, and the quest tests drive a fake of them.

import type { Game, LandGood as ApiLandGood, LandTile as ApiLandTile } from '../api.sim.ts';

/** One tile of the land through the lens: the fields of the contract's `LandTile` that the quests read. */
export type LandTile = Pick<ApiLandTile, 'water' | 'light' | 'surface' | 'moss'>;

/** A loose good on the land: the fields of the contract's `LandGood` that the quests read. x and z are world columns. */
export type LandGood = Pick<ApiLandGood, 'item' | 'x' | 'z' | 'state'>;

export interface Land {
  /** True when the column is on the land. */
  inside(x: number, z: number): boolean;
  /** The lens on a column, or null off the land. */
  tile(x: number, z: number): LandTile | null;
  goods(): readonly LandGood[];
}

/** The farms system's land, or null while the farms system has none (before the land is merged, or in a test without it). */
export function landOf(game: Game): Land | null {
  const farms = game.systems.farms as unknown as Partial<Land> | undefined;
  if (!farms || typeof farms.inside !== 'function' || typeof farms.tile !== 'function' || typeof farms.goods !== 'function') return null;
  return farms as Land;
}
