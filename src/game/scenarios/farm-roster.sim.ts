import { createLab } from '../farming-lab/legacy/lab.sim.ts';
import { LESSONS, type Lesson } from '../farming-lab/legacy/meadows.sim.ts';
import type { HeadlessScenario } from '../play/scenario.sim.ts';

export const farmRoster: HeadlessScenario = {
  name: 'farm-roster',
  about: 'Build the missing cause in each farming lesson and recover its goods.',
  seed: 21,
  headless: true,
  inputs: (Object.keys(LESSONS) as Lesson[]).map((key) => ({
    name: LESSONS[key].name,
    run() {
      const lab = createLab(key),
        l = LESSONS[key];
      for (let i = 0; i < 300; i++) lab.step();
      const before = lab.totals.produced[l.item];
      lab.use(l.tool, l.x, l.z);
      for (let i = 0; i < 600; i++) lab.step();
      const found = lab.drops.find((d) => d.item === l.item);
      if (found) lab.use('gather', found.x, found.z);
      return {
        steps: 900,
        state: lab.save(),
        facts: [
          ['the unfinished setup produces none of the target good', before === 0],
          [
            'a creature or crop actually produced the good',
            lab.events.some((e) => e.kind === 'produced' && e.item === l.item),
          ],
          [
            'the good reaches a hand or collector',
            lab.totals.hand[l.item] + lab.totals.chest[l.item] > 0,
          ],
        ],
      };
    },
  })),
};
