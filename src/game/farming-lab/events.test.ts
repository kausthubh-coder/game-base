import { describe, expect, test } from 'bun:test';
import { cell, within } from './board.sim.ts';
import { findFarms, madeAndGot } from './farms.sim.ts';
import { createHand } from './hand.sim.ts';
import { createLab, type Lab } from './lab.sim.ts';
import { MEADOWS, type MeadowId, type Tier } from './meadows.sim.ts';
import { FARMS, LAB_PROFILE, steps } from './numbers.sim.ts';
import { fillStore } from './goods.sim.ts';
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
  // Each V2 with the standard hand. A farm is living once it has made earned goods in two different periods and
  // stays living until it makes nothing for one hold (farming-campaign.md, 1.8 and 4.1). The farm of a lesson is
  // the one holding the tiles where the lesson's good was made; its main good may be another (Bramble threshes
  // wheat where he leaves tips), and a meadow's own farms (the kitchen's wheat field) are left out.
  for (const id of Object.keys(MEADOWS) as MeadowId[])
    test(`check 23: ${id} V2 registers as one farm at its origin`, () => {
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
          .filter((e) => e.kind === 'made' && e.earned && (e.item === good || (good === 'carrot_seeds' && e.item === 'sunroot_seeds')))
          .map((e) => e.at);
      // Joined to where the good was made, as the count joins tiles.
      const mine = (f: { tiles: number[] }) => madeAt().some((t) => f.tiles.some((u) => within(t, u, FARMS.join)));
      run(30);
      // Inside its first period it has not yet made goods in two.
      expect(findFarms(lab.s).filter(mine)).toHaveLength(0);
      run(170);
      const farms = findFarms(lab.s).filter(mine);
      // One farm, and it lies where the producer made its goods.
      expect(farms).toHaveLength(1);
      expect(madeAt().some((t) => within(t, farms[0].origin, FARMS.join))).toBe(true);
    });

  test('check 23: moving the chest makes no second farm, and with the water cut the farm is gone after one hold', () => {
    const lab = createLab('moss', 'V2');
    tend(lab, 'V2', 200);
    fillStore(lab.run, cell(9, 4), {});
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
    // Still living a minute later: one quiet minute is not the end of a farm.
    lab.step(steps(61));
    expect(findFarms(lab.s)).toHaveLength(1);
    // Gone one hold after its last tuft.
    let gone = -1;
    for (let i = 1; i <= steps(240) && gone < 0; i++) {
      lab.step();
      if (!findFarms(lab.s).length) gone = lab.s.tick;
    }
    const lastMade = Math.max(...lab.s.events.filter((e) => e.kind === 'made' && e.earned).map((e) => e.tick));
    expect(gone).toBeGreaterThan(0);
    expect((gone - lastMade) / steps(1)).toBeCloseTo(LAB_PROFILE.hold, 0);
  });

  test('check 23: the Rootsnare under the Cycle dial stays living through the day, and moss on wild stones is no farm', () => {
    const snare = createLab('rootsnare', 'V2');
    const hand = createHand(snare, 'V2', 'vine_rope');
    let living = 0,
      looked = 0;
    for (let i = 1; i <= steps(600); i++) {
      snare.step();
      if (i % steps(60) === 0) hand.visit();
      if (i > steps(300) && i % steps(10) === 0) {
        looked++;
        if (findFarms(snare.s).some((f) => f.good === 'vine_rope')) living++;
      }
    }
    expect(living).toBe(looked);
    // A damp shaded stone the meadow started with: Mosslings shed there, and it is no farm.
    const wild = createLab('moss', 'none', undefined, (g) => g.set(4, 3, { surface: 'stone', cover: 'tree' }));
    tend(wild, 'V1', 300);
    expect(wild.s.made.moss_fiber).toBeGreaterThan(0);
    expect(findFarms(wild.s)).toHaveLength(0);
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
