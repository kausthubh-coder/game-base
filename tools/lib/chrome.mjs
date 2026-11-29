import { chromeExecutable } from './chrome-path.mjs';
import { chromium } from 'playwright-core';
import { waitForRoom } from './room.mjs';

export async function rendererOf(page) {
  return page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) throw new Error('Chrome could not create a WebGL context');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  });
}

/**
 * All browser tools use the same graphics policy. Explicit software selection wins. A Chrome with the game holds
 * 1.5 to 2.5 GB on this Mac, so it waits first for room (tools/lib/room.mjs).
 */
export async function launchChrome(options = {}) {
  await waitForRoom('Chrome');
  const { software = process.argv.includes('--software') || process.env.CHROME_SOFTWARE === '1', ...rest } = options;
  const args = (rest.args ?? []).filter(arg => !arg.includes('swiftshader'));
  if (software) args.push('--enable-unsafe-swiftshader', '--use-angle=swiftshader');
  const browser = await chromium.launch({
    executablePath: chromeExecutable({ cached: chromium.executablePath() }),
    headless: true, ...rest, args,
  });
  try {
    const page = await browser.newPage();
    browser.gameRenderer = await rendererOf(page);
    console.log(`Chrome renderer: ${browser.gameRenderer}`);
    await page.close();
    return browser;
  } catch (error) {
    await browser.close();
    throw error;
  }
}
