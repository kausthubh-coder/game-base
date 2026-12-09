// Does the game make sound after a player's first click, now that the sound engine is its own chunk
// (src/game/shell/sound.ts)? Plays the title in Chrome with the browser's real autoplay rule (a page may not start
// sound before a click or key) and listens to what reaches the speakers.
//
//   PLAY_PORT=<port> bun tools/check-sound-start.mjs --dist dist-<name> --out <new dir> [--delay 6000]
//
// Each case is a new page:
//   loaded   the engine's chunks have arrived, then one click on the title
//   early    the engine's chunks are held back `--delay` ms; one click on the title lands while they are held, and
//            nothing more is pressed
//   key      as early, with a key press instead of a click
// A case passes when, within 8 s of the chunks arriving or the click (whichever is later), the game's AudioContext
// runs and the signal at the speakers peaks over -60 dBFS. A control first checks the rule holds: before any input
// a page's new AudioContext is suspended.
//
// How it listens: before the page loads, every connection into an AudioContext's speakers is also connected to an
// analyser, and the page prints its peak to the console four times a second. Headless Chrome renders audio to a
// silent sink, so the analyser still sees it. The test never evaluates in the page before the input: Playwright
// runs an evaluate as a user gesture, which would let the page sound with no click at all.
// Writes report.json with each case's levels over time, and a title picture per case.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { launchChrome } from './lib/chrome.mjs';

const opt = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const port = Number(opt('port', process.env.PLAY_PORT));
const dist = opt('dist');
const out = resolve(opt('out', ''));
const delay = Number(opt('delay', '6000'));
if (!port || !dist || !opt('out')) throw Error('usage: PLAY_PORT=<port> bun tools/check-sound-start.mjs --dist <folder> --out <new folder>');
if (existsSync(out)) throw Error('--out must be a new folder');
mkdirSync(out, { recursive: true });

const ENGINE = /\/(audio|palettes)-[^/]+\.js$/;
const LOUD_DB = -60;
const LISTEN_MS = 8000;

/** Runs in the page before its scripts: taps every connection into a context's speakers. */
const tap = () => {
  const connect = AudioNode.prototype.connect;
  const taps = [];
  const contexts = [];
  const Real = window.AudioContext;
  window.AudioContext = class extends Real { constructor(...a) { super(...a); contexts.push(this); } };
  AudioNode.prototype.connect = function (target, ...rest) {
    const result = connect.call(this, target, ...rest);
    if (target instanceof AudioDestinationNode && !this.__tap) {
      const a = this.context.createAnalyser();
      a.fftSize = 2048;
      connect.call(this, a);
      this.__tap = a;
      taps.push(a);
    }
    return result;
  };
  const buffer = new Float32Array(2048);
  // Reported through the console: an evaluate from the test would count as a user gesture and spoil the case.
  setInterval(() => {
    let peak = 0;
    for (const a of taps) { a.getFloatTimeDomainData(buffer); for (const v of buffer) peak = Math.max(peak, Math.abs(v)); }
    const text = document.body?.innerText ?? '';
    console.log('__listen ' + JSON.stringify({ contexts: contexts.map((c) => c.state), taps: taps.length, db: peak > 0 ? 20 * Math.log10(peak) : null, title: !!window.__game && (text.includes('New game') || text.includes('Begin')) }));
  }, 250);
};
/** Runs in a page with no input: makes a context a second in, and says what state it is in. */
const control = () => {
  setTimeout(() => { const c = new AudioContext(); setTimeout(() => console.log('__control ' + c.state), 300); }, 1000);
};

const server = spawn('bun', ['tools/serve.mjs', dist, String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((done, fail) => { server.stdout.on('data', (b) => /pid \d+/.test(String(b)) && done()); server.on('exit', (c) => fail(Error('server exited ' + c))); });
// Chrome as every tool launches it keeps the real rule: a page may not start sound without a click or key (the
// control below proves it each run). Extra autoplay flags turned the rule off in a trial, so none are passed. Its
// muted output does not matter: the analysers sit before it.
const browser = await launchChrome();
const report = { dist, delay, renderer: browser.gameRenderer, cases: [] };
let failures = 0;
const fail = (why) => { console.log('FAIL ' + why); failures++; };
try {
  // The control: with no input, a new AudioContext stays suspended.
  {
    const page = await browser.newPage();
    await page.addInitScript(control);
    const said = new Promise((r) => page.on('console', (m) => { if (m.text().startsWith('__control ')) r(m.text().slice(10)); }));
    await page.goto(`http://127.0.0.1:${port}/favicon.svg`);
    const state = await Promise.race([said, new Promise((r) => setTimeout(() => r('no answer'), 5000))]);
    report.control = state;
    console.log(`control: a context made with no input is ${state}`);
    if (state !== 'suspended') fail(`the autoplay rule is off in this Chrome (a context with no input is ${state}); the cases below prove nothing`);
    await page.close();
  }

  for (const kind of ['loaded', 'early', 'key']) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(tap);
    const engine = { asked: 0, arrived: 0, held: kind !== 'loaded' };
    const started = Date.now();
    let release;
    const gate = new Promise((r) => { release = r; });
    await page.route(ENGINE, async (route) => {
      engine.asked++;
      if (engine.held) await gate;
      await route.continue();
    });
    page.on('requestfinished', (r) => { if (ENGINE.test(r.url())) engine.arrived++; });
    let last = null;
    const heardLog = [];
    page.on('console', (m) => { if (m.text().startsWith('__listen ')) { last = JSON.parse(m.text().slice(9)); last.ms = Date.now() - started; heardLog.push(last); } });
    const until = async (test, why, ms = 60000) => { const end = Date.now() + ms; while (Date.now() < end) { if (test()) return; await new Promise((r) => setTimeout(r, 50)); } throw Error('Timed out: ' + why); };
    await page.goto(`http://127.0.0.1:${port}/?hold=1`);
    // The title is up: the shell has asked for the engine by now.
    await until(() => last?.title, 'the title');
    if (kind === 'loaded') await until(() => engine.arrived >= 2, 'the engine');
    const before = last;
    if (kind !== 'loaded' && engine.arrived > 0) fail(`${kind}: the engine arrived before the input`);
    // A neutral spot on the title, away from its buttons: a click that only asks for sound.
    // A modifier alone (Shift, Ctrl) is not a user gesture to Chrome; W is a key a player presses first.
    const input = kind === 'key' ? 'press KeyW' : 'click 60,700';
    if (kind === 'key') await page.keyboard.press('KeyW'); else await page.mouse.click(60, 700);
    const inputAt = Date.now() - started;
    if (kind !== 'loaded') { await page.waitForTimeout(delay); engine.held = false; release(); }
    await until(() => engine.arrived >= 2, 'the engine after the input', 30000);
    const arrivedAt = Date.now() - started;
    await page.waitForTimeout(LISTEN_MS);
    const samples = heardLog.filter((s) => s.ms >= inputAt);
    const heard = samples.find((s) => s.db !== null && s.db > LOUD_DB && s.contexts.includes('running')) ?? null;
    const game = await page.evaluate(() => ({ sound: window.__game.state().sound ?? null }));
    await page.screenshot({ path: resolve(out, `title-${kind}.png`) });
    const peak = Math.max(...samples.map((s) => s.db ?? -Infinity));
    const row = { kind, input, inputAt, engineAsked: engine.asked, engineArrived: engine.arrived, arrivedAt, before, heard, peakDb: Number.isFinite(peak) ? Math.round(peak * 10) / 10 : null, game, errors, samples };
    report.cases.push(row);
    console.log(`${heard ? 'ok  ' : 'FAIL'} ${kind}: input at ${inputAt} ms, engine in at ${arrivedAt} ms, contexts ${JSON.stringify(samples.at(-1)?.contexts)}, peak ${row.peakDb} dBFS${heard ? `, heard at ${heard.ms} ms` : ''}`);
    if (!heard) failures++;
    if (errors.length) fail(`${kind}: page errors ${errors.slice(0, 3).join(' | ')}`);
    await page.close();
  }
} catch (error) {
  fail(String(error.stack ?? error));
} finally {
  report.failures = failures;
  writeFileSync(resolve(out, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.kill();
}
console.log(failures ? `FAIL ${failures}` : 'PASS');
process.exit(failures ? 1 : 0);
