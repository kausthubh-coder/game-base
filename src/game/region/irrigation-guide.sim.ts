import type { Game } from '../api.sim.ts';
import { ARRIVAL_IRRIGATION } from '../content/region.ts';

/**
 * The guide shows while the ditch is the open step of "Ground nobody wanted". It reads the quest's own step, which
 * moves on only when the farms system counts earned damp soil (`farm.soil.earned`). It never fills holes or
 * advances the quest.
 */
export function irrigationGuide(flags: Game['flags']): typeof ARRIVAL_IRRIGATION | null {
  return flags.is('quest.ground.started') && !flags.is('quest.ground.done') && flags.get('quest.ground.step') === 'ditch'
    ? ARRIVAL_IRRIGATION : null;
}
