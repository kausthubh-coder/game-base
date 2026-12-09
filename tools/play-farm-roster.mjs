import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { MEADOWS } from '../src/game/farming-lab/meadows.sim.ts';
import { launchChrome } from './lib/chrome.mjs';

// Every lesson's first farm, built by clicking the gold marker as a player would, with the tool the page picks
// for each tile. Then the page runs at 4x until the lesson's creature gives or its crop stands ripe, and a
// picture is saved. Pass a built lab's URL, or serve dist/demos/farming-lab on the checkout's port.
//   bun tools/play-farm-roster.mjs [lab-url]

// Click the painted gold guide in the rendered world.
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
      // The marker's gold, within a few steps for antialiasing.
      if (Math.abs(data[i] - 255) <= 4 && Math.abs(data[i + 1] - 219) <= 6 && Math.abs(data[i + 2] - 113) <= 8) {
        count++;
        sumX += x;
        sumY += y;
      }
    }
  assert(count > 8, 'the gold marker is visible');
  await page.mouse.click(rect.x + (rect.width * sumX) / (info.width * count), rect.y + (rect.height * sumY) / (info.height * count));
}

const url =
  process.argv[2] ?? 'http://127.0.0.1:' + JSON.parse(readFileSync('.artifacts/checkout.json', 'utf8')).port + '/';
const dir = resolve('.artifacts/farming-lab/roster');
mkdirSync(dir, { recursive: true });
const browser = await launchChrome();
const results = {};
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
  });
  for (const [id, meadow] of Object.entries(MEADOWS)) {
    await page.goto(url + '?farm=' + id);
    await page.evaluate(() => localStorage.clear());
    await page.goto(url + '?farm=' + id);
    await page.locator('canvas').waitFor();
    await page.locator('#objective').filter({ hasText: meadow.name }).waitFor();
    console.log('playing', id);
    const tiles = meadow.v1.reduce((n, st) => n + st.tiles.length, 0);
    for (let k = 0; k < tiles; k++) {
      await page.locator('#instruction').filter({ hasText: `(${tiles - k} to go)` }).waitFor({ timeout: 5000 });
      await page.waitForTimeout(150);
      await clickGuide(page);
    }
    await page.locator('#instruction').filter({ hasText: 'Watch the' }).waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '4×' }).click();
    // The lesson answers: its good is made, or the wheat it sowed stands ripe (read through the page's door).
    await page.waitForFunction(
      (good) => {
        const s = window.__lab.lab.s;
        return s.made[good] + (good === 'carrot_seeds' ? s.made.sunroot_seeds : 0) > 0 || (good === 'wheat' && s.tiles.some((t) => t.plant === 'wheat' && t.stage === 3));
      },
      meadow.good,
      { timeout: 45000 },
    );
    const strokes = await page.evaluate(() => window.__lab.lab.s.strokes);
    assert(strokes >= 1 && strokes <= tiles, `${id}: the first farm took ${strokes} clicks`);
    await page.screenshot({ path: dir + '/' + id + '.png' });
    results[id] = { strokes, counts: await page.locator('#counts').innerText() };
    console.log(meadow.name.padEnd(18), results[id].counts);
  }
  assert.deepEqual(errors, []);
  writeFileSync(dir + '/results.json', JSON.stringify({ url, results, errors }, null, 2) + '\n');
} finally {
  await browser.close();
}
