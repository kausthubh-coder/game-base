import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { LESSONS } from '../src/game/farming-lab/meadows.sim.ts';
import { launchChrome } from './lib/chrome.mjs';

// Click the painted gold guide in the rendered world, just as a player would.
async function clickGuide(page) {
  const scene = page.locator('canvas');
  const rect = await scene.boundingBox();
  const { data, info } = await sharp(await scene.screenshot())
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let count = 0,
    sumX = 0,
    sumY = 0;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * info.channels;
      if (data[i] === 255 && data[i + 1] === 219 && data[i + 2] === 113) {
        count++;
        sumX += x;
        sumY += y;
      }
    }
  assert(count > 20, 'the gold placement or pickup marker is visible');
  await page.mouse.click(
    rect.x + (rect.width * sumX) / (info.width * count),
    rect.y + (rect.height * sumY) / (info.height * count),
  );
}

const url = process.argv[2];
if (!url) throw new Error('Pass the URL of a running Farming Lab.');
const dir = resolve('.artifacts/farming-lab/roster');
mkdirSync(dir, { recursive: true });
const browser = await launchChrome();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
  });
  await page.goto(url);
  await page.locator('canvas').waitFor();
  const results = {};
  for (const [key, lesson] of Object.entries(LESSONS)) {
    await page.locator('#layout').selectOption(key);
    const objective = page.locator('#objective');
    await objective.filter({ hasText: lesson.name }).waitFor();
    assert.equal(await page.locator('#instruction').innerText(), lesson.instruction);
    assert.match(await page.locator('#counts').innerText(), /0 produced/);
    await clickGuide(page);
    await page
      .locator('#counts')
      .filter({ hasText: /\b[1-9]\d* produced/ })
      .waitFor({ timeout: 25000 });
    results[key] = await page.locator('#counts').innerText();
    if (key === 'terrace' || key === 'trap') {
      await page
        .locator('#counts')
        .filter({ hasText: /\b[1-9]\d* delivered/ })
        .waitFor({ timeout: 10000 });
      results[key] = await page.locator('#counts').innerText();
    }
    await page.screenshot({ path: dir + '/' + key + '.png' });
    if (key !== 'terrace' && key !== 'trap') {
      await clickGuide(page);
      await page
        .locator('#counts')
        .filter({ hasText: /\b[1-9]\d* picked/ })
        .waitFor({ timeout: 5000 });
      results[key] = await page.locator('#counts').innerText();
    }
    console.log(lesson.name, results[key]);
  }
  assert.deepEqual(errors, []);
  writeFileSync(dir + '/results.json', JSON.stringify({ url, results, errors }, null, 2) + '\n');
} finally {
  await browser.close();
}
