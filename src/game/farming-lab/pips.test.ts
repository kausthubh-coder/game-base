import { describe, expect, test } from 'bun:test';
import { cell } from './board.sim.ts';
import { TARGET_ROW, findFarms } from './farms.sim.ts';
import { fillStore, stored } from './goods.sim.ts';
import { createHand } from './hand.sim.ts';
import { createLab, type Lab } from './lab.sim.ts';
import { MEADOWS, type MeadowId, type Tier } from './meadows.sim.ts';
import { CAMPAIGN_PROFILE, HAND, LAB_PROFILE, darkAt, steps } from './numbers.sim.ts';
import { blankTiles, createRun, play, stepRun } from './lab.sim.ts';
import { skip } from './skip.sim.ts';
import type { Profile } from './numbers.sim.ts';

/** A spring, a ditch, a sown wheat tile and a planted carrot on its damp bank, with no creature about. */
function crops(profile: Profile) {
  const tiles = blankTiles();
  tiles[cell(0, 6)].surface = 'spring';
  for (let x = 1; x <= 8; x++) tiles[cell(x, 6)].surface = 'ditch';
  const r = createRun(tiles, 'day', undefined, 'test', { profile });
  const wheat = cell(5, 5),
    carrot = cell(6, 5);
  play(r, { tool: 'sow', tiles: [wheat] });
  play(r, { tool: 'plant', plant: 'carrot', tiles: [carrot] });
  const lab = {
    s: r.s,
    step: (n: number) => {
      for (let i = 0; i < n; i++) stepRun(r);
    },
    skip: (light: number, dark: number) => skip(r, light, dark),
  };
  return { lab, wheat, carrot };
}

/** Five minutes of a reference build with the standard hand. */
function tended(id: MeadowId, tier: Tier, seconds = HAND.run) {
  const lab = createLab(id, tier);
  const hand = createHand(lab, tier, MEADOWS[id].good);
  for (let i = 1; i <= steps(seconds); i++) {
    lab.step();
    if (i % steps(HAND.visitEvery) === 0) hand.visit();
  }
  return lab;
}

/** The pips of a build: its farms of the lesson's good, read together. */
function buildPips(lab: Lab, id: MeadowId) {
  const row = TARGET_ROW[MEADOWS[id].good]!;
  const fiveMin = findFarms(lab.s)
    .filter((f) => TARGET_ROW[f.good] === row)
    .reduce((n, f) => n + f.perMinute * 5, 0);
  let pips = 0;
  for (let p = 0; p < 3; p++) if (fiveMin >= LAB_PROFILE.pips[row][p] - 1e-9) pips = p + 1;
  return pips;
}

// Builds that make a good less often than once a hold never read as living (reported, farming-campaign.md 1.8).
const SLOW = new Set(['gearling V1', 'bramble V1', 'bramble V2']);

describe('pips: each reference build earns exactly its own', () => {
  for (const id of Object.keys(MEADOWS) as MeadowId[])
    for (const [k, tier] of (['V1', 'V2', 'V3'] as const).entries())
      (SLOW.has(`${id} ${tier}`) ? test.failing : test)(`${id} ${tier} earns ${k + 1}`, () => {
        expect(buildPips(tended(id, tier), id)).toBe(k + 1);
      });
});

describe('the campaign profile', () => {
  test('night runs from dusk to dawn of the game day', () => {
    expect(darkAt(0.8)).toBe(true);
    expect(darkAt(0.1)).toBe(true);
    expect(darkAt(0.5)).toBe(false);
    expect(darkAt(0.23)).toBe(false);
    expect(darkAt(0.73)).toBe(true);
  });

  test('wheat sown at dawn on damp, sunlit soil is ripe by dusk, and a carrot takes two days of light', () => {
    const { lab, wheat, carrot } = crops(CAMPAIGN_PROFILE);
    // A wheat step is 200 s of damp sun: 600 s to ripe, the light half of a 1,200 s day.
    lab.step(steps(599));
    expect(lab.s.tiles[wheat].stage).toBe(2);
    lab.step(steps(2));
    expect(lab.s.tiles[wheat].stage).toBe(3);
    expect(lab.s.tiles[carrot].stage).toBe(0);
    lab.step(steps(600));
    expect(lab.s.tiles[carrot].stage).toBe(1);
    // In the lab both are as they were: wheat in 12 s, a carrot planted grown.
    const quick = crops(LAB_PROFILE);
    expect(quick.lab.s.tiles[quick.carrot].stage).toBe(1);
    quick.lab.step(steps(12.05));
    expect(quick.lab.s.tiles[quick.wheat].stage).toBe(3);
  });

  test('a farm in the campaign stays living for three game days with nothing made', () => {
    const r = createRun(blankTiles(), 'day', undefined, 'test', { profile: CAMPAIGN_PROFILE });
    expect(r.profile.hold).toBe(3 * 1200);
    expect(r.profile.pipsWindow).toBe(1200);
    expect(r.cropScale).toBe(50);
  });
});

describe('skipped time', () => {
  /** The Mossling row's third build after five minutes, its big chest emptied. */
  function row() {
    const lab = createLab('moss', 'V3');
    lab.step(steps(300));
    const chest = cell(5, 2);
    fillStore(lab.run, chest, {});
    return { lab, chest };
  }

  test('a skip of 300 s on the Mossling row pays within 20 percent of stepping 300 s', () => {
    const stepped = row();
    stepped.lab.step(steps(300));
    const skipped = row();
    const paid = skipped.lab.skip(300, 0);
    const a = stored(stepped.lab.run, stepped.chest),
      b = stored(skipped.lab.run, skipped.chest);
    console.log(`Mossling row: 300 s stepped puts ${a} in the chest, a 300 s skip pays ${b}`);
    expect(paid.length).toBe(1);
    expect(a).toBeGreaterThan(0);
    expect(Math.abs(b - a)).toBeLessThanOrEqual(0.2 * a);
    // The farm keeps its pips through the skip.
    const before = findFarms(stepped.lab.s)[0].pips;
    expect(findFarms(skipped.lab.s)[0].pips).toBe(before);
  });

  test('on its first build, which waits on a hand, a skip pays nothing', () => {
    const lab = createLab('moss', 'V1');
    const hand = createHand(lab, 'V1', 'moss_fiber');
    for (let i = 1; i <= steps(300); i++) {
      lab.step();
      if (i % steps(60) === 0) hand.visit();
    }
    const got = lab.s.got.moss_fiber;
    expect(lab.skip(300, 0)).toEqual([]);
    expect(lab.s.got.moss_fiber).toBe(got);
  });

  test('a skip in the dark pays a day farm nothing, and crops gain only the sunlit seconds', () => {
    const { lab, chest } = row();
    expect(lab.skip(0, 300)).toEqual([]);
    expect(stored(lab.run, chest)).toBe(0);
    const { lab: field, wheat } = crops(LAB_PROFILE);
    field.skip(0, 60);
    expect(field.s.tiles[wheat].stage).toBe(0);
    field.skip(8.05, 0);
    expect(field.s.tiles[wheat].stage).toBe(2);
  });
});
