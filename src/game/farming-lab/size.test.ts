import { describe, expect, test } from 'bun:test';
import { spawnActor } from './actors.sim.ts';
import { LAB_GRID, makeGrid, type Grid, type Tile } from './board.sim.ts';
import { give } from './goods.sim.ts';
import { createRun, stepRun } from './lab.sim.ts';
import { Ground, MEADOWS, type MeadowId } from './meadows.sim.ts';
import { refresh, type Run, type Species } from './state.sim.ts';

/**
 * The campaign's land is 128 by 48 tiles (docs/round-nov29/farming-campaign.md, 1.1 and 1.5). This board is 32
 * lab meadows side by side, 8 across and 4 down, each at its third build with its cast, so every rule runs on it
 * at once.
 */
function tiledLand(cols = 8, rows = 4): Run {
  const g = makeGrid(cols * LAB_GRID.width, rows * LAB_GRID.depth);
  const ids = Object.keys(MEADOWS) as MeadowId[];
  const tiles: Tile[] = new Array(g.size),
    untouched: Tile[] = new Array(g.size);
  const slots: { id: MeadowId; to: (i: number) => number }[] = [];
  for (let k = 0; k < cols * rows; k++) {
    const id = ids[k % ids.length],
      m = MEADOWS[id];
    const ox = (k % cols) * LAB_GRID.width,
      oz = Math.floor(k / cols) * LAB_GRID.depth;
    const to = (i: number) => g.cell(ox + (i % LAB_GRID.width), oz + Math.floor(i / LAB_GRID.width));
    const ground = new Ground();
    m.ground(ground);
    const before = structuredClone(ground.tiles);
    m.v3(ground);
    for (let i = 0; i < LAB_GRID.size; i++) {
      tiles[to(i)] = ground.tiles[i];
      untouched[to(i)] = before[i];
    }
    slots.push({ id, to });
  }
  const r = createRun(tiles, 'cycle', untouched, 'tiled', { grid: g });
  for (const { id, to } of slots) {
    const m = MEADOWS[id];
    for (const [kind, x, z, fields = {}] of [...(m.actors ?? []), ...(m.cast?.V3 ?? [])]) {
      const moved: Record<string, unknown> = { ...fields };
      for (const key of ['home', 'post', 'post2'] as const)
        if (typeof moved[key] === 'number' && (moved[key] as number) >= 0) moved[key] = to(moved[key] as number);
      spawnActor(r, kind, to(LAB_GRID.cell(x, z)), moved);
    }
    for (const [kind, [x, z]] of Object.entries(m.spawns ?? {}) as [Species, [number, number]][])
      r.s.spawns[kind] ??= to(LAB_GRID.cell(x, z));
  }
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
    expect(perSecond).toBeGreaterThanOrEqual(8000);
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
