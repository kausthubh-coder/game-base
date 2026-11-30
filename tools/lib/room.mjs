// The Mac mini's rule as code: before a Chrome or a heavy check starts, there must be room for it. Below 35% free
// memory (what `memory_pressure` prints) or 3 GB of free disk, it waits and says why, and looks again every 30 s.
//   await waitForRoom('Chrome for shots')
// ROOM_MIN_FREE (percent, default 35), ROOM_MIN_DISK_GB (default 3) and ROOM_MAX_WAIT (seconds, default 600) tune it.
// ROOM_SKIP=1 skips it. After ROOM_MAX_WAIT it goes ahead with a warning rather than hang a job forever.
// Inside a held slot (SLOT_HELD, set by tools/slot.mjs) the wait is the slot's: it checks once and warns, no wait.
import { spawnSync } from 'node:child_process';
import { statfsSync } from 'node:fs';
import { freemem, totalmem } from 'node:os';

/** Free memory in percent: macOS's own figure where it has one, else free over total. */
export function freePercent() {
  if (process.platform === 'darwin') {
    const out = spawnSync('memory_pressure', [], { encoding: 'utf8', timeout: 10000 }).stdout ?? '';
    const n = Number(out.match(/free percentage: (\d+)%/)?.[1]);
    if (Number.isFinite(n)) return n;
  }
  return Math.round((freemem() / totalmem()) * 100);
}

export function freeDiskGB(path = process.cwd()) {
  const fs = statfsSync(path);
  return (fs.bavail * fs.bsize) / 1e9;
}

/** Whether there is room now, and if not, why, in words. Pure, so it can be tested. */
export function judge({ free, disk }, { minFree = 35, minDisk = 3 } = {}) {
  const short = [];
  if (free < minFree) short.push(`${free}% memory free, under ${minFree}%`);
  if (disk < minDisk) short.push(`${disk.toFixed(1)} GB disk free, under ${minDisk} GB`);
  return { ok: short.length === 0, why: short.join(' and ') };
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitForRoom(what, { log = (s) => console.error(s), sample = () => ({ free: freePercent(), disk: freeDiskGB() }), every = 30000 } = {}) {
  if (process.env.ROOM_SKIP === '1') return { waited: 0 };
  const limits = { minFree: Number(process.env.ROOM_MIN_FREE ?? 35), minDisk: Number(process.env.ROOM_MIN_DISK_GB ?? 3) };
  const maxWait = Number(process.env.ROOM_MAX_WAIT ?? 600) * 1000;
  const started = Date.now();
  for (let first = true; ; first = false) {
    const verdict = judge(sample(), limits);
    if (verdict.ok) {
      if (!first) log(`room: room now, starting ${what} after ${Math.round((Date.now() - started) / 1000)} s`);
      return { waited: Date.now() - started };
    }
    if (process.env.SLOT_HELD || Date.now() - started >= maxWait) {
      log(`room: starting ${what} anyway with ${verdict.why}${process.env.SLOT_HELD ? ' (inside a slot that already waited)' : ` after waiting ${Math.round(maxWait / 1000)} s`}. Stop a Chrome or server you left running.`);
      return { waited: Date.now() - started, forced: true };
    }
    log(`room: ${verdict.why}; waiting before starting ${what}. Looking again in ${every / 1000} s. Your own leftovers: bun tools/play.mjs stop, and the pids your servers printed.`);
    await delay(every);
  }
}
