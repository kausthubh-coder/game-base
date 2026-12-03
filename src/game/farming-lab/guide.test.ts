import { describe, expect, test } from 'bun:test';
import { cell } from './board.sim.ts';
import { findFarms } from './farms.sim.ts';
import { storedOf } from './goods.sim.ts';
import {
  clearOfMarker,
  guidedClick,
  guideSteps,
  guideText,
  guidedStroke,
  restoreOnLoad,
  savedStep,
  waitHint,
  watchText,
} from './guide.sim.ts';
import { createLab } from './lab.sim.ts';
import { MEADOWS, type MeadowId } from './meadows.sim.ts';
import { steps } from './numbers.sim.ts';
import type { Stroke } from './strokes.sim.ts';

const ids = Object.keys(MEADOWS) as MeadowId[];
const one = (tool: Stroke['tool'], tile: number): Stroke => ({ tool, tiles: [tile] });

describe('the lab page guide', () => {
  test('check 3 on the page: each V1 is at most two clicks on the gold tile, and builds the authored V1', () => {
    for (const id of ids) {
      const guide = guideSteps(MEADOWS[id].v1);
      expect(guide.length, id).toBeLessThanOrEqual(2);
      const lab = createLab(id);
      for (const step of guide) {
        // The gold marker sits on the step's first tile; the page's own tool would stroke that tile alone.
        const gold = step.stroke.tiles[0];
        const played = guidedStroke(step, step.tool, gold, one('dig', gold));
        expect(played.step).toBe(true);
        expect(lab.stroke(played.stroke!), `${id} ${step.tool}`).toBe('');
      }
      expect(lab.s.strokes, id).toBe(guide.length);
      expect(lab.s.tiles, id).toEqual(createLab(id, 'V1').s.tiles);
    }
  });

  test('a click with another tool plays that tool and leaves the step up', () => {
    const [step] = guideSteps(MEADOWS.moss.v1);
    const own = one('dig', step.stroke.tiles[0]);
    expect(guidedStroke(step, 'inspect', step.stroke.tiles[0], null)).toEqual({ stroke: null, step: false });
    expect(guidedStroke(step, 'dig', cell(0, 0), own)).toEqual({ stroke: own, step: false });
  });

  test('the instruction names the step’s tool, whatever tool is in hand', () => {
    const label = (id: string) => ({ dig: 'Dig', sow: 'Sow wheat' })[id] ?? id;
    const [dig, sow] = guideSteps(MEADOWS.wheat.v1);
    expect(guideText(dig, 2, label)).toBe('Build the first farm: use Dig on the gold tile, for its line of 4 (2 to go).');
    expect(guideText(sow, 1, label)).toContain('use Sow wheat');
    expect(guideText(guideSteps(MEADOWS.bees.v1)[0], 1, label)).toBe('Build the first farm: use beebox on the gold tile (1 to go).');
  });

  test('the feedback names the tool that played the stroke, not the next step’s tool', () => {
    // docs/bugs/farming-lab-guide-confirms-next-tool.md: Dig on the wheat ditch said "Sow wheat."
    for (const [id, first] of [['wheat', 'Dig'], ['kitchen', 'Stove']] as const) {
      const lab = createLab(id);
      const [step] = guideSteps(MEADOWS[id].v1);
      const gold = step.stroke.tiles[0];
      const click = guidedClick(step, { id: step.tool, label: first }, gold, one('dig', gold), (st) => lab.stroke(st));
      expect(click, id).toEqual({ advanced: true, feedback: `${first}.` });
    }
    // A stroke the rules refuse says why, and leaves the step up.
    const lab = createLab('wheat');
    const [step] = guideSteps(MEADOWS.wheat.v1);
    const refused = guidedClick(step, { id: 'dig', label: 'Dig' }, step.stroke.tiles[0], null, () => 'No.');
    expect(refused).toEqual({ advanced: false, feedback: 'No.' });
    expect(guidedClick(step, { id: 'inspect', label: 'Look' }, 0, null, (st) => lab.stroke(st))).toBeNull();
  });

  test('the closing line names only the builds still to see', () => {
    // An earlier note: V3 loaded still said "Load V2 or V3".
    expect(watchText('bread', 'none')).toBe('Watch the bread come. Load V2 or V3 to see the better builds.');
    expect(watchText('bread', 'V1')).toContain('Load V2 or V3');
    expect(watchText('bread', 'V2')).toBe('Watch the bread come. Load V3 to see the best build.');
    expect(watchText('bread', 'V3')).toBe('Watch the bread come. This is its best build.');
    expect(watchText('bread', 'V3')).not.toContain('Load');
  });

  test('a tag over the gold marker moves the short way out of it, past the other tags', () => {
    // docs/bugs/farming-lab-kitchen-guide-arrow-covered.md: the 0/40 and Hobb's tag covered the arrow.
    const marker = { left: 100, right: 124, top: 200, bottom: 230 };
    const box = (left: number, right: number, top: number, bottom: number) => ({ left, right, top, bottom });
    // The chest's 0/40 over the arrow's top goes up; a tag over its foot goes down; a tag beside it stays.
    expect(clearOfMarker([box(95, 130, 190, 206)], marker)).toEqual([-8]);
    expect(clearOfMarker([box(80, 150, 222, 238)], marker)).toEqual([10]);
    expect(clearOfMarker([box(124, 160, 205, 220), box(95, 130, 170, 200)], marker)).toEqual([0, 0]);
    // Two tags over the arrow's top both go up, one above the other, not on top of each other.
    const kitchen = [box(90, 140, 196, 212), box(98, 128, 198, 214)];
    const dy = clearOfMarker(kitchen, marker);
    const moved = kitchen.map((b, i) => ({ ...b, top: b.top + dy[i], bottom: b.bottom + dy[i] }));
    for (const b of moved) expect(b.bottom).toBeLessThanOrEqual(marker.top - 2);
    expect(moved[1].bottom <= moved[0].top - 2 || moved[0].bottom <= moved[1].top - 2).toBe(true);
  });

  test('a reload opens the saved meadow, with its build and guide step', () => {
    // A plain address, and an address naming the saved build, open the save.
    expect(restoreOnLoad({ build: 'none', guide: 1 }, null, false)).toBe(true);
    expect(restoreOnLoad({ build: 'V3' }, 'V3', false)).toBe(true);
    // Another build in the address, a replay with skip, or nothing saved: fresh.
    expect(restoreOnLoad({ build: 'V2' }, 'V3', false)).toBe(false);
    expect(restoreOnLoad({ build: 'V3' }, 'V3', true)).toBe(false);
    expect(restoreOnLoad(null, null, false)).toBe(false);
    expect(savedStep({ guide: 1 }, 2)).toBe(1);
    expect(savedStep({ guide: 5 }, 2)).toBe(2);
    expect(savedStep({}, 2)).toBe(0);
    expect(savedStep(null, 2)).toBe(0);
  });
});

describe('what to do when the wheat waits', () => {
  test('wheat V2: ripe furrows point at their floodgate, and pulling it sends the wheat to the chest', () => {
    const lab = createLab('wheat', 'V2');
    expect(waitHint(lab.run, 'wheat')).toBeNull();
    lab.step(steps(13));
    const hint = waitHint(lab.run, 'wheat')!;
    expect(hint.tool).toBe('pull');
    expect(lab.s.tiles[hint.tile].part).toBe('gate');
    expect(hint.text).toContain('Pull');
    expect(lab.stroke({ tool: 'pull', tiles: [hint.tile] })).toBe('');
    lab.step(steps(15));
    expect(storedOf(lab.run, cell(12, 6), 'wheat')).toBeGreaterThan(0);
  });

  test('wheat V1: ripe wheat on the bank says to cut it', () => {
    const lab = createLab('wheat', 'V1');
    lab.step(steps(20));
    const hint = waitHint(lab.run, 'wheat')!;
    expect(hint.tool).toBe('gather');
    expect(lab.s.tiles[hint.tile].plant).toBe('wheat');
    expect(lab.stroke({ tool: 'harvest', tiles: [hint.tile] })).toBe('');
    expect(lab.s.bag.wheat).toBeGreaterThan(0);
  });

  test('Mossling V1: the first loose fiber is the gold tile, until it is picked up', () => {
    // docs/bugs/farming-lab-moss-pickup-hint.md: after the first drop the guide still said to watch.
    const lab = createLab('moss', 'V1');
    expect(waitHint(lab.run, 'moss_fiber', 0, 'moss fiber')).toBeNull();
    while (!lab.s.goods.some((g) => g.at >= 0 && !g.rolling) && lab.s.tick < steps(120)) lab.step();
    const hint = waitHint(lab.run, 'moss_fiber', 0, 'moss fiber')!;
    expect(hint.text).toBe('A moss fiber is loose. Use Pick up on the gold tile to take it.');
    expect(hint.tool).toBe('gather');
    expect(lab.s.goods.find((g) => g.at === hint.tile)?.item).toBe('moss_fiber');
    expect(lab.stroke({ tool: 'pickup', tiles: [hint.tile] })).toBe('');
    expect(lab.s.got.moss_fiber).toBeGreaterThan(0);
    // With one in the bag, the next fiber is the player's to find: no more hint.
    lab.step(steps(60));
    expect(waitHint(lab.run, 'moss_fiber', lab.s.got.moss_fiber, 'moss fiber')).toBeNull();
  });

  test('every lesson’s V1 asks to pick up only goods that lie still on land', () => {
    for (const id of ids) {
      const lab = createLab(id, 'V1');
      for (let k = 0; k < 120; k++) {
        lab.step(steps(1));
        const hint = waitHint(lab.run, MEADOWS[id].good, 0);
        if (!hint || hint.tool !== 'gather' || lab.s.tiles[hint.tile].plant === 'wheat') continue;
        const g = lab.s.goods.find((good) => good.at === hint.tile)!;
        expect(g.rolling || g.held !== 0 || lab.run.land.water[g.at] !== 0, `${id} at ${k} s`).toBe(false);
      }
    }
  });

  test('wheat V3 has a water clock to pull its gates, and other lessons never ask', () => {
    const v3 = createLab('wheat', 'V3');
    v3.step(steps(20));
    expect(waitHint(v3.run, 'wheat')).toBeNull();
    const moss = createLab('moss', 'V1');
    moss.step(steps(60));
    // Once one is in the bag, a moss farm never waits on a hand.
    expect(waitHint(moss.run, 'moss_fiber', 1)).toBeNull();
  });
});

describe('the rate tag reads the lesson’s good', () => {
  test('Bramble V3 shows tusk tips, at 3:20 and at 5 minutes', () => {
    const lab = createLab('bramble', 'V3');
    for (const at of [200, 300]) {
      lab.step(steps(at) - lab.s.tick);
      const farms = findFarms(lab.s);
      expect(farms.length, `${at} s`).toBeGreaterThan(0);
      for (const f of farms) expect(f.tag.good, `${at} s`).toBe('tusk_tip');
      expect(farms[0].pips).toBeGreaterThan(0);
    }
  });
});
