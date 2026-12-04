// What the tracker tells a player on the farm steps of the homestead, from unchanged earned saves (FC-S9).
//
//   PLAY_PORT=<port> bun tools/check-farm-guidance.mjs --dist dist-<name> --out <new dir> \
//     --pen <save with "A kitchen for Hobb" on its pen step> --landing <earned-landing save> [--only cues,lesson,ditch]
//
// cues    At desktop and phone size, high and low: the pen step's words and its first cue ("Mosslings want stone that
//         is wet and out of the sun.") on the HUD, its hint in the quest book, and its waypoint at the lesson stone.
// lesson  Played by keys and mouse at desktop high: two digs from the day-one trench to the lesson stone; the cue
//         turns to "Moss is coming. Wait for a Mossling.", then "Pick up the tuft." with the waypoint on the tuft;
//         walking over it finishes the step. Where an oak's hit box covers a cell the mouse cannot aim at it
//         (docs/bugs/2026-12-03-lesson-stone-under-canopy.md): the check then clicks it through the debug door, records
//         that, and passes as ASSISTED.
// ditch   The ditch step's gold guide and hint from the landing save, at each size and level; hidden behind the quest
//         book. Placing the camera there is a disclosed teleport.
//
// Writes report.json and a picture with its state for each capture. The saves are read, never changed.
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { launchChrome } from './lib/chrome.mjs';
import { digest } from './lib/beta-chain.mjs';
import { createKeyboardSteering } from './lib/keyboard-steering.mjs';
import { FARM_PLAN } from '../src/game/content/region.ts';
import { MOSS_STONE_CUES } from '../src/game/content/quests.ts';

const args = process.argv.slice(2);
const option = (n, fallback) => { const i = args.indexOf(n); if (i < 0 || !args[i + 1] || args[i + 1].startsWith('--')) { if (fallback !== undefined) return fallback; throw Error(n + ' required'); } return args[i + 1]; };
const out = resolve(option('--out')), dist = option('--dist'), port = Number(option('--port', process.env.PLAY_PORT ?? ''));
if (!port) throw Error('--port or PLAY_PORT required');
if (existsSync(out)) throw Error('--out must be a new folder');
mkdirSync(out, { recursive: true });
const only = option('--only', 'cues,lesson,ditch').split(',');
const penPath = option('--pen'), landingPath = option('--landing');
const penRaw = readFileSync(penPath, 'utf8'), landingRaw = readFileSync(landingPath, 'utf8');
const [LX, LZ] = FARM_PLAN.lesson.stone;
const PEN_TEXT = 'Make a wet, shaded stone, and pick up the moss a Mossling leaves on it';
const PEN_HINT = 'Any stone works if water stands beside it and nothing lights it.';
const SIZES = [['desktop', 1366, 768], ['phone', 390, 844]];

const report = { scope: 'guidance on the farm steps; saves resumed unchanged; the ditch guide is placed by a disclosed teleport', source: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), dist, inputs: [], assisted: [], captures: [], errors: [], checkpoints: [{ path: penPath, sha256: digest(penRaw) }, { path: landingPath, sha256: digest(landingRaw) }] };
let browser, server, page, current = 'start';
const persist = () => writeFileSync(resolve(out, 'report.json'), JSON.stringify(report, null, 2));
const must = (ok, why) => { if (!ok) throw Error(why); };
const record = (action) => report.inputs.push({ step: current, time: Date.now(), ...action });
const read = () => page.evaluate(() => window.__game.state());
async function wait(test, why, timeout = 15000) { const until = Date.now() + timeout; while (Date.now() < until) { const s = await read(); must(!s.viewErrors.length && !Object.keys(s.failed).length, 'runtime errors'); if (test(s)) return s; await page.waitForTimeout(100); } throw Error('Timed out: ' + why); }
async function press(key) { record({ type: 'press', key }); await page.keyboard.press(key); await page.waitForTimeout(150); }
/** The open step of the tracked quest as the tracker shows it: words, cue and waypoint. */
const openStep = () => page.evaluate(() => { const q = window.__game.view.game.systems.quests.tracked(); const s = q?.steps.find((t) => !t.done); return s ? { quest: q.id, id: s.id, text: s.text, cue: s.cue ?? null, at: s.at ?? null } : { quest: q?.id ?? null }; });
async function shot(name) {
  await page.waitForTimeout(400);
  const data = await page.evaluate(() => ({ state: window.__game.state(), text: document.body.innerText, guide: [...document.querySelectorAll('[data-irrigation]')].map((e) => ({ id: e.dataset.irrigation, visible: e.checkVisibility(), rect: e.getBoundingClientRect().toJSON() })) }));
  data.step = await openStep();
  await page.screenshot({ path: resolve(out, name + '.png') });
  writeFileSync(resolve(out, name + '.json'), JSON.stringify(data, null, 2));
  report.captures.push({ name, step: data.step }); persist(); console.log('capture ' + name);
  return data;
}
async function load(raw, quality, width, height) {
  if (page) await page.close();
  page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => report.errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/?seed=41&quality=${quality}`);
  await page.evaluate((raw) => localStorage.setItem('greenhollow.save', raw), raw);
  await page.reload(); await page.waitForFunction(() => !!window.__game);
  await page.getByRole('button', { name: 'Begin', exact: true }).click();
  await wait((s) => s.started && !s.player.busy, 'Continue');
}
async function walk(x, z, near = 0.3) {
  const goal = { x, z }; record({ type: 'walk-goal', goal, near });
  let last, stuck = 0, best = Infinity, still = 0; const held = new Set(); const steer = createKeyboardSteering();
  try {
    for (let i = 0; i < 1000; i++) {
      const s = await read(), p = s.player;
      if (s.talk || Math.hypot(goal.x - p.x, goal.z - p.z) < near) return;
      const yaw = await page.evaluate(() => window.__game.view.camera.yaw);
      const d = steer(goal.x - p.x, goal.z - p.z, yaw);
      const want = new Set([...(d.forward > 0 ? ['KeyW'] : d.forward < 0 ? ['KeyS'] : []), ...(d.right > 0 ? ['KeyD'] : d.right < 0 ? ['KeyA'] : [])]);
      for (const key of held) if (!want.has(key)) { record({ type: 'up', key }); await page.keyboard.up(key); held.delete(key); }
      for (const key of want) if (!held.has(key)) { record({ type: 'down', key }); await page.keyboard.down(key); held.add(key); }
      await page.waitForTimeout(50);
      if (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.03) stuck++; else stuck = 0;
      const distance = Math.hypot(goal.x - p.x, goal.z - p.z);
      if (distance < best - 0.03) { best = distance; still = 0; } else still++;
      if (stuck > 25 || still > 25) throw Error(`walking stuck at ${p.x},${p.z}, goal ${x},${z}`);
      last = p;
    }
    throw Error('walking exhausted');
  } finally { for (const key of held) { record({ type: 'up', key }); await page.keyboard.up(key); } }
}
async function equip(id) {
  const index = await page.evaluate((id) => window.__game.view.game.systems.inventory.slots.findIndex((s) => s?.id === id), id);
  must(index >= 0 && index < 9, 'no ' + id + ' on the hotbar');
  await press('Digit' + (index + 1));
}
/** Right-clicks a cell with the mouse, or through the door where an oak's hit box covers it (recorded as assisted). */
async function useCell(x, y, z) {
  for (let turn = 0; turn < 4; turn++) {
    const at = await page.evaluate(([x, y, z]) => window.__game.view.project(x + 0.5, y + 0.99, z + 0.5), [x, y, z]);
    if (at) {
      await page.mouse.move(at.x, at.y); await page.waitForTimeout(150);
      const aim = await page.evaluate(() => { const a = window.__game.view.aim; return a && [a.x, a.y, a.z]; });
      if (JSON.stringify(aim) === JSON.stringify([x, y, z])) { record({ type: 'mouse-click', button: 'right', cell: [x, y, z] }); await page.mouse.click(at.x, at.y, { button: 'right' }); return; }
    }
    await press('KeyQ'); await page.waitForTimeout(600);
  }
  const tree = await page.evaluate(() => { const g = window.__game.view.game, a = window.__game.view.aim; const t = a && g.systems.trees?.at(a.x, a.y, a.z); return t ? [t.x, t.y, t.z] : null; });
  must(tree, `pointer cannot reach ${x},${y},${z}`);
  const result = await page.evaluate(([x, y, z]) => window.__game.click('secondary', x, y, z), [x, y, z]);
  const entry = { step: current, cell: [x, y, z], tree, result }; report.assisted.push(entry); record({ type: 'door-click', reason: 'canopy covers the cell', ...entry });
}
const near = (at, x, z, d = 1.01) => at && Math.abs(at.x - (x + 0.5)) <= d && Math.abs(at.z - (z + 0.5)) <= d;

try {
  server = spawn('bun', ['tools/serve.mjs', dist, String(port)], { stdio: ['ignore', 'pipe', 'inherit'] }); report.serverPID = server.pid;
  await new Promise((done, fail) => { server.stdout.on('data', (b) => /pid \d+/.test(String(b)) && done()); server.on('error', fail); });
  browser = await launchChrome(); report.renderer = browser.gameRenderer;

  if (only.includes('cues')) for (const [label, width, height] of SIZES) for (const quality of ['high', 'low']) {
    current = `pen-cue-${label}-${quality}`; await load(penRaw, quality, width, height);
    const step = await openStep();
    must(step.quest === 'kitchen' && step.id === 'pen', 'the pen save is not on the pen step: ' + JSON.stringify(step));
    const hud = await shot(current + '-hud');
    must(hud.text.includes(PEN_TEXT), 'HUD lacks the pen step');
    must(hud.text.includes(MOSS_STONE_CUES.find), 'HUD lacks the first cue');
    must(near(step.at, LX, LZ, 1.5), 'waypoint not at the lesson stone: ' + JSON.stringify(step.at));
    await press('KeyJ'); const book = await shot(current + '-quest');
    must(book.text.includes(PEN_HINT), 'quest book lacks the pen hint'); await press('Escape');
  }

  if (only.includes('lesson')) {
    current = 'lesson'; await load(penRaw, 'high', 1366, 768);
    must((await read()).flags['farm.moss.got'] === undefined || Number((await read()).flags['farm.moss.got']) === 0, 'moss already got in the pen save');
    await equip('spade');
    for (const [x, z] of FARM_PLAN.lesson.dig) {
      await walk(x + 0.5, z + 2.5, 0.4); await useCell(x, 21, z);
      await page.waitForFunction(([x, z]) => window.__game.view.game.systems.farms.tile(x, z)?.surface === 'ditch', [x, z], { timeout: 5000 });
    }
    await walk(LX + 2.5, LZ + 2.5, 0.4);
    const cueOf = async (cues, why) => { const until = Date.now() + 60000; while (Date.now() < until) { const s = await openStep(); if (cues.includes(s.cue)) return s; await page.waitForTimeout(250); } throw Error('Timed out: ' + why); };
    const growing = await cueOf([MOSS_STONE_CUES.growing, MOSS_STONE_CUES.tuft], 'the growing cue');
    if (growing.cue === MOSS_STONE_CUES.growing) { must(near(growing.at, LX, LZ), 'growing cue not at the lesson stone'); const g = await shot('lesson-growing'); must(g.text.includes(MOSS_STONE_CUES.growing), 'HUD lacks the growing cue'); }
    else report.growingSkipped = 'the tuft came before a frame showed the growing cue';
    const tuft = await cueOf([MOSS_STONE_CUES.tuft], 'the tuft cue');
    const good = await page.evaluate(() => window.__game.view.game.systems.farms.goods().filter((g) => g.item === 'moss_fiber' && g.state !== 'held').map((g) => ({ x: g.x, z: g.z })));
    must(good.some((g) => near(tuft.at, g.x, g.z, 0.6)), 'tuft waypoint not on a tuft: ' + JSON.stringify({ at: tuft.at, good }));
    const t = await shot('lesson-tuft'); must(t.text.includes(MOSS_STONE_CUES.tuft), 'HUD lacks the tuft cue');
    await walk(tuft.at.x, tuft.at.z, 0.3);
    await wait((s) => Number(s.flags['farm.moss.got']) >= 1, 'tuft picked up', 10000);
    const after = await openStep(); must(!(after.quest === 'kitchen' && after.id === 'pen'), 'pen step still open after the tuft');
    report.after = after; await shot('lesson-done');
  }

  if (only.includes('ditch')) for (const [label, width, height] of SIZES) for (const quality of ['high', 'low']) {
    current = `ditch-guide-${label}-${quality}`; await load(landingRaw, quality, width, height);
    record({ type: 'diagnostic-teleport', at: [15, 22, -224] });
    await page.evaluate(async () => { window.__game.teleport(15, 22, -224); await window.__game.settle(); });
    const guide = await shot(current); must(guide.guide.some((g) => g.visible), 'no ditch guide label visible');
    await press('KeyJ'); const cap = await shot(current + '-quest');
    must(cap.text.includes('gold-outlined dry field'), 'missing ditch hint'); must(cap.guide.every((g) => !g.visible), 'guide visible through the quest book');
    await press('Escape');
  }

  must(report.errors.length === 0, 'page errors: ' + report.errors.join('; '));
  for (const c of report.checkpoints) must(digest(readFileSync(c.path)) === c.sha256, 'checkpoint changed: ' + c.path);
  report.status = report.assisted.length ? 'ASSISTED' : 'PASS'; persist(); console.log(report.status);
} catch (error) {
  report.status = 'FAILED'; report.error = String(error.stack ?? error); persist();
  if (page) await shot('failed').catch(() => {});
  console.log('FAILED ' + error.message); process.exitCode = 1;
} finally {
  await browser?.close();
  if (server && server.exitCode === null) { server.kill('SIGTERM'); await new Promise((r) => server.once('close', r)); }
  persist();
}
