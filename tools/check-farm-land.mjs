// The farm board in the real game, in Chrome (docs/round-nov29/farming-campaign.md 5.4, S9 checks 5, 6 and 7, and
// Dax's hauling). It starts from play-homestead.mjs's `earned-homestead.save.json` (quest 5 done: the lesson stone
// dug, the tent pitched, Dax given his card's jobs; the earlier `earned-farm` save has Dax still walking to his
// room, so the haul cannot be asked of him), builds the Mossling stones' second build on it, and
// then plays each part from that one save:
//
//   build       diagnostic: three collector chests given by the door and set down by the door's click (a player's
//               right click with the chest in hand), as farm-campaign.sim.ts builds V2; 150 s passed by the door
//   continue    check 5: save in mid-cycle and Continue. Exact through the door (paused, the next 30 s compared),
//               and by the title's Begin button as a player does it
//   hollowmere  check 6: walk to Hollowmere and back by keys. The chests have grown, no ditch has lost its water
//   sleep       check 7: sleep at night with the hands-free farm. The chests gain, and no frame takes over 100 ms
//   dax         Dax on the yard hauls between two chests marked with job posts, four a trip
//
//   PLAY_PORT=<port> bun tools/check-farm-land.mjs --dist dist-<name> --save <earned-homestead.save.json> --out <new dir>
//     [--only build,continue,hollowmere,sleep,dax]
//
// Each part writes its verdict to <out>/report.json with its pictures beside it, and the tool exits 1 when one
// fails. The door's gifts, clicks, clock and waits are listed in the report's inputs as diagnostic. These are game
// checks, not earned progress.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { launchChrome } from './lib/chrome.mjs';
import { createKeyboardSteering } from './lib/keyboard-steering.mjs';
import { CAMP, FARM_PLAN } from '../src/game/content/region.ts';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  if (i < 0) { if (fallback !== undefined) return fallback; throw Error(name + ' required'); }
  if (!args[i + 1] || args[i + 1].startsWith('--')) throw Error(name + ' needs a value');
  return args[i + 1];
};
const out = resolve(root, option('--out'));
if (existsSync(out) && readdirSync(out).length) throw Error('Choose an empty --out directory');
mkdirSync(out, { recursive: true });
const dist = option('--dist');
if (!/^dist-[a-z0-9-]+$/.test(dist) || !existsSync(resolve(root, dist, 'index.html'))) throw Error('--dist must name a built dist-* folder in this checkout');
const savePath = resolve(root, option('--save'));
const startRaw = readFileSync(savePath, 'utf8');
const port = Number(process.env.PLAY_PORT || 5525);
const only = option('--only', 'build,continue,hollowmere,sleep,dax').split(',');

const [LX, LZ] = FARM_PLAN.lesson.stone;
/** The second build of the Mossling stones (farm-campaign.sim.ts, `build`): each chest and the column its mouth faces. */
const V2 = [
  { chest: [LX + 1, LZ], mouth: [LX, LZ] },
  { chest: [11, -230], mouth: [11, -231] },
  { dig: [13, -230] },
  { chest: [13, -232], mouth: [13, -231] },
];
const CHESTS = V2.filter((p) => p.chest).map((p) => p.chest);
/** The board's columns round the stones and the day-one trench, for the ditch check. */
const AREA = { x0: 4, x1: 20, z0: -236, z1: -226 };
/** From the homestead to Hollowmere along the vale's path, as play-gold-arches walks it. */
const TO_TOWN = [[20, -228], [92, -221], [126, -177], [137, -174], [150, -174]];

const report = {
  scope: 'game checks of the farm board in Chrome; the door builds the farm and passes time, and each such call is listed as diagnostic',
  source: spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim(),
  dist, save: { path: savePath, sha256: createHash('sha256').update(startRaw).digest('hex') },
  renderer: null, inputs: [], parts: {}, errors: [],
};
const persist = () => writeFileSync(resolve(out, 'report.json'), JSON.stringify(report, null, 2));
const must = (ok, why) => { if (!ok) throw Error(why); };
let page, browser, server, current = 'start';
const record = (action) => report.inputs.push({ part: current, time: Date.now(), ...action });
const door = (what, fn, arg) => { record({ type: 'diagnostic-door', what }); return page.evaluate(fn, arg); };
const read = () => page.evaluate(() => window.__game.state());

async function wait(test, why, timeout = 15000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const s = await read();
    must(!s.viewErrors.length && !Object.keys(s.failed).length, 'runtime errors ' + JSON.stringify(s.viewErrors));
    if (test(s)) return s;
    await page.waitForTimeout(100);
  }
  throw Error('Timed out: ' + why);
}
async function press(key) { record({ type: 'press', key }); await page.keyboard.press(key); await page.waitForTimeout(150); }
async function shot(name) {
  await page.waitForTimeout(150);
  await page.screenshot({ path: resolve(out, name + '.png') });
  console.log('  ' + name + '.png');
}
/** Films the page as JPEG frames about four a second; the stop writes `<name>.mp4` with ffmpeg. */
function film(name) {
  let on = true, n = 0;
  const dir = resolve(out, name + '-frames');
  mkdirSync(dir, { recursive: true });
  const loop = (async () => { while (on) { try { await page.screenshot({ path: resolve(dir, String(n++).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 55 }); } catch { break; } await new Promise((r) => setTimeout(r, 250)); } })();
  return async () => {
    on = false; await loop;
    const made = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '4', '-i', resolve(dir, '%04d.jpg'), '-vf', 'scale=960:-2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', resolve(out, name + '.mp4')]);
    if (made.status === 0) rmSync(dir, { recursive: true, force: true });
    return { frames: n, mp4: made.status === 0 ? name + '.mp4' : null };
  };
}

async function walk(x, z, near = 0.3) {
  try { return await straightWalk(x, z, near); }
  catch (error) {
    if (!String(error).includes('walking stuck')) throw error;
    const path = await page.evaluate(([x, z]) => { const g = window.__game.view.game; return g.systems.nav.path(g.player.pos, { x, y: g.world.heightAt(Math.floor(x), Math.floor(z)), z }, 20000); }, [x, z]);
    record({ type: 'read-only-nav-route', goal: { x, z }, steps: path?.length ?? 0 });
    must(path?.length, 'no walkable route to ' + x + ',' + z);
    for (const p of path) await straightWalk(p.x, p.z, 0.25);
    return straightWalk(x, z, near);
  }
}
async function straightWalk(x, z, near = 0.3) {
  record({ type: 'walk-goal', goal: { x, z }, near });
  let last, stuck = 0, best = Infinity, withoutProgress = 0;
  const held = new Set();
  const steer = createKeyboardSteering();
  try {
    for (let i = 0; i < 4000; i++) {
      const s = await read(), p = s.player;
      if (Math.hypot(x - p.x, z - p.z) < near) return;
      if (s.talk) { await press('KeyE'); continue; }
      must(!p.busy, 'walk blocked by busy state');
      const yaw = await page.evaluate(() => window.__game.view.camera.yaw);
      const d = steer(x - p.x, z - p.z, yaw);
      const want = new Set([...(d.forward > 0 ? ['KeyW'] : d.forward < 0 ? ['KeyS'] : []), ...(d.right > 0 ? ['KeyD'] : d.right < 0 ? ['KeyA'] : [])]);
      for (const key of held) if (!want.has(key)) { await page.keyboard.up(key); held.delete(key); }
      for (const key of want) if (!held.has(key)) { await page.keyboard.down(key); held.add(key); }
      await page.waitForTimeout(50);
      if (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.03) stuck++; else stuck = 0;
      const distance = Math.hypot(x - p.x, z - p.z);
      if (distance < best - 0.03) { best = distance; withoutProgress = 0; } else withoutProgress++;
      if (stuck > 25 || withoutProgress > 40) throw Error(`walking stuck at ${p.x.toFixed(1)},${p.z.toFixed(1)}, goal ${x},${z}`);
      last = p;
    }
    throw Error('walking exhausted');
  } finally { for (const key of held) await page.keyboard.up(key); }
}

/** A new page with this save, continued by the title's Begin button. */
async function load(raw, hold = false) {
  if (page) await page.close();
  page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', (e) => report.errors.push(current + ': ' + String(e)));
  page.on('console', (m) => { if (m.type() === 'error') report.errors.push(current + ': ' + m.text()); });
  await page.goto(`http://127.0.0.1:${port}/?seed=41&quality=high${hold ? '&hold=1' : ''}`);
  await page.evaluate((raw) => localStorage.setItem('greenhollow.save', raw), raw);
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  if (hold) return;
  await page.getByRole('button', { name: 'Begin', exact: true }).click();
  record({ type: 'click', text: 'Begin', intent: 'Continue' });
  await wait((s) => s.started && !s.player.busy, 'Continue');
  await page.waitForFunction(() => !!window.__game.view.game.systems.farms.tile?.(10, -232), null, { timeout: 15000 });
}
async function saveNow(name) {
  record({ type: 'public-save', method: '__game.save' });
  must(await page.evaluate(() => window.__game.save()), 'save failed');
  const raw = await page.evaluate(() => localStorage.getItem('greenhollow.save'));
  writeFileSync(resolve(out, name + '.save.json'), raw);
  return raw;
}

/** What the board holds now: goods, creatures, the V2 chests, the ditches round the stones. */
const snapshot = () => page.evaluate(([chests, area]) => {
  const g = window.__game.view.game, f = g.systems.farms;
  const ditches = [];
  for (let x = area.x0; x <= area.x1; x++) for (let z = area.z0; z <= area.z1; z++) {
    const t = f.tile(x, z);
    if (t?.surface === 'ditch') ditches.push({ x, z, water: t.water, block: g.world.getBlock(x, Math.floor(t.h), z) });
  }
  const count = (stacks) => (stacks ?? []).reduce((n, s) => n + s.count, 0);
  return {
    seconds: g.clock.seconds, timeOfDay: g.clock.timeOfDay, day: g.clock.day,
    goods: f.goods().map((v) => ({ id: v.id, item: v.item, count: v.count, x: v.x, z: v.z, state: v.state })).sort((a, b) => a.id - b.id),
    creatures: f.creatures().map((c) => ({ id: c.id, kind: c.kind, x: +c.x.toFixed(3), z: +c.z.toFixed(3), state: c.state })).sort((a, b) => a.id < b.id ? -1 : 1),
    chests: chests.map(([x, z]) => ({ x, z, stacks: f.store(x, z), count: count(f.store(x, z)) })),
    found: f.found().map((v) => ({ id: v.id, pips: v.pips, living: v.living, handsFree: v.handsFree })),
    moss: { made: g.flags.get('farm.moss.made') ?? 0, got: g.flags.get('farm.moss.got') ?? 0 },
    ditches,
  };
}, [CHESTS, AREA]);
const chestTotal = (s) => s.chests.reduce((n, c) => n + c.count, 0);

/** Puts an item in the hand, as the number keys and a drag in the bag do. */
const hold = (item) => door('hold ' + item, (id) => {
  const bag = window.__game.view.game.systems.inventory;
  let at = bag.slots.findIndex((s) => s?.id === id);
  if (at > 8) { bag.move(at, 8); at = 8; }
  bag.selected = at;
  return at;
}, item);
/** The door's click: the hero stands on `from`, faces the column, and right-clicks it with what is in hand. */
async function clickAt(item, [x, z], from, y = 21) {
  await hold(item);
  const used = await door(`click ${item} at ${x},${y},${z} from ${from}`, ([x, y, z, fx, fz]) => {
    const d = window.__game;
    d.teleport(fx + 0.5, 22, fz + 0.5, Math.atan2(-(x + 0.5 - fx - 0.5), -(z + 0.5 - fz - 0.5)));
    return d.click('secondary', x, y, z, [0, 1, 0]).used;
  }, [x, y, z, from[0], from[1]]);
  must(used, `${item} would not go at ${x},${z}`);
}

const parts = {
  async build() {
    await load(startRaw);
    const tile = await page.evaluate(([x, z]) => window.__game.view.game.systems.farms.tile(x, z), [LX, LZ]);
    must(tile?.water === 'damp' && tile.light === 'none', 'the save has no damp, shaded lesson stone: ' + JSON.stringify(tile));
    // The earned save keeps check 2's fence beside the stone, on the first chest's cell: pick it up first, as a
    // player would, by holding the button on it.
    for (const p of V2.filter((p) => p.chest)) {
      const [x, z] = p.chest;
      const placed = await page.evaluate(([x, z]) => window.__game.view.game.systems.placeables.all().filter((q) => q.x === x && q.z === z).map((q) => ({ kind: q.kind, y: q.y })), [x, z]);
      for (const q of placed) {
        const picked = await door(`pick up the ${q.kind} at ${x},${q.y},${z}`, ([x, y, z, fx, fz]) => { const d = window.__game; d.teleport(fx + 0.5, 22, fz + 0.5); return d.click('primary', x, y, z, [0, 1, 0]).broke; }, [x, q.y, z, p.mouth[0], p.mouth[1]]);
        must(picked, `could not pick up the ${q.kind} at ${x},${z}`);
      }
    }
    await door('give 3 collector chests', () => window.__game.give('collector_chest', 3));
    for (const p of V2) {
      if (p.dig) await clickAt('spade', p.dig, [p.dig[0], p.dig[1] + 2]);
      else await clickAt('collector_chest', p.chest, p.mouth);
    }
    await door('stand clear of the stones', () => window.__game.teleport(14.5, 22, -224.5));
    await door('pass 150 s', () => window.__game.advance(150));
    await page.waitForTimeout(500);
    const s = await snapshot();
    await door('look at the stones', () => window.__game.teleport(12.5, 22, -227.5));
    await page.waitForTimeout(800);
    await shot('build-v2');
    const moss = s.found.find((f) => f.id === 'moss');
    must(moss?.handsFree === true, 'the second build is not hands-free: ' + JSON.stringify(s.found));
    must(chestTotal(s) > 0, 'no moss reached the chests');
    const raw = await saveNow('farm-v2');
    return { pass: true, chests: s.chests.map((c) => c.count), moss, saveBytes: raw.length, farmsBytes: JSON.stringify(JSON.parse(raw).game.systems.farms).length, raw };
  },

  async continue(base) {
    // Exact, through the door: paused at a moment a Mossling is mid-cycle and saved. The board is rebuilt from a
    // save on the first step after Continue, so both pages are read after one step and again after 30 s.
    await load(base);
    await door('stand clear', () => window.__game.teleport(14.5, 22, -224.5));
    await page.waitForFunction(() => window.__game.view.game.systems.farms.creatures().some((c) => c.kind === 'mossling' && c.state !== 'seek' && c.state !== 'rest') && window.__game.view.game.systems.farms.goods().length > 0, null, { timeout: 60000 });
    await door('pause the loop', () => window.__game.manual(true));
    const raw = await saveNow('mid-cycle');
    await door('play one step', () => window.__game.advance(0.05));
    const before = await snapshot();
    await door('play the rest of 30 s', () => window.__game.advance(29.95));
    const later = await snapshot();
    await load(raw, true);
    await door('pause the loop, then Continue', async () => { window.__game.manual(true); await window.__game.continueGame(); });
    await page.waitForFunction(() => window.__game.state().started, null, { timeout: 15000 });
    await door('play one step', () => window.__game.advance(0.05));
    const after = await snapshot();
    await door('play the rest of 30 s', () => window.__game.advance(29.95));
    const afterLater = await snapshot();
    const strip = (s) => JSON.stringify({ goods: s.goods, creatures: s.creatures, chests: s.chests, ditches: s.ditches });
    const exact = strip(before) === strip(after) && before.goods.length > 0;
    const next = strip(later) === strip(afterLater);
    writeFileSync(resolve(out, 'continue-exact.json'), JSON.stringify({ before, after, later, afterLater }, null, 2));
    // As a player does it: the title's Begin button, then a look at the stones.
    await load(raw);
    const played = await snapshot();
    await shot('continue-begin');
    const ids = (s) => s.goods.map((g) => g.id + g.item).join();
    const near = before.creatures.every((c) => { const n = played.creatures.find((d) => d.id === c.id); return n && Math.hypot(n.x - c.x, n.z - c.z) <= 2; });
    const goodsKept = before.goods.every((g) => played.goods.some((h) => h.id === g.id && h.item === g.item) || chestTotal(played) > chestTotal(before));
    return {
      pass: exact && next && near && goodsKept,
      exactOneStepAfterContinue: exact, sameNext30s: next, beginButtonCreaturesWithin2: near, beginButtonGoodsKeptOrChested: goodsKept,
      goods: before.goods.length, creatures: before.creatures.length, goodsIds: ids(before),
    };
  },

  async hollowmere(base) {
    await load(base);
    await door('stand by the stones', () => window.__game.teleport(14.5, 22, -225.5));
    const before = await snapshot();
    await shot('hollowmere-0-home');
    const started = Date.now();
    for (const [x, z] of TO_TOWN) await walk(x + 0.5, z + 0.5, 1.5);
    const away = await page.evaluate(([x, z]) => ({ loaded: window.__game.view.game.world.isLoaded(x, z), at: window.__game.state().player }), [LX, LZ]);
    await shot('hollowmere-1-town');
    await page.waitForTimeout(30000);
    record({ type: 'idle', seconds: 30, why: 'stay in town while the farm runs' });
    for (const [x, z] of [...TO_TOWN].reverse()) await walk(x + 0.5, z + 0.5, 1.5);
    await walk(14.5, -225.5, 0.5);
    await page.waitForTimeout(1500);
    const after = await snapshot();
    await shot('hollowmere-2-back');
    const lost = before.ditches.filter((d) => d.water === 'wet').filter((d) => {
      const n = after.ditches.find((e) => e.x === d.x && e.z === d.z);
      return !n || n.water !== 'wet' || n.block !== d.block;
    });
    const grew = chestTotal(after) > chestTotal(before);
    return {
      pass: grew && lost.length === 0 && away.loaded === false,
      realSeconds: Math.round((Date.now() - started) / 1000), gameSeconds: Math.round(after.seconds - before.seconds),
      homesteadUnloadedInTown: away.loaded === false, townAt: away.at,
      chests: { before: before.chests.map((c) => c.count), after: after.chests.map((c) => c.count) },
      wetDitches: before.ditches.filter((d) => d.water === 'wet').length, ditchesThatLostWater: lost,
    };
  },

  async sleep(base) {
    await load(base);
    const bed = await page.evaluate(() => {
      const g = window.__game.view.game, p = g.player.pos;
      const defs = g.systems.placeables.defs();
      return g.systems.placeables.all()
        .filter((v) => { const d = defs.find((d) => d.kind === v.kind); return /bed|tent/.test(v.kind) || (d && d.beds > 0); })
        .map((v) => ({ kind: v.kind, x: v.x, y: v.y, z: v.z, d: Math.hypot(v.x - p.x, v.z - p.z) }))
        .sort((a, b) => a.d - b.d);
    });
    // The camp's tent is the hero's bed until a bed goes under a roof: the cottage holds the settlers' beds.
    const tent = await page.evaluate(() => window.__game.view.game.flags.is('camp.pitched'));
    record({ type: 'beds', tent, bed });
    must(tent || bed.length, 'no bed on the land');
    await door('evening', () => window.__game.setTime(0.8));
    let slept = null;
    if (tent) {
      await walk(CAMP.tentApproach.x, CAMP.tentApproach.z, 0.5);
      await wait((s) => s.prompt === 'Sleep in your tent', 'the tent\'s Sleep prompt', 5000);
      slept = { kind: 'tent', x: CAMP.tent.x, z: CAMP.tent.z };
    }
    for (const b of slept ? [] : bed) {
      for (const [dx, dz] of [[0, 2], [2, 0], [-2, 0], [0, -2], [1, 1]]) {
        try { await walk(b.x + 0.5 + dx, b.z + 0.5 + dz, 0.5); } catch (error) { record({ type: 'bed-approach', bed: b, error: String(error) }); continue; }
        const can = await page.evaluate(() => window.__game.view.game.systems.time.canSleep());
        const s = await read();
        if (can && /sleep/i.test(s.prompt ?? '')) { slept = b; break; }
      }
      if (slept) break;
    }
    must(slept, 'no bed with a Sleep prompt in reach');
    const before = await snapshot();
    await shot('sleep-0-before');
    await page.evaluate(() => {
      window.__frameGaps = [];
      let last = performance.now();
      const tick = (now) => { window.__frameGaps.push(now - last); last = now; if (window.__frameGaps.length < 100000) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    const day = before.day;
    await press('KeyE');
    await wait((s) => s.clock.day > day && s.clock.timeOfDay > 0.2 && s.clock.timeOfDay < 0.5 && !s.player.busy, 'morning after sleep', 30000);
    await page.waitForTimeout(2000);
    const gaps = await page.evaluate(() => window.__frameGaps);
    const after = await snapshot();
    await shot('sleep-1-morning');
    const longest = Math.max(...gaps);
    return {
      pass: chestTotal(after) > chestTotal(before) && longest <= 100,
      bed: slept, handsFreeBefore: before.found.find((f) => f.id === 'moss') ?? null,
      chests: { before: before.chests.map((c) => c.count), after: after.chests.map((c) => c.count) },
      frames: gaps.length, longestFrameMs: Math.round(longest), over100: gaps.filter((g) => g > 100).length,
      note: 'frame gaps measured on this Mac with requestAnimationFrame: a freeze check, not a frame rate for any player device',
    };
  },

  async dax(base) {
    await load(base);
    await door('morning', () => window.__game.setTime(0.32));
    // Chest A is the second build's chest at 13,-232; chest B stands three tiles east, on the last flat ground before
    // the bank rises (18,-232 is two blocks up). A post north of each marks it, A's first, so Dax carries from A to B.
    const A = [13, -232], B = [16, -232];
    await door('give a chest and two job posts', () => { window.__game.give('collector_chest', 1); window.__game.give('job_post', 2); });
    await clickAt('collector_chest', B, [B[0], B[1] + 1]);
    await clickAt('job_post', [A[0], A[1] - 1], [A[0] + 1, A[1] - 1]);
    await clickAt('job_post', [B[0], B[1] - 1], [B[0] + 1, B[1] - 1]);
    await door('stand clear', () => window.__game.teleport(16.5, 22, -226.5));
    // The yard job, from Dax's card, as the rooms step of "A kitchen for Hobb" assigns a job.
    // Stand beside Dax on the side away from the nearest other person, so the prompt is his. He walks to his
    // morning work when the clock moves, so the spot is read again until his prompt shows.
    const besideDax = () => page.evaluate(() => {
      const actors = window.__game.view.game.actors, dax = actors.get('npc:dax')?.pos;
      if (!dax) return null;
      let other = null, best = 3;
      for (const [id, a] of actors) if (id.startsWith('npc:') && id !== 'npc:dax') { const d = Math.hypot(a.pos.x - dax.x, a.pos.z - dax.z); if (d < best) { best = d; other = a.pos; } }
      const ux = other ? dax.x - other.x : 0, uz = other ? dax.z - other.z : 1, n = Math.hypot(ux, uz) || 1;
      return { x: dax.x + (ux / n) * 1.1, z: dax.z + (uz / n) * 1.1 };
    });
    let talking = false;
    for (let tries = 0; tries < 8 && !talking; tries++) {
      const at = await besideDax();
      must(at, 'Dax is not on the land');
      await walk(at.x, at.z, 0.5).catch((error) => record({ type: 'walk-retry', error: String(error).slice(0, 120) }));
      talking = await wait((s) => s.prompt === 'Talk to Dax', 'Dax prompt', 1500).then(() => true, () => false);
    }
    must(talking, 'no Talk to Dax prompt beside him');
    await press('KeyE');
    record({ type: 'click', selector: '[data-job="yard"]' });
    await page.locator('[data-job="yard"]').click();
    await shot('dax-0-card');
    const lead = page.getByRole('button', { name: /Walk Dax to/ });
    record({ type: 'click', text: 'Walk Dax to a chest' });
    await lead.click();
    await walk(A[0] + 1.5, A[1] + 1.5, 0.4);
    await page.waitForFunction(() => window.__game.view.game.systems.settlement.settler('dax')?.job === 'yard', null, { timeout: 30000 });
    await door('stand clear', () => window.__game.teleport(15.5, 22, -225.5));
    const count = () => page.evaluate(([A, B]) => {
      const f = window.__game.view.game.systems.farms, c = (s) => (s ?? []).reduce((n, v) => n + v.count, 0);
      const dax = window.__game.view.game.actors.get('npc:dax')?.pos;
      return { a: c(f.store(...A)), b: c(f.store(...B)), dax: dax && { x: +dax.x.toFixed(2), z: +dax.z.toFixed(2) }, onBoard: f.creatures().filter((v) => v.kind === 'dax').map((v) => ({ x: v.x, z: v.z, state: v.state })) };
    }, [A, B]);
    const timeline = [];
    const stop = film('dax-haul');
    const start = await count();
    const began = Date.now();
    let first = null;
    while (Date.now() - began < 90000) {
      const c = await count();
      timeline.push({ t: Math.round((Date.now() - began) / 100) / 10, ...c });
      if (first === null && c.b > start.b) first = c.b - start.b;
      if (c.b - start.b >= 8) break;
      await page.waitForTimeout(1000);
    }
    const filmed = await stop();
    await shot('dax-1-after');
    writeFileSync(resolve(out, 'dax-timeline.json'), JSON.stringify(timeline, null, 2));
    const end = timeline.at(-1);
    const visitedA = timeline.some((v) => v.dax && Math.hypot(v.dax.x - A[0] - 0.5, v.dax.z - A[1] - 0.5) < 2.5);
    const visitedB = timeline.some((v) => v.dax && Math.hypot(v.dax.x - B[0] - 0.5, v.dax.z - B[1] - 0.5) < 2.5);
    return {
      pass: end.b - start.b >= 4 && first === 4 && visitedA && visitedB,
      firstTrip: first, gainedAtB: end.b - start.b, chestA: [start.a, end.a], chestB: [start.b, end.b],
      seconds: end.t, daxAtA: visitedA, daxAtB: visitedB, film: filmed.mp4, frames: filmed.frames,
    };
  },
};

let failed = 0;
try {
  server = spawn('bun', ['tools/serve.mjs', dist, String(port)], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((done, fail) => { server.stdout.on('data', (b) => { if (/pid \d+/.test(String(b))) done(); }); server.on('exit', (c) => fail(Error('server exited ' + c))); });
  browser = await launchChrome();
  report.renderer = browser.gameRenderer;
  let base = startRaw;
  for (const name of ['build', 'continue', 'hollowmere', 'sleep', 'dax']) {
    if (!only.includes(name)) continue;
    if (name !== 'build' && base === startRaw && only.includes('build')) { report.parts[name] = { pass: false, skipped: 'build failed' }; continue; }
    current = name;
    console.log(name);
    const errorsBefore = report.errors.length;
    try {
      const result = await parts[name](base);
      if (name === 'build') { base = result.raw; delete result.raw; }
      if (report.errors.length > errorsBefore) { result.pass = false; result.pageErrors = report.errors.slice(errorsBefore); }
      report.parts[name] = result;
    } catch (error) {
      report.parts[name] = { pass: false, error: String(error.stack ?? error) };
      if (page) await shot(name + '-failed').catch(() => {});
    }
    if (!report.parts[name].pass) failed++;
    console.log(`${report.parts[name].pass ? 'PASS' : 'FAIL'} ${name}`);
    persist();
  }
} finally {
  await browser?.close();
  if (server && server.exitCode === null) { server.kill(); await new Promise((r) => server.once('exit', r)); }
  persist();
}
process.exitCode = failed ? 1 : 0;
