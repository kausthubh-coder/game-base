import { describe, expect, test } from 'bun:test';
import { cell, type Part } from './board.sim.ts';
import { createLab } from './lab.sim.ts';
import type { Ground } from './meadows.sim.ts';
import { steps } from './numbers.sim.ts';
import { ITEMS, type Item } from './state.sim.ts';

/** Each part alone, placed where it would do most on the bare meadow (spring at the west, ditch along row 6). */
const PARTS: [string, (g: Ground) => void][] = [
  ['fence', (g) => g.part(5, 5, 'fence')],
  ['post', (g) => g.part(5, 5, 'post')],
  ['roof', (g) => g.set(5, 5, { cover: 'roof' })],
  ['stone slab', (g) => g.set(5, 5, { surface: 'stone' })],
  ['bridge', (g) => g.part(5, 6, 'bridge')],
  ['chest', (g) => g.part(11, 6, 'chest', 2)],
  ['stove', (g) => g.part(5, 5, 'stove')],
  ['bee box', (g) => g.part(5, 5, 'beebox', 1)],
  ['floodgate', (g) => g.part(5, 6, 'gate')],
  ['water clock', (g) => g.part(3, 6, 'clock', 1, 12)],
  ['hatch', (g) => g.set(5, 5, { cover: 'hatch' })],
  ['waterwheel', (g) => g.part(3, 6, 'wheel' as Part)],
  ['lamp by day', (g) => g.part(5, 5, 'lamp', 1)],
];

describe('check 2: no part makes goods', () => {
  test.each(PARTS)('%s alone on the bare meadow makes 0 goods in 5 minutes', (_name, place) => {
    const lab = createLab('bare', 'none', place);
    lab.step(steps(300));
    const made = (Object.keys(ITEMS) as Item[]).reduce((n, k) => n + lab.s.made[k], 0);
    expect(made).toBe(0);
    expect(lab.s.actors.some((a) => a.kind === 'mossling')).toBe(true);
  });

  test('the bare meadow has every wild creature that a part could call', () => {
    const lab = createLab('bare', 'none', (g) => g.part(3, 6, 'wheel').part(10, 4, 'lamp', 1));
    lab.setDial('night');
    lab.step(steps(60));
    const kinds = new Set(lab.s.actors.map((a) => a.kind));
    for (const k of ['mossling', 'burrower', 'gearling', 'frog'] as const) expect(kinds.has(k)).toBe(true);
    expect(lab.s.clocks.flies ?? 0).toBeGreaterThan(0);
  });
});

describe('check 27: rules are cheap', () => {
  test('the open meadow with 12 creatures runs at least 5,000 steps a second with no browser', () => {
    const lab = createLab('open');
    expect(lab.s.actors.length).toBeGreaterThanOrEqual(12);
    lab.step(200);
    const n = 20000;
    const began = performance.now();
    lab.step(n);
    const perSecond = n / ((performance.now() - began) / 1000);
    console.log(`open meadow: ${Math.round(perSecond)} steps a second, ${lab.s.actors.length} actors`);
    expect(perSecond).toBeGreaterThanOrEqual(5000);
  });

  test('the open meadow is deterministic over a save and load', () => {
    const a = createLab('open');
    a.step(1234);
    const b = createLab('open');
    b.load(JSON.parse(JSON.stringify(a.save())));
    a.step(600);
    b.step(600);
    expect(JSON.stringify(b.s)).toBe(JSON.stringify(a.s));
    expect(cell(0, 0)).toBe(0);
  });
});
