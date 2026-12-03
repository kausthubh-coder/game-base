// The land: the one board of tiles over the homestead on which the Farming Lab's rules run in the campaign
// (docs/round-nov29/farming-campaign.md 1.1). Data only. A tile is one block column; x and z are world columns,
// both ends included.
import type { Species } from '../farming-lab/state.sim.ts';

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

/** Where each wild creature comes onto the land from (1.9), as world columns. */
export const LAND_SPAWNS: Partial<Record<Species, { x: number; z: number }>> = {
  /** The pond's edge, south of the pool. */
  mossling: { x: 8, z: -228 },
  /** The wood's edge, west of the rocks. */
  burrower: { x: 4, z: -226 },
  /** The hill north of the pond. */
  gearling: { x: 10, z: -235 },
};

/**
 * Where each calmed creature lives on the land once its fight is won (1.9). Proposals: slice S3's land plan names
 * these places (the thistle patch, the fox's den in the dead garden, the Rootsnare's bed, Wren's yard), and this
 * table follows it. A home off the land's current bounds waits until the land covers it.
 */
export const LAND_HOMES: Partial<Record<Species, { x: number; z: number }>> = {
  thistlehog: { x: -12, z: -230 },
  fox: { x: -79, z: -226 },
  rootsnare: { x: -40, z: -214 },
  bramble: { x: 20, z: -240 },
  wren: { x: 22, z: -240 },
};

/** Seconds of game time in a day, and the dark part of it (1.4): dusk 0.73 to dawn 0.23. */
export const LAND_NIGHT = { dusk: 0.73, dawn: 0.23 } as const;
export const isDark = (timeOfDay: number): boolean => timeOfDay >= LAND_NIGHT.dusk || timeOfDay < LAND_NIGHT.dawn;

/** Within this many blocks the player picks up a loose good by walking over it (1.3). */
export const PICKUP_REACH = 1.1;
