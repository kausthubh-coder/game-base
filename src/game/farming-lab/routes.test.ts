import { describe, expect, test } from 'bun:test';
import { cell } from './board.sim.ts';
import { createLab } from './lab.sim.ts';
import { steps } from './numbers.sim.ts';

describe('the Gearling', () => {
  test('check 8: a lap under 6 rolled tiles makes at most 1 spring for each Gearling', () => {
    const lab = createLab('gearling', 'none', (g) => {
      g.part(5, 9, 'wheel').ditch(8, 9, 11, 9, -1).set(12, 9, { part: 'chest', face: 2, h: -1, surface: 'grass' });
      g.set(13, 9, { surface: 'grass' }).set(14, 9, { surface: 'grass' });
      g.raise(9, 8, 10, 8, 1).set(8, 8, { surface: 'stone' }).part(7, 8, 'fence').part(11, 10, 'fence');
    });
    lab.step(steps(300));
    const gearlings = lab.s.actors.filter((a) => a.kind === 'gearling').length;
    expect(gearlings).toBeGreaterThan(0);
    expect(lab.s.made.gear_spring).toBeGreaterThan(0);
    expect(lab.s.made.gear_spring).toBeLessThanOrEqual(gearlings);
    // The full lap, six tiles rolled each time round, makes many.
    const full = createLab('gearling', 'V3');
    full.step(steps(300));
    expect(full.s.made.gear_spring).toBeGreaterThan(10 * gearlings);
  });

  test('a Gearling that reaches the wheel jams it until a hand shoves it into the stream', () => {
    const lab = createLab('gearling', 'V1');
    lab.step(steps(30));
    const g = lab.s.actors.find((a) => a.kind === 'gearling')!;
    expect(g.mood).toBe('blocked');
    expect(g.at).toBe(cell(5, 9));
    expect(lab.s.made.gear_spring).toBe(1);
    expect(lab.stroke({ tool: 'shove', tiles: [g.at], face: 0 })).toBe('');
    lab.step(steps(2));
    expect(g.mood).not.toBe('blocked');
  });
});

describe('the Thistlehog', () => {
  test('check 9: ten posts round one thistle patch make no more than 3 quills for each thistle eaten', () => {
    // The patch sits on a bank above a ditch to a chest, so every quill rolls away and frees the spot.
    const lab = createLab('thistle', 'none', (g) => {
      g.set(2, 4, { plant: 'none', surface: 'grass' }).plant(3, 5, 'thistle');
      g.ditch(1, 6, 10, 6, -1).set(11, 6, { part: 'chest', face: 2, h: -1 });
      const ring = [
        [0, 4],
        [1, 4],
        [2, 4],
        [3, 4],
        [4, 4],
        [5, 4],
        [0, 5],
        [1, 5],
        [4, 5],
        [5, 5],
      ];
      for (const [x, z] of ring) g.part(x, z, 'post');
    });
    const hand = () => {
      for (const good of [...lab.s.goods]) lab.stroke({ tool: 'pickup', tiles: [good.at] });
    };
    for (let k = 0; k < 30; k++) {
      lab.step(steps(10));
      hand();
    }
    const eaten = lab.s.clocks.thistlesEaten ?? 0;
    expect(eaten).toBeGreaterThan(3);
    expect(lab.s.made.quill).toBeGreaterThan(0);
    expect(lab.s.made.quill).toBeLessThanOrEqual(3 * eaten);
  });

  test('a clack sends the hog bolting down the lane, shedding at every post', () => {
    const lab = createLab('thistle', 'V3');
    lab.step(steps(60));
    expect(lab.s.got.quill).toBeGreaterThan(6);
    expect(lab.s.strokes).toBe(0);
  });
});
