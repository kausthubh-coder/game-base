import { describe, expect, test } from 'bun:test';
import { cell } from './board.sim.ts';
import { findFarms } from './farms.sim.ts';
import { storedOf } from './goods.sim.ts';
import {
  guidedClick,
  guideSteps,
  guideText,
  guidedStroke,
  restoreOnLoad,
  savedStep,
  waitHint,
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

  test('wheat V3 has a water clock to pull its gates, and other lessons never ask', () => {
    const v3 = createLab('wheat', 'V3');
    v3.step(steps(20));
    expect(waitHint(v3.run, 'wheat')).toBeNull();
    const moss = createLab('moss', 'V1');
    moss.step(steps(60));
    expect(waitHint(moss.run, 'moss_fiber')).toBeNull();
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
