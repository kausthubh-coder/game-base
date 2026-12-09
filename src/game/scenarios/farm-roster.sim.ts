import { createHand } from '../farming-lab/hand.sim.ts';
import { createLab } from '../farming-lab/lab.sim.ts';
import { MEADOWS, type MeadowId } from '../farming-lab/meadows.sim.ts';
import { DIAL, steps } from '../farming-lab/numbers.sim.ts';
import { counted } from '../farming-lab/tiers.sim.ts';
import type { HeadlessScenario } from '../play/scenario.sim.ts';

/**
 * Check 3 of docs/round-nov29/farming-design.md for every lesson: the first farm is at most two strokes from the
 * unbuilt meadow, its creature or crop answers within 30 s (the Rootsnare by the first nightfall), and a hand
 * gets the good. The unbuilt meadow makes none.
 */
export const farmRoster: HeadlessScenario = {
  name: 'farm-roster',
  about: 'Each lesson’s first farm is two strokes away, answers within 30 s, and its good reaches a hand.',
  seed: 21,
  headless: true,
  inputs: (Object.keys(MEADOWS) as MeadowId[]).map((id) => ({
    name: MEADOWS[id].name,
    run() {
      const limit = id === 'rootsnare' ? DIAL.cycleDay + 1 : 30;
      const bare = createLab(id);
      bare.step(steps(limit));
      const lab = createLab(id, 'V1');
      const strokes = lab.s.strokes;
      let answered = false;
      for (let i = 0; i < steps(limit) && !answered; i++) {
        lab.step();
        answered = counted(id, lab.s.made) > 0 || lab.s.tiles.some((t, k) => t.plant === 'wheat' && t.stage === 3 && lab.run.pristine.tiles[k].plant !== 'wheat');
      }
      const hand = createHand(lab, 'V1', MEADOWS[id].good);
      for (let i = 1; i <= steps(120); i++) {
        lab.step();
        if (i % steps(60) === 0) hand.visit();
      }
      return {
        steps: lab.s.tick,
        state: lab.save(),
        facts: [
          ['the unbuilt meadow makes none of the good', counted(id, bare.s.made) === 0],
          ['the first farm takes 1 or 2 strokes', strokes >= 1 && strokes <= 2],
          ['a creature gives or a crop stands ripe in time', answered],
          ['the good reaches a hand or a chest', counted(id, lab.s.got) > 0],
        ],
      };
    },
  })),
};
