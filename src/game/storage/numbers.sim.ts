// Every number storage uses (docs/round-nov29/storage.md). Times are seconds; `steps()` turns them into kernel
// steps at 20 a second.
import { STEP } from '../kernel.sim.ts';

export const steps = (seconds: number) => Math.max(1, Math.round(seconds / STEP));

/** A chest's room, counted in goods of any kind. */
export const CHESTS = {
  small: { holds: 40 },
  big: { holds: 400 },
} as const;
export type ChestKind = keyof typeof CHESTS;

export const CHUTE = {
  /** Goods a second one chute takes out of the chest behind it. */
  rate: 2,
  /** Tiles a second a good travels along a chute. */
  speed: 4,
  /** The longest line of chute tiles. */
  longest: 12,
};

export const STOREHOUSE = {
  /** Chests within this many tiles (the square round it) are linked. */
  reach: 6,
};
