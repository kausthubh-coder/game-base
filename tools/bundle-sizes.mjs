// What the game's script is made of: builds the checkout with its own Vite config plus one report plugin (the
// same numbers a bundle visualiser shows: Rollup's rendered length of each module in each chunk), and writes
// what index.html loads before anything else runs (the entry and the chunks it imports statically) and every
// module's bytes in it.
//   bun tools/bundle-sizes.mjs [--out <dir>] [--json <file>] [--top 40]
// Run it in two checkouts and compare the JSON files with --diff:
//   bun tools/bundle-sizes.mjs --diff before.json after.json
import { gzipSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : d);
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

if (args[0] === '--diff') {
  const [a, b] = [JSON.parse(readFileSync(args[1], 'utf8')), JSON.parse(readFileSync(args[2], 'utf8'))];
  console.log(`first load: ${kb(a.first.bytes)} -> ${kb(b.first.bytes)} (gzip ${kb(a.first.gzip)} -> ${kb(b.first.gzip)})`);
  console.log(`all script: ${kb(a.all.bytes)} -> ${kb(b.all.bytes)}`);
  const group = (mods, depth) => {
    const out = new Map();
    for (const [id, n] of Object.entries(mods)) {
      const key = id.startsWith('node_modules/') ? id.split('/').slice(0, id.split('/')[1].startsWith('@') ? 3 : 2).join('/') : id.split('/').slice(0, depth).join('/');
      out.set(key, (out.get(key) ?? 0) + n);
    }
    return out;
  };
  for (const depth of [3, 9]) {
    const ga = group(a.first.modules, depth), gb = group(b.first.modules, depth);
    const keys = new Set([...ga.keys(), ...gb.keys()]);
    const rows = [...keys].map((k) => [k, (gb.get(k) ?? 0) - (ga.get(k) ?? 0), ga.get(k) ?? 0, gb.get(k) ?? 0]).sort((x, y) => y[1] - x[1]);
    console.log(`\nfirst load by ${depth === 3 ? 'folder' : 'file'}, what grew most:`);
    for (const [k, d, x, y] of rows.slice(0, Number(opt('top', 30)))) if (d) console.log(`${(d >= 0 ? '+' : '') + kb(d)}`.padStart(12), `${kb(x)} -> ${kb(y)}`.padEnd(24), k);
  }
  process.exit(0);
}

const root = process.cwd();
const outDir = resolve(opt('out', join(root, '.artifacts/perf-size/build')));
const { build, loadConfigFromFile, mergeConfig } = await import(join(root, 'node_modules/vite/dist/node/index.js'));
const loaded = await loadConfigFromFile({ command: 'build', mode: 'production' }, join(root, 'vite.config.ts'), root);
let chunks = null;
let importers = {};
const report = {
  name: 'bundle-sizes',
  generateBundle(_o, bundle) {
    try {
      collect(bundle);
      const short = (id) => id.replace(`${root}/`, '').replace(/^.*node_modules\//, 'node_modules/').replace(/\?.*$/, '');
      importers = {};
      for (const id of this.getModuleIds()) {
        const info = this.getModuleInfo(id);
        if (info) importers[short(id)] = { static: (info.importers ?? []).map(short), dynamic: (info.dynamicImporters ?? []).map(short) };
      }
    } catch (e) {
      console.error('bundle-sizes:', e);
      throw e;
    }
  },
};
function collect(bundle) {
    chunks = Object.values(bundle)
      .filter((c) => c.type === 'chunk')
      .map((c) => ({
        file: c.fileName,
        entry: c.isEntry,
        imports: c.imports,
        dynamic: c.dynamicImports,
        bytes: Buffer.byteLength(c.code),
        gzip: gzipSync(c.code).length,
        modules: Object.fromEntries(
          Object.entries(c.modules)
            .filter(([, m]) => m.renderedLength > 0)
            .map(([id, m]) => [id.replace(`${root}/`, '').replace(/^.*node_modules\//, 'node_modules/').replace(/\?.*$/, ''), m.renderedLength]),
        ),
      }));
}
await build(mergeConfig(loaded.config, { root, configFile: false, logLevel: 'error', plugins: [report], build: { outDir, emptyOutDir: true } }));

const byFile = new Map(chunks.map((c) => [c.file, c]));
const html = readFileSync(join(outDir, 'index.html'), 'utf8');
const entries = [...html.matchAll(/<script[^>]+src="\.?\/?([^"]+\.js)"/g)].map((m) => m[1]).filter((f) => byFile.has(f));
// What runs before anything else: the entry and everything it imports statically, transitively.
const first = new Set();
const walk = (f) => {
  if (first.has(f) || !byFile.has(f)) return;
  first.add(f);
  for (const i of byFile.get(f).imports) walk(i);
};
for (const e of entries) walk(e);
const sum = (list, k) => list.reduce((n, c) => n + c[k], 0);
const firstChunks = [...first].map((f) => byFile.get(f));
const modules = {};
for (const c of firstChunks) for (const [id, n] of Object.entries(c.modules)) modules[id] = (modules[id] ?? 0) + n;
const out = {
  first: { chunks: [...first], bytes: sum(firstChunks, 'bytes'), gzip: sum(firstChunks, 'gzip'), modules },
  all: { bytes: sum(chunks, 'bytes'), gzip: sum(chunks, 'gzip') },
  chunks: chunks.map(({ modules: _m, ...c }) => c),
  importers,
};
const json = opt('json', join(root, '.artifacts/perf-size/sizes.json'));
mkdirSync(resolve(json, '..'), { recursive: true });
writeFileSync(json, JSON.stringify(out, null, 1));
console.log(`first load: ${firstChunks.length} chunks, ${kb(out.first.bytes)} (gzip ${kb(out.first.gzip)}); all script ${kb(out.all.bytes)} in ${chunks.length} chunks`);
for (const c of firstChunks) console.log(`  ${c.file} ${kb(c.bytes)}`);
const top = Object.entries(modules).sort((a, b) => b[1] - a[1]).slice(0, Number(opt('top', 25)));
for (const [id, n] of top) console.log(kb(n).padStart(10), id);
console.log(`json: ${json}`);
