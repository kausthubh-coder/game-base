// The resource guard, the shared build's stamp, the leftovers list and the cleaner's plan.
import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { judge, waitForRoom } from './room.mjs';
import { sourceStamp } from './build.mjs';
import { seconds } from '../leftovers.mjs';
import { plan } from '../clean.mjs';

describe('room', () => {
  test('there is room at 35% memory and 3 GB disk, and not below either', () => {
    expect(judge({ free: 35, disk: 3 }).ok).toBe(true);
    expect(judge({ free: 34, disk: 50 })).toEqual({ ok: false, why: '34% memory free, under 35%' });
    expect(judge({ free: 80, disk: 2.5 }).why).toBe('2.5 GB disk free, under 3 GB');
    expect(judge({ free: 10, disk: 1 }).why).toContain(' and ');
  });

  test('it waits while there is no room, says why, and goes on when there is', async () => {
    // verify runs this inside a held slot, where the guard only warns: take the flags away for this test.
    const saved = { SLOT_HELD: process.env.SLOT_HELD, ROOM_SKIP: process.env.ROOM_SKIP };
    delete process.env.SLOT_HELD; delete process.env.ROOM_SKIP;
    try {
      const said = [];
      const samples = [{ free: 20, disk: 10 }, { free: 22, disk: 10 }, { free: 50, disk: 10 }];
      const result = await waitForRoom('a test', { log: (s) => said.push(s), sample: () => samples.shift(), every: 1 });
      expect(result.forced).toBeUndefined();
      expect(said.filter((s) => s.includes('waiting before starting a test'))).toHaveLength(2);
      expect(said.at(-1)).toContain('room now, starting a test');
    } finally {
      for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  });

  test('inside a held slot it warns once and does not wait', async () => {
    const before = process.env.SLOT_HELD;
    process.env.SLOT_HELD = '1';
    try {
      const said = [];
      const result = await waitForRoom('a test', { log: (s) => said.push(s), sample: () => ({ free: 5, disk: 10 }), every: 1 });
      expect(result.forced).toBe(true);
      expect(said).toHaveLength(1);
    } finally {
      if (before === undefined) delete process.env.SLOT_HELD; else process.env.SLOT_HELD = before;
    }
  });
});

describe('shared build stamp', () => {
  test('it changes when a build input changes and not when another file does', () => {
    const dir = mkdtempSync(join(tmpdir(), 'stamp-'));
    try {
      spawnSync('git', ['init', '-q'], { cwd: dir });
      mkdirSync(join(dir, 'src'));
      mkdirSync(join(dir, 'docs'));
      writeFileSync(join(dir, 'src/a.ts'), 'one');
      writeFileSync(join(dir, 'docs/a.md'), 'one');
      const first = sourceStamp(dir);
      expect(sourceStamp(dir)).toBe(first);
      writeFileSync(join(dir, 'docs/a.md'), 'two, longer');
      expect(sourceStamp(dir)).toBe(first);
      writeFileSync(join(dir, 'src/a.ts'), 'two, longer');
      const second = sourceStamp(dir);
      expect(second).not.toBe(first);
      writeFileSync(join(dir, '.env.local'), 'VITE_X=1');
      expect(sourceStamp(dir)).not.toBe(second);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('leftovers', () => {
  test('ps elapsed times read as seconds', () => {
    expect(seconds('05:07')).toBe(307);
    expect(seconds('01:00:00')).toBe(3600);
    expect(seconds('17-20:20:11')).toBe(17 * 86400 + 20 * 3600 + 20 * 60 + 11);
  });
});

describe('clean', () => {
  test('it removes builds and older shared builds, and keeps builds in evidence folders', () => {
    const dir = mkdtempSync(join(tmpdir(), 'clean-'));
    try {
      const site = (path) => { mkdirSync(join(dir, path, 'assets/fingerprinted'), { recursive: true }); writeFileSync(join(dir, path, 'index.html'), ''); };
      site('dist'); site('dist-drag'); site('dist-beta-help-58446565'); site('dist-sight'); site('.artifacts/play/site'); site('.artifacts/beta-final/runtime');
      for (const [stamp, age] of [['aaaaaaaaaaaa', 3], ['bbbbbbbbbbbb', 2], ['cccccccccccc', 1]]) {
        site(`.artifacts/builds/${stamp}`);
        const built = join(dir, '.artifacts/builds', stamp, '.built');
        writeFileSync(built, '');
        const t = new Date(Date.now() - age * 3600000);
        utimesSync(built, t, t);
      }
      // A server is serving dist-sight: it stays.
      const { remove, kept } = plan(dir, { running: `bun tools/serve.mjs ${join(dir, 'dist-sight')} 5400\n` });
      const names = remove.map((r) => r.path.slice(dir.length + 1)).sort();
      expect(names).toEqual(['.artifacts/builds/aaaaaaaaaaaa', '.artifacts/play/site', 'dist', 'dist-drag']);
      expect(kept.map((k) => k.path.slice(dir.length + 1)).sort()).toEqual(['.artifacts/beta-final/runtime', 'dist-beta-help-58446565', 'dist-sight']);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
