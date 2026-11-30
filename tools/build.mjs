// The shared production build of this checkout (tools/lib/build.mjs): builds only when a build input changed since
// the last one, and prints the folder to serve.
//   bun tools/build.mjs            the folder, on stdout
//   bun tools/build.mjs --fresh    build again even when nothing changed
import { BUILDS, sharedBuild } from './lib/build.mjs';
import { rmSync } from 'node:fs';
import { sourceStamp } from './lib/build.mjs';
import { join } from 'node:path';

if (process.argv.includes('--fresh')) rmSync(join(BUILDS, sourceStamp()), { recursive: true, force: true });
console.log(await sharedBuild());
