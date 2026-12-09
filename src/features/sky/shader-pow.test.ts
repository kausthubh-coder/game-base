// A bug a playtest found (docs/bugs/round-world-dotted-lines.md): dark dotted strokes across Saltgate's paving
// and the river at dawn. The dawn light shafts took pow(1.0 - v, 0.8) where the interpolated v came out a hair
// over 1. pow() of a negative number is NaN in GLSL, and a NaN pixel blends to black. In these glowing shapes
// every pow() whose base is "1.0 minus something" keeps that base at 0 or over.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SHADERS = [resolve(import.meta.dir, 'phenomena.view.ts'), resolve(import.meta.dir, '../painted/shafts.ts')];

test('no glowing shape takes pow() of a base that can fall below zero', () => {
  for (const file of SHADERS) {
    const source = readFileSync(file, 'utf8');
    const bare = [...source.matchAll(/pow\(\s*1\.0\s*-[^,]*,/g)].map((m) => m[0]);
    expect(bare, file).toEqual([]);
  }
});
