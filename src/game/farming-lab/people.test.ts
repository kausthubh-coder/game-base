import { describe, expect, test } from 'bun:test';
import { cell } from './board.sim.ts';
import { fillStore, storedOf } from './goods.sim.ts';
import { createLab } from './lab.sim.ts';
import { steps } from './numbers.sim.ts';

/** Bread in 5 minutes with Dax hauling from a field chest that is kept full. */
function bread(field: [number, number]) {
  const chest = cell(...field);
  const lab = createLab('kitchen', 'V2', (g) => {
    if (field[0] !== 12 || field[1] !== 6) g.part(field[0], field[1], 'chest');
  });
  const dax = lab.s.actors.find((a) => a.kind === 'dax')!;
  dax.post = chest;
  for (let i = 0; i < steps(300); i++) {
    fillStore(lab.run, chest, { wheat: 40 });
    lab.step();
  }
  return lab.s.made.bread;
}

describe('people', () => {
  test('a sower leaves freshly cut stubble for 10 s before sowing it', () => {
    const lab = createLab('wheat', 'V3');
    lab.s.tiles[cell(1, 6)].part = 'none';
    lab.run.dirty = true;
    lab.step(steps(13));
    // Cut the north furrow by hand: it is stubble now.
    lab.stroke({ tool: 'harvest', tiles: [cell(2, 5), cell(3, 5), cell(4, 5), cell(5, 5)] });
    const furrow = () => [2, 3, 4, 5].map((x) => lab.tile(x, 5));
    lab.step(steps(8));
    expect(furrow().every((t) => !t.sown)).toBe(true);
    lab.step(steps(12));
    expect(furrow().some((t) => t.sown)).toBe(true);
  });

  test('check 20: moving the field chest from 8 tiles to 2 from the pantry raises bread at least 1.5 times', () => {
    const far = bread([12, 6]),
      near = bread([7, 11]);
    expect(far).toBeGreaterThan(0);
    expect(near).toBeGreaterThanOrEqual(1.5 * far);
  });

  test('Hobb bakes 2 wheat into a loaf in 2 s, and stops with no wheat', () => {
    const lab = createLab('kitchen', 'V2');
    fillStore(lab.run, cell(5, 11), { wheat: 6 });
    lab.s.actors = lab.s.actors.filter((a) => a.kind === 'hobb');
    lab.step(steps(10));
    expect(lab.s.made.bread).toBe(3);
    expect(storedOf(lab.run, cell(5, 11), 'wheat')).toBe(0);
    expect(storedOf(lab.run, cell(3, 11), 'bread')).toBe(3);
  });

  test('a person who has not eaten works at half speed, and a loaf on the table feeds them', () => {
    const lab = createLab('wheat', 'V3');
    const dax = lab.s.actors.find((a) => a.kind === 'dax')!;
    dax.fed = 0;
    lab.step(1);
    expect(dax.fed).toBe(0);
    const table = createLab('kitchen', 'V2', (g) => g.part(3, 11, 'table'));
    const d = table.s.actors.find((a) => a.kind === 'dax')!;
    d.fed = 0;
    fillStore(table.run, cell(3, 11), { bread: 1 });
    table.step(1);
    expect(d.fed).toBeGreaterThan(0);
    expect(storedOf(table.run, cell(3, 11), 'bread')).toBe(0);
  });

  test('Wren walks her route with Bramble behind; the fresh ground wears his tusks to a tip at a post', () => {
    const lab = createLab('bramble', 'V1');
    lab.step(steps(30));
    expect(lab.s.made.tusk_tip).toBe(1);
    let churned = 0;
    for (const t of lab.s.tiles) if (t.soil === 'churned') churned++;
    expect(churned).toBeGreaterThanOrEqual(8);
  });
});
