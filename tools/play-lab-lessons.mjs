// Play the built Farming Lab in Chrome. Run each mode inside the look slot.
// bun tools/slot.mjs --look -- bun tools/play-lab-lessons.mjs [roster|readability|controls] [lesson ...]
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { STEP } from '../src/game/kernel.sim.ts';
import { MEADOWS } from '../src/game/farming-lab/meadows.sim.ts';
import { DIAL } from '../src/game/farming-lab/numbers.sim.ts';
import { launchChrome } from './lib/chrome.mjs';

const [mode = 'roster', ...lessons] = process.argv.slice(2);
const port = JSON.parse(readFileSync('.artifacts/checkout.json', 'utf8')).port;
const url = process.env.LAB_URL ?? 'http://127.0.0.1:' + port + '/';
const dir = process.env.LAB_ARTIFACTS ?? '.artifacts/test-lab';
mkdirSync(dir, { recursive: true });
const save = (name, data) => writeFileSync(dir + '/' + name + '.json', JSON.stringify(data, null, 2) + '\n');

const browser = await launchChrome();
const errors = [];
const timeout = 5000;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: mode === 'controls' });
  await page.addInitScript(() => {
    window.addEventListener('pointerup', (event) => {
      if (event.target instanceof HTMLCanvasElement) window.lastLabClickTick = window.__lab.lab.s.tick;
    }, { capture: true });
  });
  page.setDefaultTimeout(timeout);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  page.on('requestfailed', (r) => {
    if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.failure()?.errorText + ' ' + r.url());
  });
  const picture = (name) => page.screenshot({ path: dir + '/' + name + '.png' });
  const canvas = page.locator('canvas[data-calls]');
  const instruction = page.locator('#instruction');
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  const board = (farm, build, skip, quality) => {
    const query = new URLSearchParams({ farm });
    if (build) query.set('build', build);
    if (skip) query.set('skip', String(skip));
    if (quality) query.set('quality', quality);
    return new URL('?' + query, url);
  };
  async function load(farm, build, skip, quality) {
    const response = await page.goto(board(farm, build, skip, quality).href);
    assert(response.ok(), 'lab loaded');
    await canvas.waitFor();
    if (build) await page.locator('[data-build="' + build + '"][aria-pressed="true"]').waitFor();
  }
  async function clickGold() {
    const rect = await canvas.boundingBox();
    const { data, info } = await sharp(await canvas.screenshot()).removeAlpha().raw()
      .toBuffer({ resolveWithObject: true });
    let count = 0;
    let sumX = 0;
    let sumY = 0;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        const i = (y * info.width + x) * info.channels;
        if (Math.abs(data[i] - 255) <= 4 && Math.abs(data[i + 1] - 219) <= 6 && Math.abs(data[i + 2] - 113) <= 8) {
          count++;
          sumX += x;
          sumY += y;
        }
      }
    }
    assert(count > 8, 'the gold marker is visible');
    const x = rect.x + (rect.width * sumX) / (info.width * count);
    const y = rect.y + (rect.height * sumY) / (info.height * count);
    if (mode === 'controls') await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    return { x, y };
  }
  async function playV1(farm) {
    const steps = Number((await instruction.innerText()).match(/\((\d+) to go\)/)?.[1]);
    assert(steps >= 1, 'guide gives a first step');
    const moves = [];
    await click('4×');
    let startTick;
    for (let left = steps; left > 0; left--) {
      await instruction.filter({ hasText: '(' + left + ' to go)' }).waitFor();
      moves.push(await clickGold());
      if (left > 1) continue;
      startTick = await page.evaluate(() => window.lastLabClickTick);
    }
    await instruction.filter({ hasText: 'Watch the' }).waitFor();
    const limit = farm === 'rootsnare' ? DIAL.cycleDay + 1 : 30;
    const answer = await page.waitForFunction(({ startTick, limitTicks, good }) => {
      const { s, run } = window.__lab.lab;
      const original = run.pristine.tiles;
      const countText = document.querySelector('#counts').textContent;
      const producerEvent = s.events.find((event) => event.kind === 'made' && event.tick >= startTick &&
        (event.item === good || (good === 'carrot_seeds' && event.item === 'sunroot_seeds')));
      if (producerEvent) return { type: 'made', item: producerEvent.item, tick: producerEvent.tick };
      if (good === 'wheat' && s.tiles.some((t, i) => t.plant === 'wheat' && t.stage === 3 && original[i].plant !== 'wheat'))
        return { type: 'ripe', tick: s.tick };
      if (s.tick >= startTick + limitTicks) return { type: 'timeout', tick: s.tick, countText };
    }, { startTick, limitTicks: Math.round(limit / STEP), good: MEADOWS[farm].good }, { timeout: (limit + 8) * 1000 });
    const result = await answer.jsonValue();
    if (result.type === 'made') await page.locator('#counts').filter({ hasText: /[1-9]\d* made/ }).waitFor();
    return {
      ...result, startTick, seconds: Number(((result.tick - startTick) * STEP).toFixed(2)), moves,
      counts: await page.locator('#counts').innerText(),
    };
  }
  async function tagsAt() {
    // Give pending art requests time to finish, then read the lab's own Three.js frame counters.
    await page.waitForLoadState('networkidle');
    await page.locator('canvas[data-mossling="loaded"]').waitFor();
    return canvas.evaluate((el) => ({
      tick: window.__lab.lab.s.tick,
      tags: [...document.querySelectorAll('#tags .farm:not([hidden])')].map((tag) => tag.textContent),
      counts: {
        calls: Number(el.dataset.calls),
        triangles: Number(el.dataset.triangles),
        width: el.width, height: el.height,
      },
    }));
  }

  if (mode === 'roster') {
    await load('moss');
    const roster = (await page.locator('#layout option').evaluateAll((options) =>
      options.map((o) => [o.value, o.textContent]))).filter(([id]) => Object.hasOwn(MEADOWS, id));
    assert.equal(roster.length, 12);
    const results = {};
    for (const [farm, name] of roster) {
      if (lessons.length && !lessons.includes(farm)) continue;
      const row = results[farm] = { name };
      await load(farm);
      try {
        row.v1 = await playV1(farm);
      } catch (error) {
        row.v1 = { error: String(error), instruction: await instruction.innerText(), counts: await page.locator('#counts').innerText() };
      }
      await picture(farm);
      for (const tier of ['V2', 'V3']) {
        await click(tier);
        await click('Load it');
        await page.locator('[data-build="' + tier + '"][aria-pressed="true"]').waitFor();
        row[tier] = [];
        for (const second of [180, 200, 300]) {
          await load(farm, tier, second, tier === 'V3' ? 'low' : undefined);
          row[tier].push(await tagsAt());
        }
      }
      await load(farm, 'V3', 200);
      row.v3Default = await tagsAt();
      console.log(farm, JSON.stringify(row));
      save('roster' + (lessons.length ? '-' + lessons[0] : ''), { renderer: browser.gameRenderer, results, errors });
    }
  } else if (mode === 'readability') {
    await page.addInitScript(() => {
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (fn) => raf((now) => { if (!window.holdFrame) fn(now); });
    });
    await load('open', undefined, 9);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => { window.holdFrame = true; });
    // A single still. Hide the text overlays so all answers must come from the picture.
    await page.addStyleTag({ content: '#tags, .objective { visibility: hidden }' });
    const targets = [
      [0, 0, 'height'], [2, 2, 'moisture'], [2, 6, 'water'], [9, 6, 'water'], [12, 6, 'water'],
      [3, 5, 'stone'], [6, 5, 'light'], [4, 7, 'light'], [8, 7, 'moisture'], [12, 7, 'light'],
    ];
    const snapshot = await page.evaluate((targets) => {
      const { s, run: { land } } = window.__lab.lab;
      const tiles = targets.map(([x, z, question]) => {
        const i = z * 16 + x;
        const t = s.tiles[i];
        return {
          x, z, h: t.h, question,
          water: land.water[i] ? (land.flow[i] >= 0 ? 'flowing' : 'still') : 'no water',
          moisture: land.water[i] ? 'wet' : land.damp[i] ? 'damp' : 'dry',
          light: ['shade', 'sun', 'lamp'][land.light[i]], surface: t.surface, moss: t.moss,
        };
      });
      const actors = ['mossling', 'thistlehog', 'fox', 'gearling', 'rootsnare'].map((kind) => {
        const a = s.actors.find((actor) => actor.kind === kind && actor.at >= 0);
        return { ...a, h: s.tiles[a.at].h };
      });
      return { tick: s.tick, tiles, actors };
    }, targets);
    const marks = [
      ...snapshot.tiles.map((t, i) => ({ ...t, label: String(i + 1), lift: 0.05 })),
      ...snapshot.actors.map((a, i) => ({ ...a, label: 'ABCDE'[i], lift: 0.34 })),
    ];
    await page.evaluate((marks) => {
      const box = document.querySelector('#scene').getBoundingClientRect();
      for (const { x, z, lift, label } of marks) {
        const at = window.__lab.screenAt(x, z, lift);
        const left = at.x - box.left, top = at.y - box.top;
        const mark = document.createElement('span');
        mark.textContent = label;
        mark.style.cssText = 'position:absolute;z-index:9;pointer-events:none;border:1px solid white;border-radius:50%;'
          + 'width:20px;height:20px;text-align:center;font:700 12px/18px sans-serif;'
          + 'color:white;box-shadow:1px 1px 3px black;transform:translate(-50%,-110%);';
        mark.style.background = /[A-E]/.test(label) ? '#603459' : '#14375a';
        Object.assign(mark.style, { left: left + 'px', top: top + 'px' });
        document.querySelector('#scene').append(mark);
      }
    }, marks);
    await page.locator('#scene').screenshot({ path: dir + '/readability.png' });
    save('readability-truth', snapshot);
    save('readability-questions', {
      tick: snapshot.tick, errors,
      tiles: targets.map(([, , question], i) => ({ label: i + 1, question })),
      actors: 'ABCDE'.split('').map((label) => ({ label, question: 'mood' })),
    });
  } else if (mode === 'controls') {
    await load('moss');
    await picture('desktop-start');
    // Mossling stones is one authored stroke: a reload brings back the finished guide, with no step to click.
    await clickGold();
    await page.reload();
    await canvas.waitFor();
    const mossReloaded = await instruction.innerText();
    assert.match(mossReloaded, /^Watch the moss fiber come/, 'the finished Mossling guide comes back');
    // Wheat field has two steps, so it checks a guide that is part done.
    await load('wheat');
    await clickGold();
    // The feedback names the tool just used, not the next step's (docs/bugs/farming-lab-guide-confirms-next-tool.md).
    const afterDig = await page.locator('#feedback').innerText();
    assert.equal(afterDig, 'Dig.', 'the feedback names the tool that dug');
    await page.reload();
    await canvas.waitFor();
    const reloaded = await instruction.innerText();
    assert.match(reloaded, /use Sow wheat .*\(1 to go\)/, 'a reload carries on at the Sow wheat step');
    await picture('guide-after-reload');
    await click('Look');
    // The guide names the step's tool even while Look is picked (fixed in 11f60867).
    await instruction.filter({ hasText: 'use Sow wheat' }).waitFor();
    await clickGold();
    const wrongTool = await instruction.innerText();
    assert.match(wrongTool, /use Sow wheat .*\(1 to go\)/, 'Look on the gold tile leaves the step up');
    await picture('guide-wrong-tool');
    const beforeCancel = await page.locator('#counts').innerText();
    await click('V3');
    await click('Keep playing');
    const afterCancel = await page.locator('#counts').innerText();
    await click('V3');
    await click('Load it');
    await page.locator('[data-build="V3"][aria-pressed="true"]').waitFor();
    // At V3 the closing line names no better build to load.
    const v3Guide = await instruction.innerText();
    assert.equal(v3Guide, 'Watch the wheat come. This is its best build.', 'V3 names no build left to load');
    await click('Mound');
    await page.locator('#scene').focus();
    await page.keyboard.press('Enter');
    await page.locator('#counts').filter({ hasText: '1 strokes' }).waitFor();
    await picture('v3-edit-before-reload');
    await page.reload();
    await canvas.waitFor();
    const afterV3Reload = await page.locator('#counts').innerText();
    await picture('v3-edit-after-reload');
    await load('wheat', 'V2', 200);
    await picture('wheat-v2-no-tag');
    await load('moss', 'V3', 200, 'low');
    await picture('quality-low');
    await load('bees', 'V3', 200);
    await tagsAt();
    const overlappingTags = await page.locator('#tags .tag:not([hidden])').evaluateAll((tags) =>
      tags.flatMap((a, i) => tags.slice(i + 1).flatMap((b) => {
        const first = a.getBoundingClientRect();
        const second = b.getBoundingClientRect();
        const width = Math.min(first.right, second.right) - Math.max(first.left, second.left);
        const height = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top);
        return width > 0 && height > 0 ? [{ tags: [a.textContent, b.textContent], width, height }] : [];
      })));
    await picture('bees-v3-tags');
    await load('bramble', 'V3', 200);
    const brambleRates = await tagsAt();
    const brambleCount = await page.locator('#counts').innerText();
    await picture('bramble-v3-tags');
    await page.setViewportSize({ width: 390, height: 844 });
    await load('moss', 'V1');
    await page.locator('#restart').tap();
    await page.getByRole('button', { name: 'Load it' }).tap();
    // Mossling stones is one authored stroke since 11f60867: a click on the gold tile digs the whole line.
    await instruction.filter({ hasText: '(1 to go)' }).waitFor();
    await picture('phone-390');
    await clickGold();
    await instruction.filter({ hasText: 'Watch the' }).waitFor();
    const phoneGuide = await instruction.innerText();
    // The first fiber that lies still is the gold tile, to pick up (docs/bugs/farming-lab-moss-pickup-hint.md).
    await click('4×');
    await instruction.filter({ hasText: 'Use Pick up on the gold tile' }).waitFor({ timeout: 60000 });
    await click('4×');
    const phonePickupHint = await instruction.innerText();
    await picture('phone-moss-pickup-hint');
    await page.getByRole('button', { name: 'Pick up', exact: true }).tap();
    await clickGold();
    await page.locator('#counts').filter({ hasText: /[1-9]\d* in the bag/ }).waitFor();
    await instruction.filter({ hasText: 'Load V2 or V3' }).waitFor();
    const phoneAfterPickup = await instruction.innerText();
    await picture('phone-moss-picked-up');
    // At phone width too, Dig on the wheat ditch says Dig (the bug's own repro).
    await load('wheat');
    await page.locator('#restart').tap();
    await page.getByRole('button', { name: 'Load it' }).tap();
    await instruction.filter({ hasText: '(2 to go)' }).waitFor();
    await clickGold();
    const phoneWheatDig = await page.locator('#feedback').innerText();
    assert.equal(phoneWheatDig, 'Dig.', 'the feedback names the tool that dug, at 390 px');
    await picture('phone-wheat-dig');
    const phone = await page.evaluate(() => ({
      viewport: innerWidth, scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      controls: ['layout', 'restart', 'dial', 'speed', 'tools'].map((id) => {
        const r = document.getElementById(id).getBoundingClientRect();
        return { id, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      }),
    }));
    await page.setViewportSize({ width: 320, height: 700 });
    await load('kitchen', 'V3', 200);
    await picture('phone-320');
    const narrow = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      sceneTop: document.querySelector('#scene').getBoundingClientRect().top,
      speedBottom: document.querySelector('#speed').getBoundingClientRect().bottom,
    }));
    save('controls', {
      mossReloaded, afterDig, reloaded, v3Guide, wrongTool, beforeCancel, afterCancel, afterV3Reload,
      phoneGuide, phonePickupHint, phoneAfterPickup, phoneWheatDig, phone, narrow, overlappingTags, brambleRates, brambleCount, errors,
    });
  } else {
    throw new Error('Unknown mode ' + mode);
  }
} finally {
  await browser.close();
}
