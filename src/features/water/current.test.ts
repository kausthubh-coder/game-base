import { expect, test } from 'bun:test';
import { createCurrent } from './current.ts';

test('current follows a river bend and stays still beyond the bank', () => {
  const current = createCurrent([{ x: 0, z: 0 }, { x: 0, z: 20 }, { x: 20, z: 20 }], [2, 2, 2], () => [], () => false);
  const velocity = { x: 0, z: 0 };
  for (const [x, z, dx, dz] of [[0, 10, 0, 1], [10, 20, 1, 0], [20, 5, 0, 0]] as const) {
    current.at(x, 18, z, velocity);
    expect(velocity).toEqual({ x: dx, z: dz });
  }
});
test('a ditch bends away from its source even when the far end was dug first', () => {
  const holes = [[6, 6], [6, 5], [6, 4], [5, 4], [4, 4]].map(([x, z]) => ({ x: x!, y: 21, z: z!, wet: true }));
  const flow = createCurrent([], [], () => holes, (x, y, z) => x === 3 && y === 21 && z === 4);
  flow.prepare();
  const velocity = { x: 0, z: 0 };
  flow.at(5, 21.86, 4, velocity);
  expect(velocity).toEqual({ x: 1, z: 0 });
  flow.at(6, 21.86, 6, velocity);
  expect(velocity).toEqual({ x: 0, z: 1 });
});
