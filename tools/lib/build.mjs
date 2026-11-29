// One production build per checkout and source state, shared by every tool that serves the game. Before this, one
// `bun run verify` built the game five times (the build part, shots, the play session, build mode, the camera
// drag), each into its own folder, and those folders were never removed.
//   const site = await sharedBuild();   // the folder to serve
//   bun tools/build.mjs                 // the same from the command line; prints the folder
// The build goes to .artifacts/builds/<stamp>/, where the stamp covers every file the build reads: src/, public/,
// index.html, the Vite config and its asset plugin, the packages and the env files, by path, size and time changed.
// The same stamp reuses the folder. A changed file makes a new one, so a session still serving the old build is not
// pulled out from under it, and only the newest KEEP builds stay. Two tools asking at once build once: the second
// waits on a lock.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
export const BUILDS = join(ROOT, '.artifacts/builds');
const KEEP = 2;
const INPUTS = ['src', 'public', 'index.html', 'vite.config.ts', 'tools/asset-build.mjs', 'tools/asset-worker.js', 'package.json', 'bun.lock', 'tsconfig.json'];
const ENV_FILES = ['.env', '.env.local', '.env.production', '.env.production.local'];

/** The stamp of the build inputs as they stand. */
export function sourceStamp(root = ROOT) {
  const listed = spawnSync('git', ['ls-files', '-co', '--exclude-standard', '-z', '--', ...INPUTS], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 2 ** 20 });
  if (listed.status !== 0) throw new Error(`git ls-files failed: ${listed.stderr}`);
  const files = [...new Set([...listed.stdout.split('\0').filter(Boolean), ...ENV_FILES])].sort();
  const hash = createHash('sha256');
  for (const file of files) {
    try {
      const s = statSync(join(root, file));
      hash.update(`${file}\0${s.size}\0${s.mtimeMs}\n`);
    } catch {
      hash.update(`${file}\0missing\n`);
    }
  }
  return hash.digest('hex').slice(0, 12);
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

function prune(keep) {
  if (!existsSync(BUILDS)) return;
  const done = readdirSync(BUILDS).filter((n) => /^[0-9a-f]{12}$/.test(n) && existsSync(join(BUILDS, n, '.built')))
    .map((n) => ({ n, at: statSync(join(BUILDS, n, '.built')).mtimeMs })).sort((a, b) => b.at - a.at);
  for (const { n } of done.slice(KEEP)) if (n !== keep) rmSync(join(BUILDS, n), { recursive: true, force: true });
  // A build that never finished, with no live builder.
  for (const n of readdirSync(BUILDS)) {
    const dir = join(BUILDS, n);
    if (!/^[0-9a-f]{12}$/.test(n) || existsSync(join(dir, '.built')) || existsSync(join(BUILDS, `${n}.lock`))) continue;
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The newest finished shared build, whatever the sources are now, or null: for a tool's --no-build. */
export function latestBuild() {
  if (!existsSync(BUILDS)) return null;
  const done = readdirSync(BUILDS).filter((n) => /^[0-9a-f]{12}$/.test(n) && existsSync(join(BUILDS, n, '.built')))
    .sort((a, b) => statSync(join(BUILDS, b, '.built')).mtimeMs - statSync(join(BUILDS, a, '.built')).mtimeMs);
  return done.length ? join(BUILDS, done[0]) : null;
}

/** Builds when the sources changed since the last build, and returns the folder to serve. */
export async function sharedBuild({ log = (s) => console.error(s), quiet = false } = {}) {
  const stamp = sourceStamp();
  const site = join(BUILDS, stamp), lock = join(BUILDS, `${stamp}.lock`);
  mkdirSync(BUILDS, { recursive: true });
  for (let waited = 0; ; waited++) {
    if (existsSync(join(site, '.built'))) {
      writeFileSync(join(site, '.built'), new Date().toISOString());
      log(`build: reusing ${site}`);
      return site;
    }
    let fd;
    try { fd = openSync(lock, 'wx'); }
    catch {
      const owner = Number(readFileSync(lock, 'utf8') || 0);
      if (owner && !alive(owner)) { rmSync(lock, { force: true }); continue; }
      if (waited % 30 === 0) log(`build: another tool (pid ${owner}) is building ${stamp}; waiting`);
      await delay(1000);
      continue;
    }
    writeFileSync(fd, String(process.pid)); closeSync(fd);
    try {
      rmSync(site, { recursive: true, force: true });
      const started = Date.now();
      const child = spawn('bun', ['x', 'vite', 'build', '--outDir', site, '--emptyOutDir', '--logLevel', quiet ? 'error' : 'warn'], { cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit'] });
      const code = await new Promise((done) => { child.on('error', () => done(1)); child.on('exit', (c) => done(c ?? 1)); });
      if (code !== 0) { rmSync(site, { recursive: true, force: true }); throw new Error(`the build exited ${code}`); }
      writeFileSync(join(site, '.built'), new Date().toISOString());
      log(`build: built ${site} in ${((Date.now() - started) / 1000).toFixed(1)} s`);
      prune(stamp);
      return site;
    } finally { rmSync(lock, { force: true }); }
  }
}
