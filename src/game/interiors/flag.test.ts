import { expect, test } from 'bun:test';
import { interiorLook } from './flag.ts';

test('rooms are 3D unless the address asks otherwise', () => {
  expect(interiorLook('')).toBe('3d');
  expect(interiorLook('?quality=low')).toBe('3d');
  expect(interiorLook('?interiors=3d')).toBe('3d');
  expect(interiorLook('?interiors=2d')).toBe('2d');
  expect(interiorLook('?a=1&interiors=off')).toBeNull();
});
