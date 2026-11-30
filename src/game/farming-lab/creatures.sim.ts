// Steps every creature and person on the board, each by its own kind's rules, and lets wild ones arrive.
import { mosslingArrivals, stepMossling } from './mossling.sim.ts';
import { stepPerson } from './people.sim.ts';
import type { Run } from './state.sim.ts';

export function stepCreatures(r: Run) {
  mosslingArrivals(r);
  for (const a of r.s.actors) {
    switch (a.kind) {
      case 'mossling':
        stepMossling(r, a);
        break;
      case 'dax':
      case 'hobb':
      case 'wren':
        stepPerson(r, a);
        break;
    }
  }
}
