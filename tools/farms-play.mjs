// Builds the Mossling stones V1, V2 and V3 on the homestead in Chrome, as the scenario
// src/game/scenarios/farm-campaign.sim.ts builds them, plays five game minutes of each, and checks the farm's tag
// (`.fm-tag[data-farm]`: the good's icon, the name, goods a minute, pips, hands-free) against what the land counts.
// Every part goes down with the debug door's click, which is a player's right click with the held item, so it runs
// the rules a person's click does. Then the farm panel, the Workbench and the Road kit, as before.
//
//   PLAY_PORT=<port> bun tools/farms-play.mjs --dist dist-<name> [--out .artifacts/farms] [--quality high]
//
// One game, each build added to the one before, as a player's would; the sim plays each build as a new game. It
// prints a row a build and exits 1 when a tag disagrees with the land or a build does not beat the one before by
// 1.5 times.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { launchChrome, rendererOf } from './lib/chrome.mjs';
import { FARM_PLAN } from '../src/game/content/region.ts';
import { facingOf } from '../src/game/move.sim.ts';

const opt = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const port = Number(opt('port', process.env.PLAY_PORT));
const dist = opt('dist');
const out = opt('out', '.artifacts/farms');
const quality = opt('quality', 'high');
if (!port || !dist) throw Error('usage: PLAY_PORT=<port> bun tools/farms-play.mjs --dist <folder> [--out <folder>]');
mkdirSync(out, { recursive: true });

const G = 21, SETTLE = 30, RUN = 300, HAND_EVERY = 60;
const TRENCH = { x0: 8, x1: 17, z: -229 };
const AREA = { x0: 7, x1: 15, z0: -235, z1: -229 };
const PICKS = { V1: 4, V2: 2, V3: 0 };
const [SX, SZ] = FARM_PLAN.lesson.stone;

const server = spawn('bun', ['tools/serve.mjs', dist, String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((done, fail) => { server.stdout.on('data', (b) => /pid \d+/.test(String(b)) && done()); server.on('exit', (c) => fail(Error('server exited ' + c))); });
const browser = await launchChrome();
let failures = 0;
const rows = [];
const fail = (why) => { console.log('FAIL ' + why); failures++; };
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/?hold=1&seed=21&quality=${quality}`);
  await page.waitForFunction(() => window.__game);
  console.log('renderer', await rendererOf(page));
  const g = (fn, arg) => page.evaluate(fn, arg);
  await g(() => window.__game.newGame());
  await page.waitForFunction(() => window.__game.state().started);
  await g(() => {
    const d = window.__game;
    d.skipTo('kitchen');
    // The skip opens the quest's scenes (Hobb at the gate): a talk holds every click, so each is talked through.
    for (let i = 0; i < 10; i++) { d.advance(1); if (!d.talkThrough()) break; }
    for (const [item, n] of [['spade', 1], ['stone', 2], ['collector_chest', 6]]) d.give(item, n);
    d.setTime(0.3);
  });

  /** Puts an item in hand, as the number keys and a drag in the bag do. */
  const hold = (item) => g((id) => {
    const bag = window.__game.view.game.systems.inventory;
    let at = bag.slots.findIndex((s) => s?.id === id);
    if (at < 0) throw Error('no ' + id + ' in the bag');
    if (at > 8) { bag.move(at, 8); at = 8; }
    bag.selected = at;
  }, item);
  const stand = (x, z) => g(([x, z]) => window.__game.teleport(x + 0.5, 22, z + 0.5), [x, z]);
  const click = async (item, x, y, z, from) => {
    // Stand there and face the column, as the hero turns to click it: a part set down turns its front to the hero.
    const facing = facingOf(x - from.x, z - from.z);
    await g(([x, z, f]) => window.__game.teleport(x + 0.5, 22, z + 0.5, f), [from.x, from.z, facing]); await hold(item);
    const r = await g(([x, y, z]) => window.__game.click('secondary', x, y, z, [0, 1, 0]), [x, y, z]);
    if (!r.used) fail(`the ${item} would not go at ${x}, ${y}, ${z}`);
  };
  const dig = (x, z) => click('spade', x, G, z, { x, z: z + 2 });
  const chest = (x, z, mouth) => click('collector_chest', x, G, z, mouth);
  const flushStone = async (x, z) => { await dig(x, z); await click('stone', x, G - 1, z, { x, z: z + 2 }); };
  const away = () => stand(14, -225);
  const flag = (name) => g((n) => Number(window.__game.view.game.flags.get(n) ?? 0), name);
  /** The hand's visit: it walks over up to `picks` of the farm's tufts. */
  const visit = async (picks) => {
    const goods = await g(() => window.__game.view.game.systems.farms.goods().filter((t) => t.item === 'moss_fiber' && t.state !== 'held').map((t) => [t.x, t.z]));
    let left = picks;
    for (const [x, z] of goods) {
      if (left <= 0) break;
      if (x < AREA.x0 || x > AREA.x1 || z < AREA.z0 || z > AREA.z1) continue;
      await g(([x, z]) => { window.__game.teleport(x + 0.5, 22, z + 0.5); window.__game.advance(0.1); }, [x, z]);
      left--;
    }
    await away();
  };
  /** The moss farm's tag as drawn, and the land's own count of it. */
  const tag = () => g(() => {
    const found = window.__game.view.game.systems.farms.found().find((f) => f.id === 'moss') ?? null;
    const el = document.querySelector('.fm-tag[data-farm="moss"]');
    const shown = el && getComputedStyle(el).display !== 'none';
    return {
      found: found && { pips: found.pips, perMinute: found.perMinute, handsFree: found.handsFree, living: found.living, good: found.good },
      tag: shown ? {
        name: el.querySelector('b')?.textContent ?? null,
        sub: el.querySelector('i')?.textContent ?? null,
        pips: el.querySelectorAll('.fm-dia:not(.is-off)').length,
        handsFree: getComputedStyle(el.querySelector('.fm-free')).display !== 'none',
        icon: (el.querySelector('.fm-tag-good')?.childElementCount ?? 0) > 0,
        label: el.getAttribute('aria-label'),
      } : null,
    };
  });
  const shot = async (name) => { await g(() => window.__game.frames(6)); await page.screenshot({ path: `${out}/${name}.png` }); console.log(`  ${out}/${name}.png`); };

  // The day-one trench, then the land settles.
  for (let x = TRENCH.x0; x <= TRENCH.x1; x++) await dig(x, TRENCH.z);
  await away();
  await g((s) => window.__game.advance(s), SETTLE);

  for (const tier of ['V1', 'V2', 'V3']) {
    if (tier === 'V1') for (const [x, z] of FARM_PLAN.lesson.dig) await dig(x, z);
    if (tier === 'V2') {
      await chest(SX + 1, SZ, { x: SX, z: SZ });
      await chest(11, -230, { x: 11, z: -231 });
      await dig(13, -230);
      await chest(13, -232, { x: 13, z: -231 });
    }
    if (tier === 'V3') {
      await flushStone(8, -234);
      await flushStone(10, -234);
      for (const z of [-234, -233, -232, -231, -230]) await dig(9, z);
      await chest(7, -234, { x: 8, z: -234 });
      await chest(11, -234, { x: 10, z: -234 });
      await chest(8, -230, { x: 8, z: -231 });
    }
    await away();
    const before = await flag('farm.moss.got'), made = await flag('farm.moss.made');
    for (let t = 0; t < RUN; t += HAND_EVERY) {
      await g((s) => window.__game.advance(s), HAND_EVERY);
      if (PICKS[tier] > 0) await visit(PICKS[tier]);
    }
    // Stand where the tag is drawn: within reach of the farm, south of the trench.
    await stand(SX + 2, SZ + 6);
    await g(() => window.__game.settle());
    const seen = await tag();
    const row = { build: tier, got: (await flag('farm.moss.got')) - before, made: (await flag('farm.moss.made')) - made, ...seen };
    rows.push(row);
    console.log(`moss ${tier}: ${row.got} got (${row.made} made) in ${RUN / 60} min; land ${JSON.stringify(seen.found)}; tag ${JSON.stringify(seen.tag)}`);
    await shot(`moss-${tier}`);
    if (!seen.found?.living) fail(`${tier}: the land does not count the farm as living`);
    else if (!seen.tag) fail(`${tier}: no tag drawn for a counted farm`);
    else {
      if (seen.tag.name !== 'Mossling stones') fail(`${tier}: tag name ${seen.tag.name}`);
      if (seen.tag.pips !== seen.found.pips) fail(`${tier}: tag shows ${seen.tag.pips} pips, the land counts ${seen.found.pips}`);
      if (seen.tag.handsFree !== seen.found.handsFree) fail(`${tier}: tag hands-free ${seen.tag.handsFree}, the land ${seen.found.handsFree}`);
      if (!/ a min$/.test(seen.tag.sub ?? '')) fail(`${tier}: tag rate ${seen.tag.sub}`);
      if (!seen.tag.icon) fail(`${tier}: tag has no good icon`);
    }
    const prev = rows.at(-2);
    if (row.got <= 0) fail(`${tier}: no moss got`);
    if (prev && row.got < prev.got * 1.5) fail(`${tier} got ${row.got}, under 1.5 times ${prev.build}'s ${prev.got}`);
  }
  if (!rows.at(-1).found?.handsFree) fail('V3 is not hands-free');

  // Check 4: what the farm view costs with the farm at its third build (the campaign's S6 numbers). Only the
  // Mossling stones have a third build on the land yet.
  await stand(SX + 2, SZ + 6);
  await g(() => window.__game.settle());
  await g(() => window.__game.frames(12));
  const costs = await g(() => window.__game.costs());
  const view = costs.features.filter((f) => f.feature === 'farmland').reduce((a, f) => ({ drawCalls: a.drawCalls + f.drawCalls, triangles: a.triangles + f.triangles }), { drawCalls: 0, triangles: 0 });
  const limit = quality === 'low' || quality === 'medium' ? { drawCalls: 10, triangles: 15000 } : { drawCalls: 20, triangles: 40000 };
  const budget = { quality, view, limit, total: costs.total, addsUp: costs.addsUp, features: costs.features };
  writeFileSync(`${out}/budget-${quality}.json`, JSON.stringify(budget, null, 2));
  console.log(`budget ${quality}: the farm view draws ${view.drawCalls} calls and ${view.triangles} triangles (limit ${limit.drawCalls} and ${limit.triangles}); frame ${costs.total.drawCalls} calls, ${costs.total.triangles} triangles`);
  if (view.drawCalls > limit.drawCalls || view.triangles > limit.triangles) fail(`budget ${quality}: the farm view is over its limit`);
  if (!costs.addsUp) fail(`budget ${quality}: the cost rows do not add up to the frame`);

  // Check 3: a picture with no lens to read 10 tiles and 5 creatures from. The truth goes only to a file, to be
  // compared after the reading is written down: read-<quality>.png clean, read-<quality>-marked.png numbered.
  await page.keyboard.up('KeyX');
  await g(() => window.__game.frames(6));
  await page.screenshot({ path: `${out}/read-${quality}.png` });
  const reading = await g(() => {
    const d = window.__game, land = d.view.game.systems.farms, W = innerWidth, H = innerHeight;
    const goods = land.goods();
    const tiles = [];
    for (let x = 0; x <= 22; x++) for (let z = -240; z <= -222; z++) {
      const t = land.tile(x, z);
      if (!t) continue;
      const at = d.view.project(x + 0.5, t.h + 1, z + 0.5);
      if (!at || at.x < 40 || at.y < 90 || at.x > W - 240 || at.y > H - 110) continue;
      const good = goods.filter((g) => Math.floor(g.x) === x && Math.floor(g.z) === z && g.state !== 'held').map((g) => g.item);
      const key = [t.surface, t.water, t.part, t.plant, t.moss > 0 ? 'moss' : '', good.length ? 'good' : ''].join('/');
      tiles.push({ x, z, key, at, truth: { surface: t.surface, water: t.water, light: t.light, moss: Math.round(t.moss * 100) / 100, soil: t.soil, part: t.part, plant: t.plant, stage: t.stage, goods: good } });
    }
    // Ten tiles, as many kinds as there are, a fixed order within each kind.
    const kinds = new Map();
    for (const t of tiles) { if (!kinds.has(t.key)) kinds.set(t.key, []); kinds.get(t.key).push(t); }
    const picked = [];
    for (let round = 0; picked.length < 10 && round < 40; round++) for (const list of kinds.values()) { const t = list[(round * 7) % list.length]; if (picked.length < 10 && !picked.includes(t) && !picked.some((p) => Math.hypot(p.at.x - t.at.x, p.at.y - t.at.y) < 28)) picked.push(t); }
    const creatures = land.creatures().map((c) => { const t = land.tile(Math.floor(c.x), Math.floor(c.z)); const at = t && d.view.project(c.x + 0.5, t.h + 1.6, c.z + 0.5); return at && at.x > 20 && at.y > 20 && at.x < W - 20 && at.y < H - 20 ? { kind: c.kind, state: c.state, lacks: c.lacks, meter: Math.round(c.meter * 100) / 100, x: c.x, z: c.z, at } : null; }).filter(Boolean).slice(0, 5);
    // Numbered marks beside each, drawn over the page for the second picture only.
    const layer = document.createElement('div');
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:99999';
    const mark = (text, x, y, color) => { const m = document.createElement('div'); m.textContent = text; m.style.cssText = `position:absolute;left:${x - 22}px;top:${y - 22}px;font:bold 11px sans-serif;color:#fff;background:${color};border-radius:8px;padding:1px 4px;outline:1px solid #000`; const dot = document.createElement('div'); dot.style.cssText = `position:absolute;left:${x - 2}px;top:${y - 2}px;width:4px;height:4px;background:${color};outline:1px solid #000`; layer.append(m, dot); };
    picked.forEach((t, i) => mark('T' + (i + 1), t.at.x, t.at.y, '#b0005a'));
    creatures.forEach((c, i) => mark('C' + (i + 1), c.at.x, c.at.y, '#0050b0'));
    document.body.append(layer);
    return { tiles: picked.map((t, i) => ({ mark: 'T' + (i + 1), x: t.x, z: t.z, ...t.truth })), creatures: creatures.map((c, i) => ({ mark: 'C' + (i + 1), ...c })), kinds: [...kinds.keys()] };
  });
  await page.screenshot({ path: `${out}/read-${quality}-marked.png` });
  await g(() => document.querySelector('body > div[style*="z-index:99999"]')?.remove());
  writeFileSync(`${out}/read-${quality}-truth.json`, JSON.stringify(reading, null, 2));
  console.log(`check 3 ${quality}: ${reading.tiles.length} tiles and ${reading.creatures.length} creatures marked in ${out}/read-${quality}-marked.png; the truth is in read-${quality}-truth.json, not printed`);

  // The farm panel, with the fix one press away.
  await g(() => window.__game.setTime(0.45));
  await g(() => window.__game.view.game.events.emit('ui.open', { panel: 'farm', detail: 'moss' }));
  await page.waitForSelector('[data-panel="farm"]');
  await page.click('[data-key="why"]');
  await shot('farm-panel');
  await page.keyboard.press('Escape');

  // The Workbench and the Road kit.
  await stand(12, -238);
  await g(() => window.__game.give('workbench', 1));
  await click('workbench', 13, G, -238, { x: 12, z: -238 });
  await g(() => { const d = window.__game; for (const [i, n] of [['copper', 6], ['shed_pelt', 3], ['quill', 9], ['moss_fiber', 8], ['quill_strip', 3], ['lamp_post_kit', 2], ['salve', 1]]) d.give(i, n); d.view.game.flags.set('quest.copper.started', true); });
  await g(() => window.__game.interact());
  await page.waitForSelector('[data-key="open-bench"]', { state: 'visible' });
  await shot('make-pill');
  await page.click('[data-key="open-bench"]');
  await page.waitForSelector('[data-panel="bench"]');
  await shot('bench');
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyK');
  await page.waitForSelector('[data-panel="kit"]');
  await shot('kit');
  await page.keyboard.press('Escape');

  if (errors.length) fail('console errors: ' + errors.slice(0, 5).join(' | '));
} catch (error) {
  fail(String(error.stack ?? error));
} finally {
  writeFileSync(`${out}/farms-play.json`, JSON.stringify({ dist, quality, rows, failures }, null, 2));
  await browser.close();
  server.kill();
}
console.log(failures ? `FAIL ${failures}` : 'PASS');
process.exit(failures ? 1 : 0);
