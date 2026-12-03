// What the quest system reads from the farms system's land: the lens on one tile and the loose goods
// (docs/round-nov29/farming-campaign.md 5.1). The farms system owns the contract in api.sim.ts (slice S2, commit
// d28edb99: `FarmsApi.inside`, `tile`, `goods`, `LandTile`, `LandGood`). Until it is merged here, these are the
// parts of it the quests read, with its names and fields; the quest tests drive a fake of them. Once it is merged,
// import `LandTile` and `LandGood` from api.sim.ts instead: nothing else in this folder names them.

import type { Game, ItemId } from '../api.sim.ts';

/** One tile of the land through the lens: the fields of the contract's `LandTile` that the quests read. */
export interface LandTile {
  water: 'dry' | 'damp' | 'wet';
  light: 'sun' | 'lamp' | 'none';
  surface: 'grass' | 'soil' | 'stone' | 'ditch' | 'spring';
  /** 0 bare to 1 full. */
  moss: number;
}

/** A loose good on the land: the fields of the contract's `LandGood` that the quests read. x and z are world columns. */
export interface LandGood {
  item: ItemId;
  x: number;
  z: number;
  state: 'resting' | 'rolling' | 'floating' | 'queued' | 'held';
}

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
