import { LIGHT_NONE, SIZE } from '../../src/game/farming-lab/board.sim.ts';
import type { Lab } from '../../src/game/farming-lab/lab.sim.ts';
import { wheelTurns } from '../../src/game/farming-lab/parts.sim.ts';
import type { Actor, Item, Species } from '../../src/game/farming-lab/state.sim.ts';

// What a creature's bubble shows (farming-design section 6): the one thing it lacks while it seeks, and while
// blocked, its own good with a hand or a fence. Read from the rule state only; nothing here changes the lab.

/** The need pictures in the `farm-cues` atlas, in this order. */
export const NEEDS = ['water', 'shade', 'sun', 'light', 'quiet', 'food', 'room'] as const;
export type Need = (typeof NEEDS)[number];

/** The good each creature makes, shown with a hand when it cannot drop it. */
export const OWN_GOOD: Partial<Record<Species, Item>> = {
  mossling: 'moss_fiber',
  thistlehog: 'quill',
  burrower: 'copper',
  fox: 'carrot_seeds',
  bee: 'honey',
  lanternfly: 'glow_dust',
  frog: 'frog_slick',
  rootsnare: 'vine_rope',
  bramble: 'tusk_tip',
  gearling: 'gear_spring',
};

/** A need picture, 'take' for its own good with a hand, or null for no bubble. */
export function bubbleFor(lab: Lab, a: Actor): Need | 'take' | null {
  if (a.kind === 'bramble' || a.kind === 'hobb' || a.kind === 'wren' || a.kind === 'dax') return null;
  if (a.mood === 'blocked') {
    // The Gearling is stopped against a wheel, and a full Rootsnare waits for the light to go.
    if (a.kind === 'gearling') return 'room';
    if (a.kind === 'rootsnare') return 'shade';
    return 'take';
  }
  if (a.mood !== 'seek') return null;
  const { tiles } = lab.s,
    { land } = lab.run;
  switch (a.kind) {
    case 'mossling': {
      // A damp stone in shade it could use means another one holds it: it needs room.
      let damp = false;
      for (let i = 0; i < SIZE; i++) {
        if (tiles[i].surface !== 'stone' || !land.damp[i] || land.water[i]) continue;
        if (land.light[i] === LIGHT_NONE) return 'room';
        damp = true;
      }
      return damp ? 'shade' : 'water';
    }
    case 'thistlehog':
    case 'fox':
    case 'bee':
      return 'food';
    case 'burrower':
      for (let i = 0; i < SIZE; i++) if (tiles[i].plant === 'carrot') return 'shade';
      return 'food';
    case 'lanternfly':
      return 'light';
    case 'frog':
      for (let i = 0; i < SIZE; i++) if (land.water[i] && land.flow[i] < 0) return 'light';
      return 'water';
    case 'gearling':
      for (let i = 0; i < SIZE; i++) if (wheelTurns(lab.run, i)) return null;
      return 'water';
    case 'rootsnare':
      return 'sun';
    default:
      return null;
  }
}
