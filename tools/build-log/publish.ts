// Sends the "how it was built" data to the R2 bucket the live Worker reads (server/index.ts, /built/data/).
//
//   bun tools/build-log/export.ts && bun tools/build-log/publish.ts [--dry-run]
//
// Run on the Mac mini, where the T3 threads are. Sends only files whose contents changed since the last send
// (hashes in .artifacts/build-log/sent.json), threads first and the index last, so the page never lists a
// thread whose file is not there yet. Needs CLOUDFLARE_API_TOKEN (Bun loads it from .env.local).
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const DATA = join(ROOT, '.artifacts/build-log/data');
const SENT = join(ROOT, '.artifacts/build-log/sent.json');
const BUCKET = 'game-base-build-log';
const dryRun = process.argv.includes('--dry-run');

if (!existsSync(join(DATA, 'index.json'))) throw new Error('No data. Run bun tools/build-log/export.ts first.');
const sent: Record<string, string> = existsSync(SENT) ? JSON.parse(readFileSync(SENT, 'utf8')) : {};
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

const keys = [...readdirSync(join(DATA, 'threads')).filter((f) => f.endsWith('.json')).map((f) => `threads/${f}`), 'index.json'];
const due = keys.filter((key) => sent[key] !== hash(join(DATA, key)));
console.log(`${keys.length} files, ${due.length} changed since the last send`);
if (dryRun || due.length === 0) process.exit(0);

const buckets = spawnSync('bunx', ['wrangler', 'r2', 'bucket', 'list'], { cwd: ROOT, encoding: 'utf8' });
if (buckets.status !== 0) throw new Error(`wrangler r2 bucket list failed:\n${buckets.stderr}`);
if (!buckets.stdout.includes(`name:           ${BUCKET}`) && !new RegExp(`\\b${BUCKET}\\b`).test(buckets.stdout)) {
  console.log(`creating bucket ${BUCKET}`);
  const made = spawnSync('bunx', ['wrangler', 'r2', 'bucket', 'create', BUCKET], { cwd: ROOT, stdio: 'inherit' });
  if (made.status !== 0) process.exit(1);
}

function put(key: string): Promise<void> {
  return new Promise((done, fail) => {
    const child = spawn('bunx', ['wrangler', 'r2', 'object', 'put', `${BUCKET}/${key}`, '--remote',
      '--file', join(DATA, key), '--content-type', 'application/json; charset=utf-8'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', (code) => (code === 0 ? done() : fail(new Error(`${key}: ${err.trim().split('\n').slice(-3).join(' ')}`))));
  });
}

const threads = due.filter((k) => k !== 'index.json');
let next = 0, done = 0;
const failures: string[] = [];
async function lane(): Promise<void> {
  while (next < threads.length) {
    const key = threads[next++];
    try { await put(key); sent[key] = hash(join(DATA, key)); } catch (e) { failures.push(String(e)); }
    if (++done % 50 === 0) { console.log(`  ${done}/${threads.length}`); writeFileSync(SENT, JSON.stringify(sent)); }
  }
}
await Promise.all(Array.from({ length: 8 }, lane));
writeFileSync(SENT, JSON.stringify(sent));
if (failures.length) {
  console.error(`${failures.length} failed, the index was not sent:\n${failures.slice(0, 10).join('\n')}`);
  process.exit(1);
}
if (due.includes('index.json')) { await put('index.json'); sent['index.json'] = hash(join(DATA, 'index.json')); }
writeFileSync(SENT, JSON.stringify(sent));
console.log(`sent ${due.length} files to ${BUCKET}`);
