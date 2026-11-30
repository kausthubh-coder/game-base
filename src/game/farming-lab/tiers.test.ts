import { describe, expect, test } from 'bun:test';
import { SIZE, cell } from './board.sim.ts';
import { ripe } from './crops.sim.ts';
import { createHand } from './hand.sim.ts';
import { createLab, type Lab } from './lab.sim.ts';
import { MEADOWS, type MeadowId } from './meadows.sim.ts';
import { DIAL, steps } from './numbers.sim.ts';
import { counted, formatRow, tierRow } from './tiers.sim.ts';

const ids = Object.keys(MEADOWS) as MeadowId[];

/** True once the farm's producer gave, or a crop the build planted stands ripe. */
function answered(lab: Lab, id: MeadowId) {
  if (counted(id, lab.s.made as never) > 0) return true;
  for (let i = 0; i < SIZE; i++)
    if (ripe(lab.s.tiles[i]) && lab.run.pristine.tiles[i].plant !== 'wheat') return true;
  return false;
}

describe('check 3: V1 of every lesson', () => {
  test.each(ids)('%s: at most 2 strokes, and an answer within 30 s of the second', (id) => {
    const lab = createLab(id, 'V1');
    expect(lab.s.strokes).toBeGreaterThan(0);
    expect(lab.s.strokes).toBeLessThanOrEqual(2);
    // The Rootsnare has until the first nightfall.
    const limit = id === ('rootsnare' as MeadowId) ? DIAL.cycleDay + 1 : 30;
    let at = -1;
    for (let i = 1; i <= steps(limit); i++) {
      lab.step();
      if (answered(lab, id)) {
        at = i;
        break;
      }
    }
    expect(at).toBeGreaterThan(0);
    // The unbuilt meadow gives nothing of its kind in the same time.
    const bare = createLab(id);
    bare.step(steps(limit));
    expect(counted(id, bare.s.got as never)).toBe(0);
  });
});

/**
 * Farms whose ratio numbers alone cannot reach, reported and not rescued (the design's stop rule). Each still
 * runs, as a test that is expected to fail, so it turns red the day it passes.
 */
const REPORTED = new Set<MeadowId>(['rootsnare' as MeadowId]);

describe('check 5: tiers, all twelve', () => {
  const holds = (id: MeadowId) => {
    const row = tierRow(id);
    if (!row.holds) console.log(formatRow(row));
    expect(row.v1.goods).toBeGreaterThan(0);
    expect(row.v2.goods).toBeGreaterThanOrEqual(1.5 * row.v1.goods);
    expect(row.v3.goods).toBeGreaterThanOrEqual(1.5 * row.v2.goods);
    expect(row.v3.goods).toBeGreaterThanOrEqual(3 * row.v1.goods);
    expect(row.v3.build + row.v3.hand).toBe(0);
  };
  for (const id of ids)
    (REPORTED.has(id) ? test.failing : test)(
      `${id}: V1 above 0, V2 1.5 x V1, V3 1.5 x V2 and 3 x V1, V3 with no strokes${REPORTED.has(id) ? ' (reported: fails)' : ''}`,
      () => holds(id),
    );
});

/** Five minutes with the standard hand of a tier; the moss that reached a hand or chest. */
function moss(lab: Lab, tier: 'V1' | 'V2' | 'V3') {
  const hand = createHand(lab, tier, 'moss_fiber');
  for (let i = 1; i <= steps(300); i++) {
    lab.step();
    if (i % steps(60) === 0) hand.visit();
  }
  return lab.s.got.moss_fiber;
}

describe('Mossling designs', () => {
  test('check 6: the open stone, the roofed stone and the drained row all make moss; the row makes most', () => {
    const open = moss(createLab('moss', 'V1'), 'V1');
    const roofedLab = createLab('moss');
    roofedLab.stroke({ tool: 'stone', tiles: [cell(4, 3)] });
    roofedLab.stroke({ tool: 'roof', tiles: [cell(4, 3)] });
    const roofed = moss(roofedLab, 'V1');
    const row = moss(createLab('moss', 'V3'), 'V3');
    for (const n of [open, roofed, row]) expect(n).toBeGreaterThan(0);
    expect(open).toBeLessThanOrEqual(row);
    expect(roofed).toBeLessThanOrEqual(row);
  });

  test('check 7: eight stones that touch make no more moss than four with gaps', () => {
    const gaps = createLab('moss', 'V3');
    const packed = createLab('moss', 'V3', (g) => {
      for (let x = 5; x <= 12; x++) g.set(x, 3, { surface: 'stone', cover: 'roof' });
    });
    gaps.step(steps(300));
    packed.step(steps(300));
    expect(packed.s.made.moss_fiber).toBeGreaterThan(0);
    expect(packed.s.made.moss_fiber).toBeLessThanOrEqual(gaps.s.made.moss_fiber);
  });
});
