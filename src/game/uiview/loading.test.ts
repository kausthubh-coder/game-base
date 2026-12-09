import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createLoadProgress, STAGES, type LoadStage } from './loading.ts';

describe('the loading bar', () => {
  test('the shares add up to the whole bar', () => {
    expect(STAGES.reduce((sum, s) => sum + s.share, 0)).toBeCloseTo(1, 9);
  });

  test('never full before done, whatever the stages report', () => {
    const p = createLoadProgress();
    for (const s of STAGES) for (const f of [0, 0.5, 1, 2, Infinity, NaN]) p.report(s.id, f);
    expect(p.value).toBeLessThan(1);
    p.done();
    expect(p.value).toBe(1);
  });

  test('never goes back: not for an earlier stage, not for a smaller fraction', () => {
    const p = createLoadProgress();
    const steps: [LoadStage, number][] = [['files', 0.5], ['art', 0.3], ['files', 1], ['art', 0.1], ['world', 0], ['views', 0.4], ['art', 1], ['views', 0.2], ['frame', 0.5]];
    let last = 0;
    for (const [stage, f] of steps) {
      p.report(stage, f);
      expect(p.value).toBeGreaterThanOrEqual(last);
      last = p.value;
    }
    expect(p.stage).toBe('frame');
  });

  test('a stage begins where the bar stands, so a late or early stage never makes it jump', () => {
    // main.ts takes over at 30% while the files' share runs to 62%: art starts at 30%, not at 62%.
    const p = createLoadProgress(0.3, 'files');
    p.report('art', 0);
    expect(p.value).toBeCloseTo(0.3, 9);
    p.report('art', 1);
    const artEnd = STAGES[0]!.share + STAGES[1]!.share;
    expect(p.value).toBeCloseTo(artEnd, 9);
  });

  test('a finished stage reaches its end of the bar', () => {
    const p = createLoadProgress();
    p.report('files', 1);
    expect(p.value).toBeCloseTo(STAGES[0]!.share, 9);
  });

  test('the page counts files with the same share as this table', () => {
    // index.html draws the files stage before any of the game's code runs, with its own copy of the share.
    const page = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');
    const share = /data-files-share="([\d.]+)"/.exec(page)?.[1];
    expect(Number(share)).toBe(STAGES[0]!.share);
  });
});
