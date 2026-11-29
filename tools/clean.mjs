// Frees the disk this checkout's tools filled with things that can be made again. Keep .artifacts under 300 MB.
//   bun tools/clean.mjs                 what it would remove, and how much
//   bun tools/clean.mjs --yes           remove it
//   bun tools/clean.mjs --journals 7    also play journals (pictures) older than 7 days
//   bun tools/clean.mjs --every-checkout  report every game checkout on this machine, remove nothing
// It removes only builds the tools made and will make again: dist/, the folders the converted tools used to build
// into (dist-build, dist-drag, dist-sight, dist-play, .artifacts/play/site and the like) and all but the newest two
// shared builds in .artifacts/builds. Any other dist-<name>/ or build under .artifacts may be an immutable runtime a
// chapter's evidence names (dist-beta-help-58446565 is one): it lists them and leaves them. It never removes a
// folder a running process names, such as the one a server is serving.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? null : args[i + 1]; };
const here = resolve(import.meta.dirname, '..');
const KEEP = 2;
const OLD_SITES = ['dist', 'dist-build', 'dist-drag', 'dist-sight', 'dist-play', '.artifacts/play/site', '.artifacts/play/ui-site', '.artifacts/shots/site', '.artifacts/look/site'];

/** Every path a running process has on its command line. */
function inUse() {
  const ps = spawnSync('ps', ['-Ao', 'command='], { encoding: 'utf8', maxBuffer: 64 * 2 ** 20 }).stdout ?? '';
  return ps;
}

const sizeMB = (path) => Number((spawnSync('du', ['-sk', path], { encoding: 'utf8' }).stdout ?? '0').split(/\s/)[0]) / 1024;

/** Folders under .artifacts with a built game in them, found without walking into big trees twice. */
function builtFolders(dir, found = [], depth = 0) {
  if (depth > 4 || !existsSync(dir)) return found;
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return found; }
  if (entries.some((e) => e.name === 'index.html') && existsSync(join(dir, 'assets/fingerprinted'))) { found.push(dir); return found; }
  for (const e of entries) if (e.isDirectory() && e.name !== 'node_modules') builtFolders(join(dir, e.name), found, depth + 1);
  return found;
}

export function plan(root, { journalDays = null, running = inUse() } = {}) {
  const remove = [], kept = [];
  const named = (text) => new RegExp(`(^|[\\s=])${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(/|\\s|$)`, 'm');
  const busy = (path) => named(path).test(running) || named(relative(root, path)).test(running);
  for (const site of OLD_SITES) if (existsSync(join(root, site))) remove.push({ path: join(root, site), why: 'a build a tool makes again' });
  for (const name of readdirSync(root)) if (name.startsWith('dist-') && !OLD_SITES.includes(name)) kept.push({ path: join(root, name), why: 'a named build, maybe an immutable runtime' });
  const builds = join(root, '.artifacts/builds');
  if (existsSync(builds)) {
    const done = readdirSync(builds).filter((n) => /^[0-9a-f]{12}$/.test(n))
      .map((n) => ({ n, at: existsSync(join(builds, n, '.built')) ? statSync(join(builds, n, '.built')).mtimeMs : 0 }))
      .sort((a, b) => b.at - a.at);
    for (const { n } of done.slice(KEEP)) remove.push({ path: join(builds, n), why: 'an older shared build' });
  }
  const removing = new Set(remove.map((r) => r.path));
  for (const dir of builtFolders(join(root, '.artifacts'))) {
    if ([...removing].some((p) => dir === p || dir.startsWith(`${p}/`)) || dir.startsWith(`${builds}/`)) continue;
    kept.push({ path: dir, why: 'a build kept in an evidence folder' });
  }
  if (journalDays !== null) {
    const journals = join(root, '.artifacts/play/journal');
    const cutoff = Date.now() - journalDays * 86400000;
    if (existsSync(journals)) for (const n of readdirSync(journals)) {
      const path = join(journals, n);
      if (statSync(path).mtimeMs < cutoff) remove.push({ path, why: `a play journal older than ${journalDays} days` });
    }
  }
  for (const r of remove.filter((r) => busy(r.path))) kept.push({ path: r.path, why: 'a running process uses it' });
  return { remove: remove.filter((r) => !busy(r.path)), kept };
}

if (import.meta.main) {
  const journalDays = opt('journals') === null ? null : Number(opt('journals'));
  if (args.includes('--every-checkout')) {
    const list = spawnSync('git', ['worktree', 'list', '--porcelain'], { cwd: here, encoding: 'utf8' }).stdout;
    const roots = [...list.matchAll(/^worktree (.*)$/gm)].map((m) => m[1]).filter(existsSync);
    let total = 0, freeable = 0;
    for (const root of roots) {
      const artifacts = existsSync(join(root, '.artifacts')) ? sizeMB(join(root, '.artifacts')) : 0;
      const { remove, kept } = plan(root, { journalDays });
      const mb = remove.reduce((n, r) => n + sizeMB(r.path), 0);
      const evidence = kept.reduce((n, r) => n + sizeMB(r.path), 0);
      total += artifacts; freeable += mb;
      console.log(`${String(Math.round(artifacts)).padStart(7)} MB .artifacts  ${String(Math.round(mb)).padStart(6)} MB builds to free  ${String(Math.round(evidence)).padStart(6)} MB builds in evidence  ${root}`);
    }
    console.log(`\n${Math.round(total)} MB in .artifacts over ${roots.length} checkouts; ${Math.round(freeable)} MB of builds can go (each owner runs bun tools/clean.mjs --yes).`);
    process.exit(0);
  }
  const { remove, kept } = plan(here, { journalDays });
  let mb = 0;
  for (const r of remove) {
    const size = sizeMB(r.path); mb += size;
    console.log(`${args.includes('--yes') ? 'removed' : 'would remove'} ${relative(here, r.path)}  ${size.toFixed(1)} MB  (${r.why})`);
    if (args.includes('--yes')) rmSync(r.path, { recursive: true, force: true });
  }
  for (const k of kept) console.log(`kept ${relative(here, k.path)}  ${sizeMB(k.path).toFixed(1)} MB  (${k.why}; remove it by hand when no report cites it)`);
  console.log(remove.length ? `${args.includes('--yes') ? 'freed' : 'would free'} ${mb.toFixed(1)} MB${args.includes('--yes') ? '' : '. Run with --yes to remove.'}` : 'nothing to remove');
  if (existsSync(join(here, '.artifacts'))) console.log(`.artifacts is now ${sizeMB(join(here, '.artifacts')).toFixed(0)} MB${sizeMB(join(here, '.artifacts')) > 300 ? ', over the 300 MB the round allows' : ''}`);
}
