import { describe, expect, test } from 'bun:test';
import {
  LIGHT_LAMP,
  LIGHT_NONE,
  LIGHT_SUN,
  SIZE,
  blankTile,
  cell,
  derive,
  emptyLand,
  hasMoss,
  stepMoss,
  type Tile,
} from './board.sim.ts';
import { MOSS, WATER, steps } from './numbers.sim.ts';

function board() {
  const tiles: Tile[] = Array.from({ length: SIZE }, blankTile);
  const land = emptyLand();
  const at = (x: number, z: number) => tiles[cell(x, z)];
  const ditch = (x: number, z: number, h = 0) => Object.assign(at(x, z), { surface: 'ditch', h });
  return { tiles, land, at, ditch, derive: (night = false) => derive(tiles, night, land) };
}

describe('water', () => {
  test('check 11: a ditch dug uphill stays dry', () => {
    const b = board();
    b.at(0, 5).surface = 'spring';
    for (let x = 1; x <= 3; x++) b.ditch(x, 5);
    for (let x = 4; x <= 6; x++) b.ditch(x, 5, 1);
    b.derive();
    expect(b.land.water[cell(3, 5)]).toBe(1);
    for (let x = 4; x <= 6; x++) expect(b.land.water[cell(x, 5)]).toBe(0);
  });

  test('check 11: water stops 10 level tiles from its source and goes on after a drop', () => {
    const b = board();
    b.at(0, 2).surface = 'spring';
    for (let x = 1; x <= 15; x++) b.ditch(x, 2);
    b.derive();
    for (let x = 1; x <= WATER.reach; x++) expect(b.land.water[cell(x, 2)]).toBe(1);
    expect(b.land.water[cell(WATER.reach + 1, 2)]).toBe(0);
    // A drop halfway restarts the reach.
    for (let x = 6; x <= 15; x++) b.ditch(x, 2, -1);
    b.derive();
    for (let x = 1; x <= 15; x++) expect(b.land.water[cell(x, 2)]).toBe(1);
    expect(b.land.reach[cell(6, 2)]).toBe(0);
  });

  test('flowing water heads down or away from the spring; the last tile is still', () => {
    const b = board();
    b.at(0, 2).surface = 'spring';
    for (let x = 1; x <= 4; x++) b.ditch(x, 2);
    b.derive();
    expect(b.land.flow[cell(1, 2)]).toBe(cell(2, 2));
    expect(b.land.flow[cell(4, 2)]).toBe(-1);
  });

  test('a shut floodgate stops the water, and an open one lets it by', () => {
    const b = board();
    b.at(0, 2).surface = 'spring';
    for (let x = 1; x <= 4; x++) b.ditch(x, 2);
    b.at(2, 2).part = 'gate';
    b.derive();
    expect(b.land.water[cell(3, 2)]).toBe(0);
    b.at(2, 2).timer = 10;
    b.derive();
    expect(b.land.water[cell(3, 2)]).toBe(1);
  });
});

describe('damp', () => {
  test('check 12: only tiles beside water within 1 of its height are damp, and they dry when it is cut', () => {
    const b = board();
    b.at(0, 5).surface = 'spring';
    for (let x = 1; x <= 4; x++) b.ditch(x, 5);
    b.at(2, 4).h = 1;
    b.at(3, 4).h = 2;
    b.at(2, 6).h = -1;
    b.derive();
    expect(b.land.damp[cell(2, 4)]).toBe(1);
    expect(b.land.damp[cell(3, 4)]).toBe(0);
    expect(b.land.damp[cell(2, 6)]).toBe(1);
    expect(b.land.damp[cell(2, 3)]).toBe(0);
    expect(b.land.damp[cell(6, 5)]).toBe(0);
    // Cut the ditch next to the spring: everything beside the old water is dry at once.
    b.at(1, 5).surface = 'grass';
    b.derive();
    for (const [x, z] of [
      [2, 4],
      [2, 6],
      [4, 4],
    ])
      expect(b.land.damp[cell(x, z)]).toBe(0);
  });
});

describe('light and moss', () => {
  test('a tree shades its tile and four neighbours, a roof its own tile, a lamp lights two tiles round', () => {
    const b = board();
    b.at(5, 5).cover = 'tree';
    b.at(10, 5).cover = 'roof';
    b.at(2, 10).part = 'lamp';
    b.derive();
    expect(b.land.light[cell(5, 5)]).toBe(LIGHT_NONE);
    expect(b.land.light[cell(5, 4)]).toBe(LIGHT_NONE);
    expect(b.land.light[cell(6, 6)]).toBe(LIGHT_SUN);
    expect(b.land.light[cell(10, 5)]).toBe(LIGHT_NONE);
    expect(b.land.light[cell(11, 5)]).toBe(LIGHT_SUN);
    b.derive(true);
    expect(b.land.light[cell(4, 8)]).toBe(LIGHT_LAMP);
    expect(b.land.light[cell(5, 8)]).toBe(LIGHT_NONE);
    expect(b.land.light[cell(11, 5)]).toBe(LIGHT_NONE);
  });

  test('damp stone with no light grows moss in 3 s and loses it 2 s after it dries', () => {
    const b = board();
    b.at(0, 5).surface = 'spring';
    b.ditch(1, 5);
    b.at(2, 5).surface = 'stone';
    b.at(2, 5).cover = 'roof';
    b.derive();
    for (let i = 0; i < steps(MOSS.grow) - 1; i++) stepMoss(b.tiles, b.land);
    expect(hasMoss(b.at(2, 5))).toBe(false);
    stepMoss(b.tiles, b.land);
    expect(hasMoss(b.at(2, 5))).toBe(true);
    b.at(1, 5).surface = 'grass';
    b.derive();
    for (let i = 0; i < steps(MOSS.fade) - 1; i++) stepMoss(b.tiles, b.land);
    expect(hasMoss(b.at(2, 5))).toBe(true);
    stepMoss(b.tiles, b.land);
    expect(hasMoss(b.at(2, 5))).toBe(false);
  });
});
