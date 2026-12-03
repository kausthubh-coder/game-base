import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { launchChrome } from './lib/chrome.mjs';

// The Farming Lab played like a person: the Mossling lesson's first farm dug by clicks, the Mossling settling
// and shedding, the tuft picked up by keyboard. Then every lesson and the open meadow at each build, a
// picture each, and the page at phone width. Saves a clip and pictures in .artifacts/farming-lab/.
// Pass a built lab's URL, or serve dist/demos/farming-lab on the checkout's port.
//   bun tools/play-farming-lab.mjs [lab-url]
const url =
  process.argv[2] ?? 'http://127.0.0.1:' + JSON.parse(readFileSync('.artifacts/checkout.json', 'utf8')).port + '/';
const root = resolve('.artifacts/farming-lab');
mkdirSync(root + '/builds', { recursive: true });
const browser = await launchChrome();
const errors = [];
const watch = (page) => {
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
  });
};
const state = (page) => page.evaluate(() => window.__lab.lab.s);

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, recordVideo: { dir: root, size: { width: 1280, height: 800 } } });
  const movie = page.video();
  watch(page);
  await page.goto(url + '?farm=moss');
  await page.evaluate(() => localStorage.clear());
  await page.goto(url + '?farm=moss');
  await page.locator('canvas').waitFor();
  const instruction = page.locator('#instruction');
  await instruction.filter({ hasText: 'use Dig on the gold tile (2 to go)' }).waitFor();
  await page.screenshot({ path: root + '/play-before.png' });
  // The two digs, by keyboard focus and a real click on the indicated tile.
  async function arrowPick(keys) {
    await page.locator('#scene').focus();
    for (const key of keys) await page.keyboard.press(key);
    await page.locator('#focus-tile').waitFor();
    await page.waitForTimeout(80);
    const m = await page.locator('#focus-tile').boundingBox();
    assert(m);
    return { x: m.x + m.width / 2, y: m.y + m.height / 2 };
  }
  // The inspected tile starts at (7, 5); the digs are (7, 4) and (8, 4), beside the stone at (8, 3).
  const a = await arrowPick(['ArrowUp']);
  await page.mouse.click(a.x, a.y);
  await instruction.filter({ hasText: '(1 to go)' }).waitFor();
  const b = await arrowPick(['ArrowRight']);
  await page.waitForTimeout(400);
  await page.mouse.click(b.x, b.y);
  await instruction.filter({ hasText: 'Watch the moss fiber come' }).waitFor();
  const tags = page.locator('#tags .mood');
  await tags.filter({ hasText: 'Mossling · going' }).waitFor({ timeout: 4000 });
  await page.screenshot({ path: root + '/play-walking.png' });
  await tags.filter({ hasText: 'Mossling · settling' }).waitFor({ timeout: 10000 });
  await page.locator('#counts').filter({ hasText: 'Moss fiber · 1 made' }).waitFor({ timeout: 6000 });
  await page.screenshot({ path: root + '/play-shed.png' });
  // It waits beside its tuft until a hand takes it.
  await tags.filter({ hasText: 'Mossling · waiting' }).waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: 'Pick up', exact: true }).click();
  await page.locator('#scene').focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await page.locator('#counts').filter({ hasText: '1 in the bag or a chest' }).waitFor({ timeout: 4000 });
  await page.screenshot({ path: root + '/play-after.png' });
  const played = await state(page);
  assert.equal(played.got.moss_fiber, 1);
  assert.equal(played.strokes, 3);
  await page.waitForTimeout(500);
  await page.close();
  await movie.saveAs(root + '/play-moss-v1.webm');
  await movie.delete();

  // Every place at each build: it loads, runs, makes no error, and shows its tags.
  const test = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(test);
  const ids = await (async () => {
    await test.goto(url);
    return test.locator('#layout option').evaluateAll((os) => os.map((o) => o.value));
  })();
  // Twelve lessons, the open meadow and the sorting store.
  assert.equal(ids.length, 14);
  const seen = {};
  for (const id of ids)
    for (const build of id === 'open' || id === 'sorting' ? ['none'] : ['V1', 'V2', 'V3']) {
      await test.goto(`${url}?farm=${id}${build === 'none' ? '' : `&build=${build}`}&skip=200`);
      await test.locator('canvas').waitFor();
      await test.waitForTimeout(400);
      const s = await state(test);
      const tagCount = await test.locator('#tags .tag:not([hidden])').count();
      seen[`${id} ${build}`] = { tick: s.tick, made: Object.values(s.made).reduce((n, v) => n + v, 0), tags: tagCount };
      await test.screenshot({ path: `${root}/builds/${id}-${build.toLowerCase()}.png` });
    }
  for (const [name, row] of Object.entries(seen)) {
    assert(row.tick >= 4000, `${name} ran`);
    // A V3 runs with no hand, so it has made goods by now; V1 and V2 wait on a hand.
    if (name.endsWith('V3')) assert(row.made > 0, `${name} made goods`);
  }
  // The whole page fits a phone's width.
  await test.setViewportSize({ width: 390, height: 844 });
  await test.goto(url + '?farm=kitchen&build=V2');
  await test.locator('canvas').waitFor();
  await test.screenshot({ path: root + '/mobile.png' });
  assert(await test.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  writeFileSync(root + '/play.json', JSON.stringify({ url, played: { got: played.got.moss_fiber, strokes: played.strokes }, seen, errors }, null, 2) + '\n');
  console.log(`played the moss lesson by hand and loaded ${Object.keys(seen).length} builds with no errors`);
} finally {
  await browser.close();
}
