// Steps every creature and person on the board, each by its own kind's rules, and lets wild ones arrive.
import { mosslingArrivals, stepMossling } from './mossling.sim.ts';
import { stepPerson } from './people.sim.ts';
import { gearlingArrivals, stepGearling } from './gearling.sim.ts';
import { stepThistlehog } from './thistlehog.sim.ts';
import { burrowerArrivals, stepBurrower } from './burrower.sim.ts';
import { stepFox } from './fox.sim.ts';
import { beeArrivals, stepBee } from './bees.sim.ts';
import { flyArrivals, frogArrivals, stepFrog, stepLanternfly } from './light.sim.ts';
import { stepRootsnare } from './rootsnare.sim.ts';
import type { Run } from './state.sim.ts';

export function stepCreatures(r: Run) {
  mosslingArrivals(r);
  gearlingArrivals(r);
  burrowerArrivals(r);
  beeArrivals(r);
  flyArrivals(r);
  frogArrivals(r);
  for (const a of r.s.actors) {
    switch (a.kind) {
      case 'mossling':
        stepMossling(r, a);
        break;
      case 'thistlehog':
        stepThistlehog(r, a);
        break;
      case 'gearling':
        stepGearling(r, a);
        break;
      case 'burrower':
        stepBurrower(r, a);
        break;
      case 'fox':
        stepFox(r, a);
        break;
      case 'bee':
        stepBee(r, a);
        break;
      case 'lanternfly':
        stepLanternfly(r, a);
        break;
      case 'frog':
        stepFrog(r, a);
        break;
      case 'rootsnare':
        stepRootsnare(r, a);
        break;
      case 'dax':
      case 'hobb':
      case 'wren':
        stepPerson(r, a);
        break;
    }
  }
}
