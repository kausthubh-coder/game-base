import { describe, expect, test } from 'bun:test';
import { cell } from './board.sim.ts';
import { stored } from './goods.sim.ts';
import { createLab, type Lab } from './lab.sim.ts';
import { line } from './meadows.sim.ts';
import { GOODS, steps } from './numbers.sim.ts';
import type { Mood } from './state.sim.ts';

const mossling = (lab: Lab) => lab.s.actors.find((a) => a.kind === 'mossling')!;
/** Seconds until the first Mossling is in one of `moods`, or -1 within the limit. */
function until(lab: Lab, moods: Mood[], limit: number) {
  for (let i = 1; i <= steps(limit); i++) {
    lab.step();
    if (moods.includes(mossling(lab).mood)) return i / 20;
  }
  return -1;
}
const working: Mood[] = ['settle', 'give', 'rest', 'blocked'];

describe('the Mossling', () => {
  test('check 1: one fence beside a dry stone makes nothing, and the Mossling never leaves Seek', () => {
    const lab = createLab('moss');
    expect(lab.stroke({ tool: 'part', part: 'fence', tiles: [cell(7, 3)] })).toBe('');
    for (let i = 0; i < steps(300); i++) {
      lab.step();
      expect(mossling(lab).mood).toBe('seek');
    }
    expect(lab.s.made.moss_fiber).toBe(0);
    expect(lab.s.events.filter((e) => e.kind === 'made')).toHaveLength(0);
  });

  test('check 4: after the second dig it leaves Seek within 2 s, settles within 8 s and sheds within 12 s', () => {
    const lab = createLab('moss');
    expect(lab.stroke({ tool: 'dig', tiles: [cell(7, 4)] })).toBe('');
    lab.step(steps(1));
    expect(mossling(lab).mood).toBe('seek');
    expect(lab.stroke({ tool: 'dig', tiles: [cell(8, 4)] })).toBe('');
    const left = until(lab, ['go', ...working], 2);
    expect(left).toBeGreaterThan(0);
    const settled = until(lab, working, 8 - left);
    expect(settled).toBeGreaterThan(0);
    let shed = -1;
    for (let i = 1; i <= steps(12 - left - settled); i++) {
      lab.step();
      if (lab.s.made.moss_fiber) {
        shed = i;
        break;
      }
    }
    expect(shed).toBeGreaterThan(0);
    expect(lab.s.goods[0].at).toBe(cell(8, 3));
  });

  test('check 14: a full chest backs up to the stone, and both recover when it is emptied', () => {
    const lab = createLab('moss', 'V2');
    const chest = cell(9, 4);
    lab.s.stores[chest] = { ...lab.s.bag, moss_fiber: GOODS.chestHolds };
    lab.step(steps(90));
    expect(lab.s.goods.map((g) => g.at).sort()).toEqual([cell(8, 3), cell(8, 4)]);
    expect(mossling(lab).mood).toBe('blocked');
    const made = lab.s.made.moss_fiber;
    expect(lab.stroke({ tool: 'take', tiles: [chest] })).toBe('');
    lab.s.stores[chest].moss_fiber = 0;
    lab.step(steps(30));
    expect(stored(lab.run, chest)).toBeGreaterThanOrEqual(2);
    expect(lab.s.made.moss_fiber).toBeGreaterThan(made);
    expect(mossling(lab).mood).not.toBe('blocked');
  });

  test('check 16: under a roof the moss stone works and the wheat does not grow', () => {
    const lab = createLab('moss', 'none', (g) => {
      g.set(4, 3, { surface: 'stone', cover: 'roof' });
      g.wheat(4, 5, 0).set(4, 5, { cover: 'roof' }).wheat(3, 5, 0);
    });
    lab.step(steps(60));
    expect(lab.s.events.some((e) => e.kind === 'made' && e.item === 'moss_fiber' && e.at === cell(4, 3))).toBe(
      true,
    );
    expect(lab.tile(4, 5).stage).toBe(0);
    expect(lab.tile(3, 5).stage).toBe(3);
  });

  test('check 21: cut the water and the Mossling stands within 3 s; restore it and it settles within 15 s', () => {
    // The drained build, so no tuft of its own holds the stone when the water comes back.
    const lab = createLab('moss', 'V2');
    expect(until(lab, working, 15)).toBeGreaterThan(0);
    lab.step(steps(5));
    expect(lab.stroke({ tool: 'clear', tiles: [cell(3, 4)] })).toBe('');
    expect(until(lab, ['seek', 'go'], 3)).toBeGreaterThan(0);
    expect(lab.stroke({ tool: 'dig', tiles: [cell(3, 4)] })).toBe('');
    expect(until(lab, working, 15)).toBeGreaterThan(0);
  });

  test('V1 is one stroke from the meadow and gives a tuft that waits for a hand', () => {
    const lab = createLab('moss', 'V1');
    expect(lab.s.strokes).toBe(1);
    lab.step(steps(120));
    expect(lab.s.made.moss_fiber).toBe(1);
    expect(mossling(lab).mood).toBe('blocked');
    lab.stroke({ tool: 'pickup', tiles: line(8, 3, 8, 3) });
    lab.step(steps(5));
    expect(lab.s.made.moss_fiber).toBe(2);
  });
});
