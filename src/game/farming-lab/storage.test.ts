import { describe, expect, test } from 'bun:test';
import { cell } from './board.sim.ts';
import { fillStore, storedOf, stored } from './goods.sim.ts';
import { blankTiles, createLab, createRun, play, stepRun } from './lab.sim.ts';
import { steps } from './numbers.sim.ts';
import type { Run } from './state.sim.ts';
import { carried, chuteLines, chuteOf, network } from './storage.sim.ts';
import { sortingRow } from './tiers.sim.ts';

const run = (r: Run, seconds: number) => {
  for (let i = 0; i < steps(seconds); i++) stepRun(r);
};
/** A bare board with a chest at (2,5). */
function board() {
  const r = createRun(blankTiles());
  expect(play(r, { tool: 'part', part: 'chest', tiles: [cell(2, 5)] })).toBe('');
  return r;
}
const place = (r: Run, x: number, z: number, part: 'chute' | 'chest' | 'bigchest' | 'storehouse', face?: number) =>
  play(r, { tool: 'part', part, face, tiles: [cell(x, z)] });

describe('chutes on the board', () => {
  test('a chute placed by a chest faces away from it, and the next one carries the line on to a chest', () => {
    const r = board();
    expect(place(r, 3, 5, 'chute')).toBe('');
    expect(r.s.tiles[cell(3, 5)].face).toBe(0);
    expect(place(r, 4, 5, 'chute')).toBe('');
    expect(r.s.tiles[cell(4, 5)].face).toBe(0);
    expect(chuteLines(r)).toEqual([{ from: cell(2, 5), tiles: [cell(3, 5), cell(4, 5)], to: -1 }]);
    expect(place(r, 5, 5, 'chest')).toBe('');
    expect(chuteLines(r)[0].to).toBe(cell(5, 5));
  });

  test('the chute tool turns a chute a quarter, for bends', () => {
    const r = board();
    place(r, 3, 5, 'chute');
    place(r, 4, 5, 'chute');
    expect(play(r, { tool: 'turn', tiles: [cell(4, 5)] })).toBe('');
    expect(r.s.tiles[cell(4, 5)].face).toBe(1);
    place(r, 4, 6, 'chute');
    expect(r.s.tiles[cell(4, 6)].face).toBe(1);
    place(r, 4, 7, 'bigchest');
    expect(chuteLines(r)).toEqual([{ from: cell(2, 5), tiles: [cell(3, 5), cell(4, 5), cell(4, 6)], to: cell(4, 7) }]);
  });

  test('a chute carries goods along its line at 2 a second, and a filter set on any tile holds the line', () => {
    const r = board();
    place(r, 3, 5, 'chute');
    place(r, 4, 5, 'chute');
    place(r, 5, 5, 'chest');
    fillStore(r, cell(2, 5), { wheat: 6, quill: 6 });
    expect(play(r, { tool: 'filter', tiles: [cell(4, 5)], filter: { mode: 'only', goods: ['quill'] } })).toBe('');
    expect(chuteOf(r, cell(3, 5))?.filter).toEqual({ mode: 'only', goods: ['quill'] });
    run(r, 1.5);
    expect(storedOf(r, cell(5, 5), 'quill') + carried(r, cell(3, 5))).toBe(3);
    run(r, 5);
    expect(storedOf(r, cell(5, 5), 'quill')).toBe(6);
    expect(storedOf(r, cell(2, 5), 'wheat')).toBe(6);
    expect(storedOf(r, cell(5, 5), 'wheat')).toBe(0);
  });

  test('a chute carrying goods cannot be cleared or turned; an empty one can', () => {
    const r = board();
    place(r, 3, 5, 'chute');
    place(r, 4, 5, 'chute');
    place(r, 5, 5, 'chest');
    fillStore(r, cell(2, 5), { honey: 2 });
    run(r, 0.1);
    expect(carried(r, cell(4, 5))).toBe(1);
    expect(play(r, { tool: 'clear', tiles: [cell(4, 5)] })).not.toBe('');
    expect(play(r, { tool: 'turn', tiles: [cell(3, 5)] })).not.toBe('');
    run(r, 3);
    expect(stored(r, cell(5, 5))).toBe(2);
    expect(play(r, { tool: 'clear', tiles: [cell(4, 5)] })).toBe('');
  });
});

describe('the storehouse on the board', () => {
  /** A storehouse at (8,5): a near chest at (6,5), a far one at (1,5) out of reach, chuted to the near one. */
  function yard() {
    const r = createRun(blankTiles());
    place(r, 8, 5, 'storehouse');
    place(r, 6, 5, 'chest');
    place(r, 1, 5, 'bigchest');
    place(r, 2, 5, 'chute', 0);
    play(r, { tool: 'part', part: 'chute', face: 0, tiles: [cell(3, 5), cell(4, 5), cell(5, 5)] });
    place(r, 15, 0, 'chest');
    return r;
  }

  test('links chests within 6 and chests chuted to them, nearest first', () => {
    const r = yard();
    expect(network(r, cell(8, 5))).toEqual([cell(6, 5), cell(1, 5)]);
    expect(network(r, cell(6, 5))).toEqual([]);
  });

  test('withdraw takes from the nearest chest first into the bag; deposit routes each good', () => {
    const r = yard();
    fillStore(r, cell(6, 5), { wheat: 3 });
    fillStore(r, cell(1, 5), { wheat: 20, honey: 4 });
    const house = cell(8, 5);
    expect(play(r, { tool: 'withdraw', item: 'wheat', count: 10, tiles: [house] })).toBe('');
    expect(r.s.bag.wheat).toBe(10);
    expect(storedOf(r, cell(6, 5), 'wheat')).toBe(0);
    expect(storedOf(r, cell(1, 5), 'wheat')).toBe(13);
    r.s.bag.honey = 5;
    r.s.bag.quill = 2;
    expect(play(r, { tool: 'deposit', tiles: [house] })).toBe('');
    // Honey joins the honey in the far chest; wheat and quill go to the nearest chest with room.
    expect(storedOf(r, cell(1, 5), 'honey')).toBe(9);
    expect(storedOf(r, cell(6, 5), 'wheat')).toBe(0);
    expect(storedOf(r, cell(1, 5), 'wheat')).toBe(23);
    expect(storedOf(r, cell(6, 5), 'quill')).toBe(2);
    expect(r.s.bag.wheat + r.s.bag.honey + r.s.bag.quill).toBe(0);
    expect(play(r, { tool: 'withdraw', item: 'glow_dust', tiles: [house] })).not.toBe('');
  });
});

describe('the sorting store', () => {
  test('five minutes sort the furrow’s wheat into the big chest and the rest into the small one, losing nothing', () => {
    const row = sortingRow();
    expect(row.wheatOnly).toBe(true);
    expect(row.restNoWheat).toBe(true);
    expect(row.kept).toBe(true);
    expect(row.wheat).toBeGreaterThan(100);
    expect(row.rest).toBeGreaterThan(0);
  });

  test('a save and load in the middle carries the chutes on the same way', () => {
    const a = createLab('sorting'),
      b = createLab('sorting');
    a.step(steps(61.3));
    b.step(steps(61.3));
    b.load(b.save());
    a.step(steps(30));
    b.step(steps(30));
    expect(JSON.stringify(b.s.chutes)).toBe(JSON.stringify(a.s.chutes));
    expect(JSON.stringify(b.s.stores)).toBe(JSON.stringify(a.s.stores));
  });
});
