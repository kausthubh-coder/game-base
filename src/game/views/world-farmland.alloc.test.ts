import { expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';

test('all twelve V3 farms reuse their frame and refresh storage', async () => {
  // The probe installs a module loader and DOM stubs. Isolate them from the game's other tests.
  const fixture = fileURLToPath(new URL('./tests/farm-allocation-fixture.mjs', import.meta.url));
  const child = Bun.spawn([process.execPath, fixture], { stderr: 'pipe', stdout: 'ignore' });
  const error = await new Response(child.stderr).text();
  expect(await child.exited, error).toBe(0);
}, 30_000);
