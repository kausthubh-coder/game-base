// A tiny static server for built pages: `bun tools/serve.mjs <folder> <port>`. It prints its pid. Stop it by that pid.
// It stops by itself after 12 hours with no request (SERVE_IDLE_HOURS).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const [folder, port] = process.argv.slice(2);
if (!folder || !port) { console.error('usage: bun tools/serve.mjs <folder> <port>'); process.exit(2); }
const base = resolve(folder);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.md': 'text/markdown; charset=utf-8', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.wav': 'audio/wav', '.ico': 'image/x-icon' };

// A server nobody has asked anything of for SERVE_IDLE_HOURS (default 12, 0 never) stops by itself: on 2026-11-29
// two had run for 17 days, serving checkouts that no longer existed.
const idleHours = Number(process.env.SERVE_IDLE_HOURS ?? 12);
let lastRequest = Date.now();
if (idleHours > 0) {
  setInterval(() => {
    if (Date.now() - lastRequest < idleHours * 3600000) return;
    console.log(`serve: no request for ${idleHours} hours; stopping (pid ${process.pid})`);
    process.exit(0);
  }, 60000).unref();
}

createServer(async (req, res) => {
  lastRequest = Date.now();
  try {
    let path = join(base, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!path.startsWith(base)) throw new Error('outside');
    if ((await stat(path)).isDirectory()) path = join(path, 'index.html');
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(await readFile(path));
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(Number(port), '127.0.0.1', () => console.log(`serving ${base} on http://127.0.0.1:${port}/  pid ${process.pid}`));
