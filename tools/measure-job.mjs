// What one job costs this Mac: peak memory of everything it starts, the Chromes and servers it starts, the disk it
// leaves behind and how long it takes, and whatever it leaves running after it exits.
//   bun tools/measure-job.mjs <label> -- <command ...>
// It samples the process table every 250 ms and follows every process the job starts, including ones that detach
// (the play session) and so are re-parented away from it. Memory is resident size (RSS) summed over those
// processes: Chrome's processes share pages, so the sum is higher than what the machine really loses, but the same
// method before and after a change compares fairly. Disk is the bytes of files under .artifacts/, dist/ and dist-*/
// created or changed during the run. The result goes to .artifacts/measure/<label>.json.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const argv = process.argv.slice(2);
const label = argv[0];
const command = argv[1] === '--' ? argv.slice(2) : argv.slice(1);
if (!label || command.length === 0) {
  console.error('usage: bun tools/measure-job.mjs <label> -- <command ...>');
  process.exit(2);
}

const CHROME = /(Google Chrome|Chromium|chrome-headless-shell)(\.app\/Contents\/MacOS\/[^/]*)?( |$)/;
// Headless Chrome runs its helpers from the main binary with a --type flag; only the browser process has none.
// A process caught while it starts shows as "(Google Chrome He)": a helper, not a browser.
const isChromeMain = (cmd) => CHROME.test(cmd) && !cmd.startsWith('(') && !/Helper|crashpad|--type=/i.test(cmd);
const isServer = (cmd) => /tools\/serve\.mjs|vite( |$)(?!build)|wrangler dev|tools\/dev\.mjs/.test(cmd);

const table = () => {
  const rows = new Map();
  const out = spawnSync('ps', ['-Ao', 'pid=,ppid=,rss=,command='], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).stdout ?? '';
  for (const line of out.split('\n')) {
    const m = line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/);
    if (m) rows.set(Number(m[1]), { pid: Number(m[1]), ppid: Number(m[2]), rss: Number(m[3]) * 1024, cmd: m[4] });
  }
  return rows;
};

const outputs = () => [join(root, '.artifacts'), join(root, 'dist'), ...readdirSync(root).filter((n) => n.startsWith('dist-')).map((n) => join(root, n))].filter(existsSync);
const written = (since) => {
  let bytes = 0, files = 0;
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, e.name);
      if (e.isDirectory()) walk(path);
      else if (e.isFile()) {
        const s = statSync(path);
        if (s.mtimeMs >= since) { bytes += s.size; files++; }
      }
    }
  };
  for (const dir of outputs()) walk(dir);
  return { bytes, files };
};
const freePercent = () => Number(spawnSync('memory_pressure', [], { encoding: 'utf8' }).stdout.match(/free percentage: (\d+)%/)?.[1]);

const before = new Set(table().keys());
const started = Date.now();
const freeBefore = freePercent();
const child = spawn(command[0], command.slice(1), { cwd: root, stdio: 'inherit' });
const ours = new Map([[child.pid, { cmd: command.join(' '), first: 0 }]]);
let peak = 0, peakAt = 0, peakChromeRss = 0, samples = 0;
const chromes = new Set(), servers = new Set(), chromeRows = [];

const sampleOnce = () => {
  const rows = table();
  let grew = true;
  while (grew) {
    grew = false;
    for (const row of rows.values()) {
      if (!ours.has(row.pid) && ours.has(row.ppid) && !before.has(row.pid)) {
        ours.set(row.pid, { cmd: row.cmd, first: Date.now() - started });
        grew = true;
      }
    }
  }
  let rss = 0, chromeRss = 0;
  for (const pid of ours.keys()) {
    const row = rows.get(pid);
    if (!row) continue;
    ours.get(pid).cmd = row.cmd;
    rss += row.rss;
    if (CHROME.test(row.cmd)) chromeRss += row.rss;
    if (isChromeMain(row.cmd) && !chromes.has(pid)) { chromes.add(pid); chromeRows.push({ pid, ppid: row.ppid, cmd: row.cmd.slice(0, 300) }); }
    if (isServer(row.cmd)) servers.add(pid);
  }
  samples++;
  if (rss > peak) { peak = rss; peakAt = Date.now() - started; }
  peakChromeRss = Math.max(peakChromeRss, chromeRss);
  return rows;
};
const timer = setInterval(sampleOnce, 250);
const code = await new Promise((done) => child.on('exit', (c, s) => done(c ?? (s ? 1 : 0))));
clearInterval(timer);
const seconds = (Date.now() - started) / 1000;
// Give a job's own cleanup two seconds to finish before counting what it left behind.
await new Promise((r) => setTimeout(r, 2000));
const rows = sampleOnce();
const left = [...ours.keys()].filter((pid) => rows.has(pid)).map((pid) => ({ pid, cmd: rows.get(pid).cmd.slice(0, 160) }));
const disk = written(started);
const result = {
  label, command: command.join(' '), exit: code, seconds: Math.round(seconds * 10) / 10,
  peakMiB: Math.round(peak / 2 ** 20), peakAtSeconds: Math.round(peakAt / 100) / 10, peakChromeMiB: Math.round(peakChromeRss / 2 ** 20),
  processes: ours.size, chromes: chromes.size, servers: servers.size,
  diskWrittenMiB: Math.round((disk.bytes / 2 ** 20) * 10) / 10, filesWritten: disk.files,
  chromeProcesses: chromeRows, left, freePercentBefore: freeBefore, samples, at: new Date(started).toISOString(),
};
mkdirSync(join(root, '.artifacts/measure'), { recursive: true });
writeFileSync(join(root, '.artifacts/measure', `${label}.json`), JSON.stringify(result, null, 2));
console.log(`\nmeasure ${label}: exit ${code}, ${result.seconds} s, peak ${result.peakMiB} MiB (Chrome ${result.peakChromeMiB}), ${result.chromes} Chrome, ${result.servers} servers, ${result.processes} processes, ${result.diskWrittenMiB} MiB in ${result.filesWritten} files, ${left.length} left running`);
for (const p of left) console.log(`  left: ${p.pid} ${p.cmd}`);
process.exitCode = code;
