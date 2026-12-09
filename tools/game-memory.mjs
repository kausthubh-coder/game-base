// What the game holds in memory in Chrome: the JS heap, the graphics memory it has asked for, and Chrome's own
// processes, at the title, in the town, and in the town again after a stretch of play, at each level asked for.
//   bun tools/game-memory.mjs [--quality low,high] [--minutes 10] [--dist <built folder>] [--port n] [--label name]
// Graphics memory is counted by wrapping WebGL: every texture, buffer and renderbuffer the page creates is added up
// from the sizes it was given, and taken off when it is deleted, so the total is what the game asked the graphics
// chip to hold (mipmaps included, the canvas's own drawing buffer not). The scene is also walked and its geometry
// and textures summed by top-level object, to name who holds what. The JS heap is read through CDP after a forced
// garbage collection: `used` is the heap, `arrays` the ArrayBuffers outside it (geometry and pixels).
// It never measures frame rate: this Mac's numbers say nothing about a Chromebook.
// Without --dist it uses the shared build (tools/lib/build.mjs). The report goes to .artifacts/game-memory/<label>.json.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchChrome } from './lib/chrome.mjs';
import { sharedBuild } from './lib/build.mjs';
import { waitForRoom } from './lib/room.mjs';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1]; };
const levels = String(opt('quality', 'low,high')).split(',');
const minutes = Number(opt('minutes', 10));
const label = opt('label', 'game-memory');
const port = Number(opt('port', process.env.PLAY_PORT || 5525));
const out = resolve(root, '.artifacts/game-memory');
mkdirSync(out, { recursive: true });

await waitForRoom('game-memory');
const site = opt('dist') ? resolve(opt('dist')) : await sharedBuild();
const MiB = (n) => Math.round((n / 2 ** 20) * 10) / 10;

/** Runs in the page before anything else: wraps WebGL so every allocation is counted. */
function hookWebGL() {
  const sizes = { textures: new Map(), buffers: new Map(), renderbuffers: new Map() };
  const state = new WeakMap();
  const of = (gl) => {
    let s = state.get(gl);
    if (!s) state.set(gl, (s = { unit: 0, textures: new Map(), buffers: new Map(), renderbuffer: null }));
    return s;
  };
  const bytesPer = (gl, format, type) => {
    const f = format;
    const table = {
      [gl.R8]: 1, [gl.RG8]: 2, [gl.RGB8]: 4, [gl.RGBA8]: 4, [gl.SRGB8_ALPHA8]: 4, [gl.SRGB8]: 4,
      [gl.R16F]: 2, [gl.RG16F]: 4, [gl.RGBA16F]: 8, [gl.RGB16F]: 8, [gl.R32F]: 4, [gl.RG32F]: 8, [gl.RGBA32F]: 16, [gl.RGB32F]: 16,
      [gl.R11F_G11F_B10F]: 4, [gl.RGB10_A2]: 4, [gl.DEPTH_COMPONENT16]: 2, [gl.DEPTH_COMPONENT24]: 4, [gl.DEPTH_COMPONENT32F]: 4,
      [gl.DEPTH24_STENCIL8]: 4, [gl.DEPTH32F_STENCIL8]: 8, [gl.R8UI]: 1, [gl.RGBA8UI]: 4, [gl.R32UI]: 4, [gl.RGBA32UI]: 16,
    };
    if (table[f]) return table[f];
    const channels = { [gl.RGBA]: 4, [gl.RGB]: 4, [gl.LUMINANCE_ALPHA]: 2, [gl.LUMINANCE]: 1, [gl.ALPHA]: 1, [gl.DEPTH_COMPONENT]: 4, [gl.DEPTH_STENCIL]: 4, [gl.RED]: 1, [gl.RG]: 2 }[f] ?? 4;
    const size = type === gl.FLOAT ? 4 : type === gl.HALF_FLOAT ? 2 : 1;
    return channels * size;
  };
  const faceKey = (gl, target) => (target >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && target <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z ? target : 0);
  const boundTexture = (gl, target) => {
    const t = target >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && target <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z ? gl.TEXTURE_CUBE_MAP : target;
    return of(gl).textures.get(`${of(gl).unit}:${t}`);
  };
  const setLevel = (gl, target, level, bytes) => {
    const texture = boundTexture(gl, target);
    if (!texture) return;
    let entry = sizes.textures.get(texture);
    if (!entry) sizes.textures.set(texture, (entry = { levels: new Map(), base: null }));
    entry.levels.set(`${faceKey(gl, target)}:${level}`, bytes);
    if (level === 0) entry.base = { target, bytes };
  };
  const wrap = (proto, name, after) => {
    const original = proto[name];
    if (!original) return;
    proto[name] = function (...a) {
      const result = original.apply(this, a);
      try { after(this, a, result); } catch {}
      return result;
    };
  };
  for (const proto of [globalThis.WebGL2RenderingContext?.prototype, globalThis.WebGLRenderingContext?.prototype].filter(Boolean)) {
    wrap(proto, 'activeTexture', (gl, [unit]) => { of(gl).unit = unit; });
    wrap(proto, 'bindTexture', (gl, [target, texture]) => { of(gl).textures.set(`${of(gl).unit}:${target}`, texture); });
    wrap(proto, 'texImage2D', (gl, a) => {
      const [target, level, internal] = a;
      let width, height, format, type;
      if (a.length >= 8 && typeof a[3] === 'number' && typeof a[4] === 'number') [width, height, , format, type] = [a[3], a[4], a[5], a[6], a[7]];
      else { const src = a[5]; width = src?.width ?? src?.videoWidth ?? 0; height = src?.height ?? src?.videoHeight ?? 0; format = a[3]; type = a[4]; }
      setLevel(gl, target, level, width * height * bytesPer(gl, internal === format ? internal : internal, type));
    });
    wrap(proto, 'texImage3D', (gl, [target, level, internal, width, height, depth, , , type]) => setLevel(gl, target, level, width * height * depth * bytesPer(gl, internal, type)));
    wrap(proto, 'compressedTexImage2D', (gl, a) => setLevel(gl, a[0], a[1], a[6]?.byteLength ?? a[6] ?? 0));
    wrap(proto, 'texStorage2D', (gl, [target, levels, internal, width, height]) => {
      const faces = target === gl.TEXTURE_CUBE_MAP ? 6 : 1;
      let bytes = 0;
      for (let l = 0; l < levels; l++) bytes += Math.max(1, width >> l) * Math.max(1, height >> l) * bytesPer(gl, internal);
      setLevel(gl, target, 0, bytes * faces);
      const entry = sizes.textures.get(boundTexture(gl, target));
      if (entry) entry.immutable = true;
    });
    wrap(proto, 'texStorage3D', (gl, [target, levels, internal, width, height, depth]) => {
      let bytes = 0;
      for (let l = 0; l < levels; l++) bytes += Math.max(1, width >> l) * Math.max(1, height >> l) * (target === gl.TEXTURE_3D ? Math.max(1, depth >> l) : depth) * bytesPer(gl, internal);
      setLevel(gl, target, 0, bytes);
      const entry = sizes.textures.get(boundTexture(gl, target));
      if (entry) entry.immutable = true;
    });
    wrap(proto, 'generateMipmap', (gl, [target]) => {
      const entry = sizes.textures.get(boundTexture(gl, target));
      if (entry && !entry.immutable && entry.base) entry.mips = Math.round(entry.base.bytes / 3);
    });
    wrap(proto, 'deleteTexture', (gl, [texture]) => sizes.textures.delete(texture));
    wrap(proto, 'bindBuffer', (gl, [target, buffer]) => { of(gl).buffers.set(target, buffer); });
    wrap(proto, 'bufferData', (gl, [target, data]) => {
      const buffer = of(gl).buffers.get(target);
      if (buffer) sizes.buffers.set(buffer, typeof data === 'number' ? data : data?.byteLength ?? 0);
    });
    wrap(proto, 'deleteBuffer', (gl, [buffer]) => sizes.buffers.delete(buffer));
    wrap(proto, 'bindRenderbuffer', (gl, [, rb]) => { of(gl).renderbuffer = rb; });
    wrap(proto, 'renderbufferStorage', (gl, [, internal, width, height]) => { if (of(gl).renderbuffer) sizes.renderbuffers.set(of(gl).renderbuffer, width * height * bytesPer(gl, internal)); });
    wrap(proto, 'renderbufferStorageMultisample', (gl, [, samples, internal, width, height]) => { if (of(gl).renderbuffer) sizes.renderbuffers.set(of(gl).renderbuffer, width * height * bytesPer(gl, internal) * Math.max(1, samples)); });
    wrap(proto, 'deleteRenderbuffer', (gl, [rb]) => sizes.renderbuffers.delete(rb));
  }
  window.__glMemory = () => {
    let textures = 0;
    for (const entry of sizes.textures.values()) { for (const b of entry.levels.values()) textures += b; textures += entry.mips ?? 0; }
    let buffers = 0;
    for (const b of sizes.buffers.values()) buffers += b;
    let renderbuffers = 0;
    for (const b of sizes.renderbuffers.values()) renderbuffers += b;
    return { textures, textureCount: sizes.textures.size, buffers, bufferCount: sizes.buffers.size, renderbuffers, renderbufferCount: sizes.renderbuffers.size };
  };
}

/** Runs in the page: the scene's geometry and textures, summed by top-level object. Each is counted once, by its first holder. */
function walkScene() {
  const g = window.__game;
  const { scene, renderer } = g.view;
  const seenGeometry = new Set(), seenTexture = new Set();
  const groups = {};
  const textureBytes = (t) => {
    const img = t.image ?? t.source?.data;
    const w = img?.width ?? 0, h = img?.height ?? 0, d = img?.depth ?? 1;
    const gpu = w * h * d * 4 * (t.generateMipmaps || t.mipmaps?.length ? 4 / 3 : 1);
    // Read the field, not a getter: the sprite atlas packs its pages again when its data is asked for.
    const cpu = img ? (Object.getOwnPropertyDescriptor(img, 'data')?.value?.byteLength ?? 0) : 0;
    return { gpu, cpu, size: `${w}x${h}${d > 1 ? `x${d}` : ''}` };
  };
  const visit = (obj, group) => {
    const row = (groups[group] ??= { objects: 0, geometryCpu: 0, geometryGpu: 0, textureCpu: 0, textureGpu: 0, textures: [] });
    row.objects++;
    const geometry = obj.geometry;
    if (geometry && !seenGeometry.has(geometry.uuid)) {
      seenGeometry.add(geometry.uuid);
      const attrs = [...Object.values(geometry.attributes ?? {}), geometry.index].filter(Boolean);
      for (const a of attrs) {
        const bytes = a.array?.byteLength ?? a.data?.array?.byteLength ?? 0;
        row.geometryCpu += bytes; row.geometryGpu += bytes;
      }
    }
    const materials = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of materials) {
      const values = [...Object.values(m), ...Object.values(m.uniforms ?? {}).map((u) => u?.value)];
      for (const v of values) {
        if (!v?.isTexture || seenTexture.has(v.uuid)) continue;
        seenTexture.add(v.uuid);
        const b = textureBytes(v);
        row.textureCpu += b.cpu; row.textureGpu += b.gpu;
        row.textures.push({ name: v.name || m.name || obj.name || obj.type, size: b.size, gpu: b.gpu });
      }
    }
    for (const child of obj.children) visit(child, group);
  };
  for (const child of scene.children) visit(child, child.name || child.type);
  for (const row of Object.values(groups)) row.textures = row.textures.sort((a, b) => b.gpu - a.gpu).slice(0, 4);
  const canvas = renderer.domElement;
  return { groups, info: { ...renderer.info.memory, programs: renderer.info.programs?.length ?? 0 }, canvas: `${canvas.width}x${canvas.height}` };
}

const server = spawn('bun', ['tools/serve.mjs', site, String(port)], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
const report = { label, site, minutes, at: new Date().toISOString(), levels: {} };
const chromeProcesses = () => {
  const ps = spawnSync('ps', ['-Ao', 'pid=,ppid=,rss=,command='], { encoding: 'utf8', maxBuffer: 64 * 2 ** 20 }).stdout;
  const rows = ps.split('\n').map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean).map((m) => ({ pid: +m[1], ppid: +m[2], rss: +m[3] * 1024, cmd: m[4] }));
  const mine = new Set([process.pid]);
  let grew = true;
  while (grew) { grew = false; for (const r of rows) if (!mine.has(r.pid) && mine.has(r.ppid)) { mine.add(r.pid); grew = true; } }
  const by = {};
  for (const r of rows) {
    if (!mine.has(r.pid) || !/Chrom/.test(r.cmd)) continue;
    const type = r.cmd.match(/--type=([\w-]+)/)?.[1] ?? 'browser';
    by[type] = MiB((by[type] ?? 0) * 2 ** 20 + r.rss);
  }
  return by;
};
try {
  await new Promise((yes, no) => { server.stdout.on('data', (c) => { if (/pid \d+/.test(String(c))) yes(); }); server.on('exit', (code) => no(new Error(`server exited ${code}`))); });
  browser = await launchChrome({ args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
  report.renderer = browser.gameRenderer;
  for (const level of levels) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await context.newPage();
    page.setDefaultTimeout(180000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(hookWebGL);
    const cdp = await context.newCDPSession(page);
    await cdp.send('HeapProfiler.enable');
    const measure = async (scene) => {
      await cdp.send('HeapProfiler.collectGarbage');
      await page.waitForTimeout(500);
      const heap = await cdp.send('Runtime.getHeapUsage');
      const gl = await page.evaluate(() => window.__glMemory());
      const walk = await page.evaluate(walkScene).catch((e) => ({ error: String(e) }));
      const groups = Object.entries(walk.groups ?? {})
        .map(([name, r]) => ({ name, objects: r.objects, cpuMiB: MiB(r.geometryCpu + r.textureCpu), gpuMiB: MiB(r.geometryGpu + r.textureGpu), geometryMiB: MiB(r.geometryGpu), textureMiB: MiB(r.textureGpu), textures: r.textures.map((t) => `${t.name} ${t.size} ${MiB(t.gpu)} MiB`) }))
        .sort((a, b) => b.gpuMiB + b.cpuMiB - (a.gpuMiB + a.cpuMiB));
      const row = {
        heapUsedMiB: MiB(heap.usedSize), heapTotalMiB: MiB(heap.totalSize), arraysMiB: MiB(heap.backingStorageSize ?? 0),
        gpuMiB: MiB(gl.textures + gl.buffers + gl.renderbuffers), gpuTexturesMiB: MiB(gl.textures), gpuBuffersMiB: MiB(gl.buffers), gpuRenderbuffersMiB: MiB(gl.renderbuffers),
        textures: gl.textureCount, buffers: gl.bufferCount, renderbuffers: gl.renderbufferCount,
        three: walk.info, canvas: walk.canvas, chrome: chromeProcesses(), groups: groups.slice(0, 15),
      };
      console.log(`${level} ${scene}: heap ${row.heapUsedMiB} MiB + arrays ${row.arraysMiB} MiB, graphics ${row.gpuMiB} MiB (textures ${row.gpuTexturesMiB}, buffers ${row.gpuBuffersMiB}, renderbuffers ${row.gpuRenderbuffersMiB}), Chrome ${JSON.stringify(row.chrome)}`);
      return row;
    };
    const result = {};
    await page.goto(`http://127.0.0.1:${port}/?quality=${level}&seed=7`);
    await page.waitForFunction(() => window.__game !== undefined);
    await page.waitForTimeout(8000);
    result.title = await measure('title');
    await page.evaluate(async () => { const g = window.__game; g.newGame(); g.teleport('town.square'); await g.settle(); await g.frames(120); });
    result.town = await measure('town');
    // Play: walk from place to place with the clock running, holding forward and turning now and then.
    const stops = ['spawn', 'gus.field', 'river.bank', 'town.square'];
    const until = Date.now() + minutes * 60000;
    for (let i = 0; Date.now() < until; i++) {
      await page.evaluate(async (place) => { const g = window.__game; g.teleport(place); await g.settle(); g.key('w', true); }, stops[i % stops.length]);
      const leg = Math.min(30000, until - Date.now());
      for (let t = 0; t < leg; t += 5000) {
        await page.waitForTimeout(Math.min(5000, leg - t));
        await page.evaluate((n) => { const g = window.__game; g.key('w', false); g.turn(n % 2 ? 1 : -1); g.key('w', true); }, t / 5000 + i).catch(() => {});
      }
      await page.evaluate(() => window.__game.key('w', false));
    }
    await page.evaluate(async () => { const g = window.__game; g.teleport('town.square'); await g.settle(); await g.frames(120); });
    result.townAfterPlay = await measure(`town after ${minutes} min`);
    result.errors = errors;
    report.levels[level] = result;
    await context.close();
  }
} finally {
  await browser?.close();
  server.kill();
}
writeFileSync(join(out, `${label}.json`), JSON.stringify(report, null, 2));
console.log(`report: ${join(out, `${label}.json`)}`);
