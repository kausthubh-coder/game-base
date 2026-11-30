import { describe, expect, test } from 'bun:test';
import { cell, within } from './board.sim.ts';
import { findFarms, madeAndGot } from './farms.sim.ts';
import { createHand } from './hand.sim.ts';
import { createLab, type Lab } from './lab.sim.ts';
import { MEADOWS, type MeadowId, type Tier } from './meadows.sim.ts';
import { FARMS, steps } from './numbers.sim.ts';
import { emptyCounts } from './state.sim.ts';
import { measure } from './tiers.sim.ts';

/** Runs a lab with the standard hand for `seconds`. */
function tend(lab: Lab, tier: Tier, seconds: number) {
  const hand = createHand(lab, tier, 'moss_fiber');
  for (let i = 1; i <= steps(seconds); i++) {
    lab.step();
    if (i % steps(60) === 0) hand.visit();
  }
  return lab;
}

describe('events', () => {
  test('check 22: "your first farm" passes for the open stone, the roofed stone and the drained row', () => {
    const open = tend(createLab('moss', 'V1'), 'V1', 120);
    const roofed = createLab('moss');
    roofed.stroke({ tool: 'stone', tiles: [cell(4, 3)] });
    roofed.stroke({ tool: 'roof', tiles: [cell(4, 3)] });
    tend(roofed, 'V1', 120);
    const row = tend(createLab('moss', 'V3'), 'V3', 120);
    for (const lab of [open, roofed, row]) expect(madeAndGot(lab.s, 'moss_fiber')).toBe(true);
  });

  test('check 22: moss shed on a damp shaded stone the meadow started with is not earned', () => {
    const lab = createLab('moss', 'none', undefined, (g) => g.set(4, 3, { surface: 'stone', cover: 'tree' }));
    tend(lab, 'V1', 180);
    expect(lab.s.made.moss_fiber).toBeGreaterThan(0);
    expect(lab.s.got.moss_fiber).toBeGreaterThan(0);
    expect(madeAndGot(lab.s, 'moss_fiber')).toBe(false);
  });

  test('a player within 6 tiles sees the Mossling give', () => {
    const lab = createLab('moss', 'V1');
    lab.s.watch = cell(5, 6);
    lab.step(steps(20));
    expect(lab.s.events.some((e) => e.kind === 'seen' && e.by === 'mossling')).toBe(true);
  });
});

describe('farms by counting', () => {
  // Each V2 with the standard hand, two and then four periods in. A farm is the one holding the tiles where the
  // lesson's good was made; its main good may be another (Bramble threshes wheat where he leaves tips), and a
  // meadow's own farms (the kitchen's wheat field) are left out. The Rootsnare under the Cycle dial makes no rope
  // in the minute after dawn, so it is not a living farm by 60 s periods: reported, an expected failure.
  const GAPPY = new Set<MeadowId>(['rootsnare']);
  for (const id of Object.keys(MEADOWS) as MeadowId[])
    (GAPPY.has(id) ? test.failing : test)(`check 23: ${id} V2 registers as one farm at its origin`, () => {
      const good = MEADOWS[id].good;
      const lab = createLab(id, 'V2');
      const hand = createHand(lab, 'V2', good);
      const run = (seconds: number) => {
        for (let i = 1; i <= steps(seconds); i++) {
          lab.step();
          if (lab.s.tick % steps(60) === 0) hand.visit();
        }
      };
      const madeAt = () =>
        lab.s.events
          .filter((e) => e.kind === 'made' && (e.item === good || (good === 'carrot_seeds' && e.item === 'sunroot_seeds')))
          .map((e) => e.at);
      // Joined to where the good was made, as the count joins tiles.
      const mine = (f: { tiles: number[] }) => madeAt().some((t) => f.tiles.some((u) => within(t, u, FARMS.join)));
      run(100);
      // Two periods in, it has not yet made goods in each of the last three.
      expect(findFarms(lab.s).filter(mine)).toHaveLength(0);
      run(100);
      const farms = findFarms(lab.s).filter(mine);
      // One farm, and it lies where the producer made its goods.
      expect(farms).toHaveLength(1);
    });

  test('check 23: moving the chest makes no second farm, and with the water cut the farm is gone after one period', () => {
    const lab = createLab('moss', 'V2');
    tend(lab, 'V2', 200);
    lab.s.stores[cell(9, 4)] = emptyCounts();
    expect(lab.stroke({ tool: 'clear', tiles: [cell(9, 4)] })).toBe('');
    expect(lab.stroke({ tool: 'deepen', tiles: [cell(8, 5)] })).toBe('');
    expect(lab.stroke({ tool: 'part', part: 'chest', face: 3, tiles: [cell(8, 5)] })).toBe('');
    lab.step(steps(200));
    expect(lab.s.got.moss_fiber).toBeGreaterThan(10);
    const farms = findFarms(lab.s);
    expect(farms).toHaveLength(1);
    expect(farms[0].origin).toBe(cell(8, 3));
    expect(farms[0].handsFree).toBe(true);
    expect(lab.stroke({ tool: 'clear', tiles: [cell(3, 4)] })).toBe('');
    lab.step(steps(61));
    expect(findFarms(lab.s)).toHaveLength(0);
  });

  test('pips: the drained row earns more pips than the hand-tended stone', () => {
    const v1 = tend(createLab('moss', 'V1'), 'V1', 240);
    const v3 = tend(createLab('moss', 'V3'), 'V3', 240);
    const [a] = findFarms(v1.s),
      [b] = findFarms(v3.s);
    expect(a.pips).toBeGreaterThanOrEqual(1);
    expect(b.pips).toBeGreaterThan(a.pips);
    expect(b.tag.perMinute).toBeGreaterThan(0);
  });
});

describe('the same run gives the same result', () => {
  test('check 24: the same build gives the same event list twice', () => {
    const a = measure('moss', 'V3'),
      b = measure('moss', 'V3');
    expect(a).toEqual(b);
    const x = tend(createLab('moss', 'V1'), 'V1', 300),
      y = tend(createLab('moss', 'V1'), 'V1', 300);
    expect(JSON.stringify(x.s.events)).toBe(JSON.stringify(y.s.events));
  });

  test('check 24: save in mid-cycle, load, and the next 600 steps match', () => {
    const a = createLab('moss', 'V3');
    a.step(steps(47.35));
    const saved = JSON.parse(JSON.stringify(a.save()));
    const b = createLab('moss', 'V3');
    b.load(saved);
    a.step(600);
    b.step(600);
    expect(JSON.stringify(b.s)).toBe(JSON.stringify(a.s));
  });
});
