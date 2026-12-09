import { describe, expect, test } from 'bun:test';
import { spawnActor } from './actors.sim.ts';
import type { Grid } from './board.sim.ts';
import { give } from './goods.sim.ts';
import { createRun, stepRun } from './lab.sim.ts';
import { refresh, type Run, type Species } from './state.sim.ts';
import { tiledMeadows } from './tiled.sim.ts';

/**
 * The campaign's land is 128 by 48 tiles (docs/round-nov29/farming-campaign.md, 1.1 and 1.5). This board is 32
 * lab meadows side by side, 8 across and 4 down, each at its third build with its cast, so every rule runs on it
 * at once.
 */
function tiledLand(cols = 8, rows = 4): Run {
  const m = tiledMeadows(cols, rows);
  const r = createRun(m.tiles, 'cycle', m.untouched, 'tiled', { grid: m.grid });
  for (const [kind, at, fields] of m.cast) spawnActor(r, kind, at, fields);
  for (const [kind, at] of Object.entries(m.spawns) as [Species, number][]) r.s.spawns[kind] ??= at;
  return r;
}

/** Free grass tiles, spread over the board. */
function grass(r: Run, g: Grid, n: number, every: number) {
  const out: number[] = [];
  for (let i = 0; i < g.size && out.length < n; i += every) {
    const t = r.s.tiles[i];
    if (t.surface === 'grass' && t.part === 'none' && t.plant === 'none' && t.cover === 'none' && !r.land.water[i]) out.push(i);
  }
  return out;
}

describe('the rules at the size of the land', () => {
  test('a 128 by 48 board with 40 creatures and 200 loose goods runs at least 8,000 steps a second', () => {
    const r = tiledLand();
    expect(r.g.width * r.g.depth).toBe(6144);
    // Mosslings to make 40 creatures, and 200 goods on free grass.
    const free = grass(r, r.g, 400, 7);
    for (const i of free.slice(200, 200 + Math.max(0, 40 - r.s.actors.length))) spawnActor(r, 'mossling', i);
    for (const i of free.slice(0, 200)) give(r, i, 'moss_fiber', 1, 'mossling', true);
    expect(r.s.actors.length).toBeGreaterThanOrEqual(40);
    expect(r.s.goods.length).toBeGreaterThanOrEqual(200);
    for (let i = 0; i < 200; i++) stepRun(r);
    // A whole day and night of the cycle dial.
    const n = 3600;
    const began = performance.now();
    for (let i = 0; i < n; i++) stepRun(r);
    const perSecond = n / ((performance.now() - began) / 1000);
    console.log(
      `128 x 48: ${Math.round(perSecond)} steps a second, ${r.s.actors.length} creatures, ${r.s.goods.length} loose goods, ${r.s.events.length} events`,
    );
    // GitHub's shared runners measured 6,388 to 9,969 steps a second for one commit (Dec 3-4), so there the floor
    // is 5,000: it still catches the rules getting twice as slow without failing on a busy runner.
    expect(perSecond).toBeGreaterThanOrEqual(process.env.CI ? 5000 : 8000);
  });

  test('working the 128 by 48 board out again with 30 lamps takes under 1 ms', () => {
    const r = tiledLand();
    let lamps = r.s.tiles.filter((t) => t.part === 'lamp').length;
    for (const i of grass(r, r.g, 60, 97)) {
      if (lamps >= 30) break;
      r.s.tiles[i].part = 'lamp';
      lamps++;
    }
    refresh(r);
    expect(r.land.lamps.length).toBeGreaterThanOrEqual(30);
    for (let i = 0; i < 20; i++) refresh(r);
    const n = 200;
    const began = performance.now();
    for (let i = 0; i < n; i++) refresh(r);
    const ms = (performance.now() - began) / n;
    console.log(`128 x 48: worked out again in ${ms.toFixed(3)} ms with ${r.land.lamps.length} lamps`);
    expect(ms).toBeLessThan(1);
  });

  test('a lamp lights its own square, as a pass over the board would', () => {
    const r = tiledLand(2, 1);
    for (const l of r.land.lamps)
      for (let j = 0; j < r.g.size; j++) if (r.g.within(l, j, 2)) expect(r.land.lamp[j]).toBe(1);
    let lit = 0;
    for (let j = 0; j < r.g.size; j++) if (r.land.lamp[j] && !r.land.lamps.some((l) => r.g.within(l, j, 2))) lit++;
    expect(lit).toBe(0);
  });
});
