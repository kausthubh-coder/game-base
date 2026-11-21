import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { launchChrome } from './lib/chrome.mjs';
// Start tools/demo.mjs dev farming-lab on the checkout port, or pass a built lab URL.
const url =
  process.argv[2] ??
  'http://127.0.0.1:' + JSON.parse(readFileSync('.artifacts/checkout.json', 'utf8')).port + '/';
const root = resolve('.artifacts/farming-lab');
mkdirSync(root, { recursive: true });
const browser = await launchChrome();
const errors = [];

try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: root, size: { width: 1280, height: 800 } },
  });
  const movie = page.video();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
  });
  await page.goto(url);
  await page.locator('canvas[data-mossling="loaded"]').waitFor();
  const title = page.locator('#objective'),
    counts = page.locator('#counts'),
    thought = page.locator('#thought');
  const checkText = (loc, text) => loc.filter({ hasText: text }).waitFor({ timeout: 8500 });
  await checkText(title, 'Branch the wheat ditch');
  await page.screenshot({ path: root + '/before.png' });
  // Use keyboard inspection to locate a tile, then real pointer input at its indicated position.
  async function arrowPick(keys) {
    await page.locator('#scene').focus();
    for (const key of keys) await page.keyboard.press(key);
    await page.locator('#focus-tile').waitFor();
    await page.waitForTimeout(70);
    const m = await page.locator('#focus-tile').boundingBox();
    assert(m);
    return { x: m.x + m.width / 2, y: m.y + m.height / 2 };
  }
  const a = await arrowPick(['ArrowLeft', 'ArrowDown']);
  // Capture points sequentially to allow a person to see each actual spade stroke.
  await page.waitForTimeout(500);
  await page.mouse.click(a.x, a.y);
  await checkText(title, 'Reach the rock');
  const b = await arrowPick(['ArrowRight']);
  await page.waitForTimeout(650);
  await page.mouse.click(b.x, b.y);
  await checkText(thought, 'Following the moss');
  await page.screenshot({ path: root + '/walking.png' });
  await checkText(thought, 'Settling into the moss');
  await checkText(counts, '1 shed');
  await page.screenshot({ path: root + '/shed.png' });
  await page.waitForTimeout(750);
  const c = await arrowPick(['ArrowUp']);
  await page.mouse.click(c.x, c.y);
  await checkText(title, 'Moss fiber gathered');
  await checkText(counts, '1 picked');
  await page.screenshot({ path: root + '/after.png' });
  const at = ['before', 'walking', 'shed', 'after'];
  await page.waitForTimeout(650);
  await page.close();
  const name = root + '/first-ditch.webm';
  await movie.saveAs(name);
  await movie.delete();
  const test = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  test.on('pageerror', (e) => errors.push(String(e)));
  test.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
  });
  await test.goto(url);
  await test.locator('canvas[data-mossling="loaded"]').waitFor();
  const menu = test.locator('#layout');
  const observe = async (layout, text) => {
    await menu.selectOption(layout);
    await checkText(
      test.locator('#objective'),
      { open: 'Open riverbank', roofed: 'Roofed pen', collector: 'Downhill collector' }[layout],
    );
    await checkText(test.locator('#counts'), text);
    await test.screenshot({ path: root + '/' + layout + '.png' });
    return test.locator('#counts').innerText();
  };
  const roofed = await observe('roofed', '1 shed');
  const open = await observe('open', '1 shed');
  // Sow on a wet sunny bank, harvest its sheaf, and see the two units reach the bag.
  await test.getByRole('button', { name: 'Sow wheat', exact: true }).click();
  await test.locator('#scene').focus();
  await test.keyboard.press('ArrowLeft');
  await test.keyboard.press('Enter');
  await test.locator('#subject').filter({ hasText: 'Ripe wheat' }).waitFor({ timeout: 20000 });
  await test.getByRole('button', { name: 'Gather', exact: true }).click();
  await test.locator('#scene').focus();
  await test.keyboard.press('Enter');
  await test.keyboard.press('Enter');
  await checkText(test.locator('#counts'), /Wheat\s+2 picked/);
  const collector = await observe('collector', /\b[1-9]\d* delivered/);
  // Record the saved contents at the ordinary pagehide boundary before reloading.
  await test.reload();
  await checkText(test.locator('#counts'), /\b[1-9]\d* delivered/);
  await menu.selectOption('broken');
  await test.waitForTimeout(4200);
  assert((await test.locator('#counts').innerText()).includes('0 shed'));
  await test.setViewportSize({ width: 390, height: 844 });
  await menu.selectOption('starter');
  await test.screenshot({ path: root + '/mobile.png' });
  assert(await test.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  const report = {
    url,
    renderer: browser.gameRenderer,
    fixtures: { open, roofed, collector },
    desktopActions: at,
    errors,
    video: name,
  };
  writeFileSync(root + '/browser.json', JSON.stringify(report, null, 2) + '\n');
  console.log(report);
} finally {
  await browser.close();
}
