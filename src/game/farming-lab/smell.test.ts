import { describe, expect, test } from 'bun:test';
import { cell } from './board.sim.ts';
import { createLab } from './lab.sim.ts';
import { steps } from './numbers.sim.ts';

describe('the Burrower', () => {
  test('check 17: a lamp within 2 of the V1 carrot keeps the Burrower down; 3 away it comes up with copper', () => {
    const near = createLab('bait', 'V1', (g) => g.part(8, 7, 'lamp'));
    near.step(steps(300));
    expect(near.s.made.copper).toBe(0);
    expect(near.tile(8, 5).plant).toBe('carrot');
    const far = createLab('bait', 'V1', (g) => g.part(8, 8, 'lamp'));
    far.step(steps(60));
    expect(far.s.made.copper).toBe(1);
    expect(far.tile(8, 5).soil).toBe('churned');
  });

  test('a ringed carrot is never eaten; the Burrower comes up round the ring every 8 s', () => {
    const lab = createLab('bait', 'V2');
    lab.step(steps(60));
    expect(lab.tile(8, 5).plant).toBe('carrot');
    expect(lab.s.made.copper).toBeGreaterThanOrEqual(5);
  });
});

describe('churned soil and bees', () => {
  test('check 19: wheat on churned soil gives 3', () => {
    const lab = createLab('wheat', 'V1', (g) => g.set(2, 5, { surface: 'soil', soil: 'churned' }));
    lab.step(steps(13));
    const before = lab.s.bag.wheat;
    expect(lab.stroke({ tool: 'harvest', tiles: [cell(2, 5)] })).toBe('');
    expect(lab.s.bag.wheat - before).toBe(3);
    // Plain soil beside it gives 2.
    expect(lab.stroke({ tool: 'harvest', tiles: [cell(3, 5)] })).toBe('');
    expect(lab.s.bag.wheat - before).toBe(5);
  });

  test('check 19: wheat beside a flower the bees visit ripens at least 15 percent sooner', () => {
    const lab = createLab('bees', 'V2', (g) => {
      g.wheat(12, 5, 0).wheat(12, 7, 0);
    });
    const ripeAt: Record<string, number> = {};
    for (let i = 1; i <= steps(30); i++) {
      lab.step();
      for (const [name, x, z] of [
        ['beside', 12, 5],
        ['apart', 12, 7],
      ] as const)
        if (!(name in ripeAt) && lab.tile(x, z).stage === 3) ripeAt[name] = i;
    }
    expect(ripeAt.apart).toBeGreaterThan(0);
    expect(ripeAt.beside).toBeLessThanOrEqual(0.85 * ripeAt.apart);
  });
});

describe('the fox', () => {
  test('the fox digs a packet at its den mouth and will not dig again while it lies there', () => {
    const lab = createLab('fox', 'V1');
    lab.step(steps(40));
    expect(lab.s.made.carrot_seeds).toBe(1);
    expect(lab.s.actors.find((a) => a.kind === 'fox')!.mood).toBe('blocked');
    lab.stroke({ tool: 'pickup', tiles: [cell(8, 5)] });
    lab.step(steps(20));
    expect(lab.s.made.sunroot_seeds).toBe(1);
  });
});
