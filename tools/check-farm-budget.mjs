// Load all authored V3 builds together through the campaign save reader. This is a rendering fixture.
// PLAY_PORT=<port> bun tools/check-farm-budget.mjs --dist <build> --save <campaign save> --out <dir>
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { LAB_GRID } from '../src/game/farming-lab/board.sim.ts';
import { createLab } from '../src/game/farming-lab/lab.sim.ts';
import { MEADOWS } from '../src/game/farming-lab/meadows.sim.ts';
import { steps } from '../src/game/farming-lab/numbers.sim.ts';
import { blankBoard, createBoard, gridOf, loadBoard, saveBoard } from '../src/game/farms/land.sim.ts';
import { turnsOf } from '../src/game/farms/sampler.sim.ts';
import { launchChrome, rendererOf } from './lib/chrome.mjs';

const { values: { dist, save, out } } = parseArgs({ options: {
  dist: { type: 'string' }, save: { type: 'string' }, out: { type: 'string' },
} });
const port = Number(process.env.PLAY_PORT);
assert(dist && save && out && port, 'Set PLAY_PORT and supply --dist, --save and --out');
mkdirSync(out, { recursive: true });

function buildFixture() {
  const raw = JSON.parse(readFileSync(save, 'utf8'));
  const farms = raw.game.systems.farms.land;
  const bounds = farms.board.bounds;
  const grid = gridOf(bounds);
  const board = createBoard(bounds, blankBoard(grid), blankBoard(grid), false);
  assert(loadBoard(board, farms.board, bounds));
  const state = board.run.s;
  const placed = raw.game.systems.placeables;
  const kinds = { chest: 'collector_chest', bigchest: 'big_chest', gate: 'floodgate', clock: 'water_clock',
    bridge: 'plank_bridge', jobpost: 'job_post', beebox: 'bee_box', lamp: 'switch_lamp', stove: 'oven',
    table: 'dinner_table', wheel: 'waterwheel', hatch: 'hatch', roof: 'roof_panel' };
  const targets = [];
  state.actors = [];
  state.goods = [];
  for (const [k, id] of Object.keys(MEADOWS).entries()) {
    const lab = createLab(id, 'V3');
    for (let n = 0; n < steps(120); ++n) lab.step();
    const local = lab.run.s;
    const x0 = 32 + (k % 4) * LAB_GRID.width;
    const z0 = 6 + Math.floor(k / 4) * LAB_GRID.depth;
    const cell = (i) => i < 0 ? i : (z0 + Math.floor(i / LAB_GRID.width)) * grid.width + x0 + i % LAB_GRID.width;
    assert(x0 + LAB_GRID.width <= grid.width && z0 + LAB_GRID.depth <= grid.depth);
    const target = { id, x: grid.x0 + x0 + 8, z: grid.z0 + z0 + 6, actors: local.actors.length, goods: local.goods.length, parts: 0 };
    for (const [i, tile] of local.tiles.entries()) {
      const index = cell(i);
      const y = tile.h + 21;
      state.tiles[index] = { ...tile, h: y };
      const parts = [tile.part, ...(['roof', 'hatch'].includes(tile.cover) ? [tile.cover] : [])];
      for (const part of parts) {
        // The view draws natural dens directly from the board.
        if (part === 'none' || part === 'den') continue;
        const kind = kinds[part] ?? part;
        placed.placed.push({ id: kind + ':' + placed.next++, kind, x: board.colX(index), y: y + 1, z: board.colZ(index), quarterTurns: turnsOf(tile.face) });
        target.parts++;
      }
    }
    const actorIds = new Map();
    for (const actor of local.actors) {
      const id = state.nextId++;
      actorIds.set(actor.id, id);
      const moved = { ...actor, id, x: actor.x + x0, z: actor.z + z0, at: cell(actor.at), target: cell(actor.target),
        home: cell(actor.home), marks: actor.marks.map(cell), path: actor.path.map(cell) };
      for (const key of ['post', 'post2']) if (typeof actor[key] === 'number') moved[key] = cell(actor[key]);
      state.actors.push(moved);
    }
    for (const good of local.goods) state.goods.push({ ...good, id: state.nextId++, at: cell(good.at), made: state.nextId++, held: actorIds.get(good.held) ?? 0 });
    for (const [i, inventory] of Object.entries(local.stores)) state.stores[cell(Number(i))] = inventory;
    targets.push(target);
  }
  farms.board = saveBoard(board, bounds);
  return { raw: JSON.stringify(raw), targets, placed: placed.placed.length };
}

const fixture = buildFixture();
const url = 'http://127.0.0.1:' + port;
const server = spawn('bun', ['tools/serve.mjs', dist, String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
try {
  await new Promise((ok, fail) => {
    server.stdout.on('data', (data) => { if (/pid \d+/.test(String(data))) ok(); });
    server.once('exit', (code) => fail(Error('server exited ' + code)));
  });
  browser = await launchChrome();
  for (const quality of ['low', 'high']) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(raw => localStorage.setItem('greenhollow.save', raw), fixture.raw);
    await page.goto(url + '/?hold=1&quality=' + quality);
    await page.waitForFunction(() => !!window.__game);
    await page.evaluate(() => {
      const d = window.__game;
      d.manual(true);
      if (!d.continueGame()) throw Error('fixture could not Continue');
      d.advance(0.05);
    });
    const samples = [];
    for (const target of fixture.targets) {
      await page.evaluate(async ({ x, z }) => {
        const d = window.__game;
        d.teleport(x + 0.5, 22, z + 0.5);
        await d.settle();
      }, target);
      await page.waitForFunction(() => window.__game.costs().features.some(f => f.feature === 'farm parts' && f.drawCalls > 0));
      const sample = await page.evaluate(async () => {
        const d = window.__game;
        await d.frames(12);
        const { features, addsUp } = d.costs();
        const rows = features.filter(f => ['farmland', 'farm parts'].includes(f.feature));
        return { quality: d.view.ctx.quality, addsUp, rows, creatures: d.view.game.systems.farms.creatures().length,
          goods: d.view.game.systems.farms.goods().length, placed: d.view.game.systems.placeables.all().length,
          drawCalls: rows.reduce((n, r) => n + r.drawCalls, 0), triangles: rows.reduce((n, r) => n + r.triangles, 0) };
      });
      samples.push({ target, ...sample });
    }
    const limit = quality === 'low' ? { draws: 10, tris: 15000 } : { draws: 20, tris: 40000 };
    const draws = Math.max(...samples.map(s => s.drawCalls)), tris = Math.max(...samples.map(s => s.triangles));
    const valid = samples.every(s => s.addsUp && s.quality === quality && s.rows.length === 2 && s.rows.every(r => r.drawCalls > 0)
      && s.creatures > 0 && s.goods > 0 && s.placed === fixture.placed);
    const passed = valid && draws <= limit.draws && tris <= limit.tris && !errors.length;
    writeFileSync(out + '/' + quality + '.json', JSON.stringify({ renderer: await rendererOf(page), quality, limit, draws, tris, valid, passed, errors, samples }, null, 2));
    console.log(quality, draws, 'draws,', tris, 'triangles across', samples.length, 'V3 views:', passed ? 'PASS' : 'FAIL');
    if (!passed) process.exitCode = 1;
    await page.close();
  }
} finally {
  await browser?.close();
  server.kill();
}
