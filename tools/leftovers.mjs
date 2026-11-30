// The game's servers, play sessions and headless Chromes running on this machine, how long each has run, how
// much memory it holds and which checkout it belongs to. On 2026-11-29 two static servers had run for 17 days.
//   bun tools/leftovers.mjs            list them, this checkout's first
//   bun tools/leftovers.mjs --stop     stop this checkout's (play session first, then servers, then Chromes)
// It never stops another checkout's processes: it names them, so the coordinator can ask their owners.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

const KINDS = [
  ['play session', /tools\/play\.mjs --daemon/],
  ['static server', /tools\/serve\.mjs|\/serve\.mjs /],
  ['dev server', /vite( |$)(?!build)|tools\/dev\.mjs/],
  ['worker server', /wrangler dev/],
  ['headless Chrome', /(Google Chrome|Chromium|chrome-headless-shell)( |\.app\/Contents\/MacOS\/\S+ ).*--headless/],
];

/** Seconds from ps's elapsed time, [[dd-]hh:]mm:ss. */
export function seconds(etime) {
  const [days, rest] = etime.includes('-') ? etime.split('-') : ['0', etime];
  const parts = rest.split(':').map(Number);
  while (parts.length < 3) parts.unshift(0);
  return Number(days) * 86400 + parts[0] * 3600 + parts[1] * 60 + parts[2];
}
const age = (s) => (s >= 86400 ? `${Math.floor(s / 86400)} d ${Math.floor((s % 86400) / 3600)} h` : s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.floor(s / 60)} min`);

function cwdOf(pid) {
  const out = spawnSync('lsof', ['-a', '-d', 'cwd', '-p', String(pid), '-Fn'], { encoding: 'utf8' }).stdout ?? '';
  return out.split('\n').find((l) => l.startsWith('n'))?.slice(1) ?? '';
}

export function list() {
  const ps = spawnSync('ps', ['-Ao', 'pid=,ppid=,etime=,rss=,command='], { encoding: 'utf8', maxBuffer: 64 * 2 ** 20 }).stdout ?? '';
  const rows = ps.split('\n').map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(\d+)\s+(.*)$/)).filter(Boolean)
    .map((m) => ({ pid: +m[1], ppid: +m[2], seconds: seconds(m[3]), rss: +m[4] * 1024, cmd: m[5] }));
  const byPid = new Map(rows.map((r) => [r.pid, r]));
  const found = [];
  for (const r of rows) {
    const kind = KINDS.find(([, re]) => re.test(r.cmd))?.[0];
    if (!kind) continue;
    // A Chrome started by one of the listed tools is shown under it, not again on its own.
    if (kind === 'headless Chrome' && found.some((f) => f.pid === r.ppid)) continue;
    // Chrome's own helpers hold memory too: add the whole tree under each.
    let rss = r.rss;
    const tree = new Set([r.pid]);
    for (let grew = true; grew;) { grew = false; for (const c of rows) if (!tree.has(c.pid) && tree.has(c.ppid)) { tree.add(c.pid); rss += c.rss; grew = true; } }
    const path = r.cmd.match(/(\/\S+?)\/(tools|node_modules)\//)?.[1] ?? r.cmd.match(/(\/\S+)\/[\w.-]+\.m?js /)?.[1] ?? cwdOf(r.pid);
    const checkout = path.match(/^(.*?\/(worktrees\/game-base\/[^/]+|dev\/sandbox\/game-base))/)?.[1] ?? path;
    const mine = checkout === root || (!r.cmd.includes('/') ? false : r.cmd.includes(`${root}/`)) || cwdOf(r.pid) === root;
    found.push({ ...r, kind, rss, checkout: checkout || '?', mine, gone: checkout ? !existsSync(checkout) : false, parent: byPid.get(r.ppid)?.cmd.slice(0, 60) });
  }
  return found.sort((a, b) => Number(b.mine) - Number(a.mine) || b.seconds - a.seconds);
}

if (import.meta.main) {
  const found = list();
  const stop = process.argv.includes('--stop');
  if (found.length === 0) console.log('nothing of the game is running');
  for (const f of found) {
    const where = f.mine ? 'this checkout' : `${f.checkout.replace(process.env.HOME ?? '', '~')}${f.gone ? ' (checkout removed)' : ''}`;
    console.log(`${String(f.pid).padStart(6)}  ${f.kind.padEnd(15)} ${age(f.seconds).padStart(10)}  ${String(Math.round(f.rss / 2 ** 20)).padStart(5)} MiB  ${where}`);
  }
  const mine = found.filter((f) => f.mine);
  if (stop && mine.length) {
    if (mine.some((f) => f.kind === 'play session')) spawnSync('bun', ['tools/play.mjs', 'stop'], { cwd: root, stdio: 'ignore', timeout: 30000 });
    for (const f of mine) { try { process.kill(f.pid, 'SIGTERM'); console.log(`stopped ${f.pid} ${f.kind}`); } catch {} }
  } else if (mine.length) console.log(`\n${mine.length} of these are this checkout's: bun tools/leftovers.mjs --stop`);
}
