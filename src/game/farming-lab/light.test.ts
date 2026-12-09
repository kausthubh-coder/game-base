import { describe, expect, test } from 'bun:test';
import { cell } from './board.sim.ts';
import { createLab } from './lab.sim.ts';
import { steps } from './numbers.sim.ts';

describe('lamps, flies and frogs', () => {
  test('check 10: twelve lamps make no more dust and slick together than the flies carry, 3 goods a fly', () => {
    const lab = createLab('trap', 'V3', (g) => {
      // Every lamp's front is over the drain, so no spot stays taken.
      for (const x of [5, 9, 13]) g.part(x, 5, 'lamp', 1);
      for (const x of [4, 6, 8, 10, 12, 13]) g.part(x, 7, 'lamp', 3);
    });
    expect(lab.s.tiles.filter((t) => t.part === 'lamp')).toHaveLength(12);
    lab.step(steps(300));
    const flies = lab.s.clocks.flies ?? 0;
    const made = lab.s.made.glow_dust + lab.s.made.frog_slick;
    expect(flies).toBeGreaterThan(20);
    expect(made).toBeLessThanOrEqual(3 * flies);
  });

  test('flies come only by night', () => {
    const lab = createLab('trap', 'V2');
    lab.setDial('day');
    lab.step(steps(120));
    expect(lab.s.clocks.flies ?? 0).toBe(0);
    expect(lab.s.made.glow_dust).toBe(0);
  });

  test('a frog at a still end snaps the flies that pass its lamp, and its slick waits for a hand', () => {
    const lab = createLab('pond', 'V1');
    lab.step(steps(30));
    const frog = lab.s.actors.find((a) => a.kind === 'frog' && a.home === cell(7, 8));
    expect(frog?.at).toBe(cell(7, 7));
    expect(lab.s.made.frog_slick).toBe(1);
    lab.step(steps(30));
    expect(lab.s.made.frog_slick).toBe(1);
  });
});

describe('the Rootsnare', () => {
  test('asleep in sun it grows vines; when the hatch shuts it wakes and lets them go as ropes', () => {
    const lab = createLab('rootsnare', 'V2');
    lab.step(steps(20));
    expect(lab.s.actors[0].n).toBe(3);
    expect(lab.s.made.vine_rope).toBe(0);
    const vines = [...lab.s.actors[0].marks];
    lab.stroke({ tool: 'pull', tiles: [cell(7, 5)] });
    lab.step(2);
    expect(lab.s.made.vine_rope).toBe(3);
    // Round 2's rule: each rope lands one tile past the end of its vine, never on the vine tile.
    expect(lab.s.goods.map((g) => g.at).sort()).toEqual([cell(5, 5), cell(7, 3), cell(9, 5)].sort());
    for (const v of vines) expect(lab.s.goods.some((g) => g.at === v)).toBe(false);
    // So the vines grow back with nobody taking the ropes.
    lab.step(steps(20));
    expect(lab.s.actors[0].n).toBe(3);
  });
});
