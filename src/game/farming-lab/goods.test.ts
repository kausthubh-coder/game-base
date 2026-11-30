import { describe, expect, test } from 'bun:test';
import { cell, type Tile } from './board.sim.ts';
import { give, goodAt, stored } from './goods.sim.ts';
import { blankTiles, createRun, play, stepRun } from './lab.sim.ts';
import { GOODS, steps } from './numbers.sim.ts';
import type { Run } from './state.sim.ts';

/** A spring at (0,5) feeding a level ditch along row 5 to x = `end`, at height `h`. */
function stream(end = 8, h = 0) {
  const tiles = blankTiles();
  const at = (x: number, z: number) => tiles[cell(x, z)];
  Object.assign(at(0, 5), { surface: 'spring', h });
  for (let x = 1; x <= end; x++) Object.assign(at(x, 5), { surface: 'ditch', h });
  return { tiles, at };
}
const run = (r: Run, seconds: number) => {
  for (let i = 0; i < steps(seconds); i++) stepRun(r);
};

describe('goods', () => {
  test('one good per spot: a second good is not made where one lies', () => {
    const r = createRun(blankTiles());
    expect(give(r, cell(4, 4), 'moss_fiber', 1, 'mossling', true)).not.toBeNull();
    expect(give(r, cell(4, 4), 'moss_fiber', 1, 'mossling', true)).toBeNull();
    expect(r.s.made.moss_fiber).toBe(1);
  });

  test('a good rolls to a strictly lower neighbour after half a second, and not past a part', () => {
    const tiles = blankTiles();
    tiles[cell(5, 5)].h = 1;
    tiles[cell(6, 5)].h = 0;
    tiles[cell(7, 5)].h = -1;
    const r = createRun(tiles);
    give(r, cell(5, 5), 'quill', 1, 'thistlehog', true);
    run(r, GOODS.rollRest - 0.1);
    expect(r.s.goods[0].at).toBe(cell(5, 5));
    run(r, 2);
    // From height 1 it went to the lowest neighbour (one of the height-0 tiles), then on to the -1 tile.
    expect(r.s.goods[0].at).toBe(cell(7, 5));
    // A post on the low tile stops the roll.
    const r2 = createRun(structuredClone(tiles));
    r2.s.tiles[cell(7, 5)].part = 'post';
    for (const j of [cell(5, 4), cell(5, 6), cell(4, 5)]) r2.s.tiles[j].h = 1;
    give(r2, cell(5, 5), 'quill', 1, 'thistlehog', true);
    run(r2, 3);
    expect(r2.s.goods[0].at).toBe(cell(6, 5));
  });

  test('a good floats downstream, stays on still water, and goods queue behind a stopped one', () => {
    const { tiles } = stream(8);
    const r = createRun(tiles);
    give(r, cell(2, 5), 'moss_fiber', 1, 'mossling', true);
    run(r, 5);
    expect(r.s.goods[0].at).toBe(cell(8, 5));
    give(r, cell(3, 5), 'moss_fiber', 1, 'mossling', true);
    run(r, 5);
    expect(r.s.goods.map((g) => g.at).sort()).toEqual([cell(7, 5), cell(8, 5)]);
  });

  test('check 13: the chest has no pull. A chest beside dry goods, and one above its ditch, take 0', () => {
    // Beside dry goods: the chest faces a grass tile, and goods lie on the tiles next to it.
    const dry = createRun(blankTiles());
    dry.s.tiles[cell(5, 5)].part = 'chest';
    dry.s.tiles[cell(5, 5)].face = 0;
    for (const [x, z] of [
      [4, 5],
      [5, 4],
      [5, 6],
      [7, 5],
    ])
      give(dry, cell(x, z), 'moss_fiber', 1, 'mossling', true);
    run(dry, 60);
    expect(stored(dry, cell(5, 5))).toBe(0);
    // Above its ditch: the chest stands one higher than the water it faces, and tufts float past below.
    const { tiles, at } = stream(8, -1);
    Object.assign(at(8, 4), { part: 'chest', face: 1, h: 0 } satisfies Partial<Tile>);
    const above = createRun(tiles);
    for (let k = 0; k < 4; k++) {
      give(above, cell(2, 5), 'moss_fiber', 1, 'mossling', true);
      run(above, 4);
    }
    expect(stored(above, cell(8, 4))).toBe(0);
    // Level with the water at the ditch's end, the same chest takes every tuft.
    above.s.tiles[cell(8, 4)].h = -1;
    run(above, 10);
    expect(stored(above, cell(8, 4))).toBeGreaterThan(0);
  });

  test('a chest holds 40 and a big chest 400', () => {
    for (const [part, holds] of [
      ['chest', GOODS.chestHolds],
      ['bigchest', GOODS.bigChestHolds],
    ] as const) {
      const { tiles, at } = stream(6);
      Object.assign(at(6, 4), { part, face: 1 } satisfies Partial<Tile>);
      const r = createRun(tiles);
      r.s.stores[cell(6, 4)] = { ...r.s.bag, moss_fiber: holds - 1 };
      give(r, cell(4, 5), 'moss_fiber', 1, 'mossling', true);
      give(r, cell(2, 5), 'moss_fiber', 1, 'mossling', true);
      run(r, 5);
      expect(stored(r, cell(6, 4))).toBe(holds);
      expect(r.s.goods).toHaveLength(1);
    }
    expect(GOODS.chestHolds).toBe(40);
  });

  test('a full chest takes nothing and the queue shows', () => {
    const { tiles, at } = stream(6);
    Object.assign(at(6, 4), { part: 'chest', face: 1 } satisfies Partial<Tile>);
    const r = createRun(tiles);
    r.s.stores[cell(6, 4)] = { ...r.s.bag, moss_fiber: GOODS.chestHolds };
    for (let k = 0; k < 3; k++) {
      give(r, cell(2, 5), 'moss_fiber', 1, 'mossling', true);
      run(r, 3);
    }
    expect(r.s.goods.map((g) => g.at).sort()).toEqual([cell(4, 5), cell(5, 5), cell(6, 5)]);
  });
});

describe('strokes', () => {
  test('a stroke is one line of up to four tiles, and is counted', () => {
    const r = createRun(blankTiles());
    expect(play(r, { tool: 'dig', tiles: [cell(1, 1), cell(2, 1), cell(3, 1), cell(4, 1)] })).toBe('');
    expect(play(r, { tool: 'dig', tiles: [cell(1, 2), cell(2, 3)] })).not.toBe('');
    expect(play(r, { tool: 'dig', tiles: [1, 2, 3, 4, 5].map((x) => cell(x, 4)) })).not.toBe('');
    expect(r.s.strokes).toBe(1);
  });

  test('a pickup stroke takes every loose good on its tiles; a hand harvest puts wheat in the bag', () => {
    const r = createRun(blankTiles());
    give(r, cell(1, 1), 'copper', 1, 'burrower', true);
    give(r, cell(3, 1), 'copper', 1, 'burrower', true);
    play(r, { tool: 'pickup', tiles: [cell(1, 1), cell(2, 1), cell(3, 1)] });
    expect(r.s.bag.copper).toBe(2);
    expect(r.s.got.copper).toBe(2);
    Object.assign(r.s.tiles[cell(6, 6)], { plant: 'wheat', stage: 3, sown: true, surface: 'soil' });
    play(r, { tool: 'harvest', tiles: [cell(6, 6)] });
    expect(r.s.bag.wheat).toBe(2);
    expect(r.s.tiles[cell(6, 6)].soil).toBe('stubble');
    expect(goodAt(r, cell(6, 6))).toBeUndefined();
  });
});
