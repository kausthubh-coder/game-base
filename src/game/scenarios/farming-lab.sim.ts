import { createLab, type Layout } from '../farming-lab/legacy/lab.sim.ts';
import { STEP } from '../kernel.sim.ts';
import type { HeadlessScenario } from '../play/scenario.sim.ts';

/** Three ordinary layouts run on the kernel clock, with no quest starts or gifts. */
export const farmingLab: HeadlessScenario = {
  name: 'farming-lab',
  about: 'An open shaded bank and an accessible roof produce physical tufts; a downhill inlet delivers repeated tufts to storage.',
  seed: 21,
  headless: true,
  inputs: (['open', 'roofed', 'collector'] as const).map((layout: Layout) => ({
    name: `${layout}: one minute of the editable farm`,
    run() {
      const lab = createLab(layout);
      const steps = Math.round(60 / STEP);
      for (let i = 0; i < steps; i++) lab.step();
      const loose = lab.drops.filter((drop) => drop.item === 'moss_fiber').reduce((sum, drop) => sum + drop.count, 0);
      return {
        steps,
        state: lab.save(),
        facts: [
          ['the habitat produces a real moss tuft', lab.totals.produced.moss_fiber > 0],
          ['nothing is silently collected by hand', lab.totals.hand.moss_fiber === 0],
          ['every produced tuft remains loose or reaches the chest', lab.totals.produced.moss_fiber === loose + lab.totals.chest.moss_fiber],
          [layout === 'collector' ? 'the downhill inlet delivers repeated tufts' : 'the bank keeps one tuft available by hand', layout === 'collector' ? lab.totals.chest.moss_fiber > 1 : loose === 1 && lab.totals.chest.moss_fiber === 0],
        ],
      };
    },
  })),
};
