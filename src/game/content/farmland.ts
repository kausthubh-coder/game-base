// The land: the one board of tiles over the homestead on which the Farming Lab's rules run in the campaign
// (docs/round-nov29/farming-campaign.md 1.1). Data only. A tile is one block column; x and z are world columns,
// both ends included.
import type { Species } from '../farming-lab/state.sim.ts';
import { FARM_PLAN } from './region.ts';

export interface LandBounds {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/**
 * The whole homestead: the grant, the pond and its rocks, the arrival field, the camp and the dead garden. 128 by
 * 48 tiles, 6,144 in all.
 */
export const FARMLAND: LandBounds = { x0: -96, z0: -256, x1: 31, z1: -209 };

/**
 * A small cut of the land, 16 by 12: the pond, its rocks, the day-one trench's line and the west end of the arrival
 * field. For quick tests of one farm.
 */
export const FARMLAND_CUT: LandBounds = { x0: 4, z0: -235, x1: 19, z1: -224 };

/** Crop times on the land are the lab's times 50 (1.4): wheat sown at dawn is ripe by dusk. */
export const LAND_CROP_SCALE = 50;

const at = ([x, z]: readonly [number, number]) => ({ x, z });
const middle = (tiles: readonly (readonly [number, number])[]) => at(tiles[Math.floor(tiles.length / 2)]);

/** Where each wild creature comes onto the land from (1.9), as world columns: the land's plan (`FARM_PLAN`). */
export const LAND_SPAWNS: Partial<Record<Species, { x: number; z: number }>> = {
  mossling: at(FARM_PLAN.comeFrom.mossling),
  burrower: at(FARM_PLAN.comeFrom.burrower),
  gearling: at(FARM_PLAN.comeFrom.gearling),
  /** Frogs and lanternflies live in the pond's reeds. */
  frog: at(FARM_PLAN.reeds[0]),
  lanternfly: at(FARM_PLAN.reeds[0]),
};

/**
 * Where each calmed creature lives on the land once its fight is won (1.9), from the land's plan: the thistlehog by
 * its west thistle patch, the fox at its den's mouth, the Rootsnare in its bed. Wren's yard is not in the plan yet,
 * so Wren and Bramble have a proposed spot east of the arrival field.
 */
export const LAND_HOMES: Partial<Record<Species, { x: number; z: number }>> = {
  thistlehog: middle(FARM_PLAN.thistles.west),
  fox: at(FARM_PLAN.den.mouth),
  rootsnare: middle(FARM_PLAN.rootsnare.bed),
  bramble: { x: 20, z: -240 },
  wren: { x: 22, z: -240 },
};
/** The fox's den, its home tile. */
export const FOX_DEN = at(FARM_PLAN.den.at);

/** Seconds of game time in a day, and the dark part of it (1.4): dusk 0.73 to dawn 0.23. */
export const LAND_NIGHT = { dusk: 0.73, dawn: 0.23 } as const;
export const isDark = (timeOfDay: number): boolean => timeOfDay >= LAND_NIGHT.dusk || timeOfDay < LAND_NIGHT.dawn;

/** Within this many blocks the player picks up a loose good by walking over it (1.3). */
export const PICKUP_REACH = 1.1;
