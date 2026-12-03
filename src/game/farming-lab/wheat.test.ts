import { describe, expect, test } from 'bun:test';
import { cell } from './board.sim.ts';
import { stored, storedOf } from './goods.sim.ts';
import { createLab } from './lab.sim.ts';
import { steps } from './numbers.sim.ts';

const chest = cell(12, 6);

describe('the flushed terrace', () => {
  test('check 15: a gate pulled on ripe wheat sends all of it to the chest', () => {
    const lab = createLab('wheat', 'V2');
    lab.step(steps(13));
    expect(lab.tile(5, 5).stage).toBe(3);
    expect(lab.stroke({ tool: 'pull', tiles: [cell(1, 5)] })).toBe('');
    lab.step(steps(15));
    // Eight sown tiles of the north furrow, two wheat each.
    expect(storedOf(lab.run, chest, 'wheat')).toBe(16);
    expect(lab.tile(5, 5).soil).toBe('stubble');
  });

  test('check 15: pulled on growing wheat it sends 0', () => {
    const lab = createLab('wheat', 'V2');
    lab.step(steps(5));
    expect(lab.tile(5, 5).stage).toBe(1);
    lab.stroke({ tool: 'pull', tiles: [cell(1, 5)] });
    lab.step(steps(15));
    expect(stored(lab.run, chest)).toBe(0);
    expect(lab.tile(5, 5).plant).toBe('wheat');
  });

  test('check 15: a gate left open for 5 minutes makes 0', () => {
    const lab = createLab('wheat', 'V2');
    expect(lab.stroke({ tool: 'lever', tiles: [cell(1, 5)] })).toBe('');
    lab.step(steps(300));
    expect(stored(lab.run, chest)).toBe(0);
    for (let x = 2; x <= 9; x++) expect(lab.tile(x, 5).plant).toBe('none');
  });

  test('the clock at 12 s harvests both furrows with nobody pulling, and Dax sows the stubble', () => {
    const lab = createLab('wheat', 'V3');
    lab.step(steps(120));
    expect(stored(lab.run, chest)).toBeGreaterThan(32);
    expect(lab.s.strokes).toBe(0);
    expect(
      lab.s.actors.find((a) => a.kind === 'dax')!.mood,
    ).not.toBe('blocked');
  });
});

/** The moss row's moss in 5 minutes, calm or with a water clock in the feeder. */
function row(period: number) {
  const lab = createLab('moss', 'V3', (g) => {
    if (period) g.part(9, 4, 'clock', 1, period);
  });
  lab.step(steps(300));
  return lab.s.made.moss_fiber;
}

describe('the water clock beside the moss row', () => {
  test('check 18: at 6 s it makes less than the calm row', () => {
    expect(row(6)).toBeLessThan(row(0));
  });

  // Reported, not passing: a Mossling's calm shed 3 s after it settles lands at any point of the beat, so the
  // next clack usually finds it unrested and sends it to the pond. Only numbers that happen to line up the
  // phase pass (pond 40 s passes; 35 s and 45 s do not). See the rules status in farming-design.md.
  test.failing('check 18: at 12 s it makes at least 1.5 times the calm row', () => {
    expect(row(12)).toBeGreaterThanOrEqual(1.5 * row(0));
  });
});
