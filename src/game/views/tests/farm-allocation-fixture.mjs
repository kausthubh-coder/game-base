import assert from 'node:assert/strict';
import { mock } from 'bun:test';
import * as THREE from 'three';
import { measure } from './farm-allocation-probe.mjs';
import { createLab } from '../../farming-lab/lab.sim.ts';
import { MEADOWS } from '../../farming-lab/meadows.sim.ts';
import { WIDTH, DEPTH, blankTile } from '../../farming-lab/board.sim.ts';
import { createBoard } from '../../farms/land.sim.ts';
import { CELLS } from '../../../features/world/chunk.sim.ts';
import { World } from '../../../features/world/world.sim.ts';
import { blockId } from '../../../content/blocks.ts';
import { refresh } from '../../farming-lab/state.sim.ts';

// Pack the authored third builds into a single board. Make the reference builds once, then hold their rules.
const cols = 4 * WIDTH, rows = 3 * DEPTH;
const tiles = Array.from({ length: cols * rows }, () => blankTile());
const board = createBoard({ x0: 0, z0: 0, x1: cols - 1, z1: rows - 1 }, tiles, structuredClone(tiles), false);
const parts = [], found = [], cropList = [], actors = new Map();
const models = { chest: 'collector_chest', bigchest: 'big_chest', clock: 'water_clock', gate: 'floodgate', den: 'den', bridge: 'plank_bridge', jobpost: 'job_post', hatch: 'hatch', roof: 'roof_panel', chute: 'chute' };
for (const [n, id] of Object.keys(MEADOWS).entries()) {
  const lab = createLab(id, 'V3');
  const x0 = n % 4 * WIDTH, z0 = Math.floor(n / 4) * DEPTH;
  const remap = i => i < 0 ? -1 : (z0 + Math.floor(i / WIDTH)) * cols + x0 + i % WIDTH;
  for (const [i, t] of lab.s.tiles.entries()) {
    const j = remap(i), x = j % cols, z = Math.floor(j / cols);
    tiles[j] = t;
    for (const kind of [models[t.part], models[t.cover]]) if (kind)
      parts.push({ kind, id: 'part-' + parts.length, x, y: t.h + 1, z, quarterTurns: 0 });
    if (t.plant === 'wheat') cropList.push({ x, y: t.h, z, state: { crop: 'wheat', stage: t.stage } });
  }
  for (const a of lab.s.actors) {
    const actor = board.spawn(a.kind, remap(a.at), { ...a, id: actors.size + 1, x: x0 + a.x, z: z0 + a.z,
      target: remap(a.target), home: remap(a.home), marks: a.marks.map(remap) });
    const name = 'land:' + a.kind + ':' + actor.id;
    actors.set(name, { id: name, sprite: a.kind, anim: 'idle' });
  }
  const at = remap(6 * WIDTH + 8), good = MEADOWS[id].good;
  board.run.s.goods.push({ id: n, at, item: good, count: 2, held: 0 });
  found.push({ origin: { x: at % cols, z: Math.floor(at / cols) }, good, perMinute: 3, pips: 3, handsFree: true });
}
refresh(board.run);
assert.equal(found.length, 12);
assert.ok(parts.length && cropList.length && actors.size && board.run.s.goods.length);
const noop = () => {};
const empty = [];
const pen = new Proxy({ createRadialGradient: () => ({ addColorStop: noop }) }, { get: (o, k) => o[k] ?? noop });
class ElementStub {
  style = {}; dataset = {}; offsetWidth = 180; offsetHeight = 32; clientWidth = 1000; clientHeight = 620;
  children = [];
  get textContent() { return this.text ?? ''; }
  set textContent(value) {
    globalThis.__farmAlloc('rewrote text on the fixed board');
    this.text = value;
  }
  append(...nodes) { this.children.push(...nodes); }
  addEventListener() {}
  setAttribute() {}
  getContext() { return pen; }
  querySelector() { return null; }
  querySelectorAll() { return empty; }
  getElementsByClassName() { return empty; }
}
const root = new ElementStub(), canvas = new ElementStub(), win = new EventTarget();
Object.assign(globalThis, {
  document: { createElement: () => new ElementStub(), baseURI: 'http://farm.test/' }, window: win, HTMLElement: ElementStub,
  matchMedia: () => ({ matches: false }), MutationObserver: class { observe() {} disconnect() {} },
  ResizeObserver: class { observe() {} disconnect() {} },
});
const assets = { manifest: {}, imageNames: () => empty, iconNames: () => empty, sheetNames: () => ['crops'],
  sheet: () => ({ texture: new THREE.Texture(), tile: 16, pixels: { width: 16, height: 16 }, names: ['wheat'], cells: () => [{ uv: [0, 0] }] }),
  hasSprite: () => false };
const book = { ui: { promptTarget: '' }, art: { iconElement: () => null }, onPanel: noop };
mock.module('../../uiview/book.ts', () => ({ bookOf: () => book }));
mock.module('../../farms/index.sim.ts', () => ({ landOf: () => land }));
const land = { board: () => board };
globalThis.fetch = async () => Response.json({ painted: { textures: { mud: 'mud', rock: 'rock', moss: 'moss' } } });
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
const sim = new World(1), pos = { x: 8.5, y: 1, z: 6.5 };
const scene = new THREE.Scene(), frames = [], ticks = [];
const ctx = { scene, camera: new THREE.PerspectiveCamera(), ambient: { timeOfDay: .4, windDir: .3, wind: .1 }, time: 0, quality: 'low' };
const soil = [{ x: -1, y: 0, z: -1, wet: 1 }], loose = [{ x: 8, y: 1, z: 6, item: 'wheat', count: 3 }];
const stacks = [{ item: 'wheat', count: 10 }];
const machines = { parts: () => empty, holes: () => empty, loose: () => loose, store: {
  holds: () => 40, contents: () => stacks, lineOf: () => null } };
const farms = { found: () => found, water: () => false, inside: () => false };
const systems = { crops: { all: () => cropList, soil: () => soil }, farms, machines, placeables: { all: () => parts } };
const view = { game: { actors, systems, events: { on: noop }, player: { pos }, clock: { timeOfDay: .4, seconds: 0 } },
  scene, ctx, root, canvas, started: true, world: { sim }, assets, settings: { graphics: {} }, playerPosition: pos,
  sky: { look: { light: new THREE.Color() } }, keys: { pointer: { over: false }, touch: {} }, perf: { costs: { tag: noop } },
  groundAt: () => 1, liftOnLand: () => 0, lift: () => 0,
  project(x, y, z, out) { out.x = 200 + x * 5; out.y = 280 + z * 3 - y * 12; return out; },
  onFrame: f => frames.push(f), onSimStep: f => ticks.push(f) };
sim.getBlock = () => blockId('tilled_soil');
for (const name of ['world-farmland', 'world-crops', 'world-machines', 'ui-farms']) {
  const { install } = await import('../' + name + '.view.ts');
  install(view);
}
win.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyX' }));
const field = scene.getObjectByName('farmland-ground').children[0], crops = scene.getObjectByName('crops');
function frame() {
  ctx.time += .5; // Cross the periodic refresh threshold every frame.
  for (const fn of ticks) fn();
  for (const fn of frames) fn(1 / 60);
}
for (const farm of found) {
  pos.x = farm.origin.x + .5; pos.z = farm.origin.z + .5;
  for (let i = 0; i < 55; i++) frame();
  const columns = field.geometry.attributes.column.data, plants = crops.geometry.attributes.aPlace.data;
  const marks = scene.getObjectByName('farmland-marks').geometry;
  const markData = marks.attributes.centerCell.data;
  const version = columns.version;
  measure(() => { for (let i = 0; i < 90; i++) frame(); });
  assert.ok(field.visible && field.geometry.instanceCount > 0 && columns.version > version);
  assert.ok(crops.visible && crops.geometry.instanceCount > 0);
  assert.equal(field.geometry.attributes.column.data, columns);
  assert.equal(crops.geometry.attributes.aPlace.data, plants);
  assert.ok(marks.instanceCount > 0);
  assert.equal(marks.attributes.centerCell.data, markData);
}

// A stationary crop also receives light when its chunk loads, and when Continue replaces a chunk with the same revision.
const crop = cropList[0], cx = crop.x >> 4, cz = crop.z >> 4;
const plants = crops.geometry.attributes.aPlace.data.array;
function replaceChunk(sky, lamp) {
  sim.adopt(cx, cz, { blocks: new Uint8Array(CELLS), heights: new Uint8Array(256),
    light: new Uint8Array(CELLS).fill((sky << 4) | lamp) });
  for (let i = 0; i < 45; i++) frame();
  assert.equal(plants[0], crop.x + .5);
  assert.equal(plants[8], Math.fround(sky / 15));
  assert.equal(plants[9], Math.fround(lamp / 15));
}
replaceChunk(7, 3);
replaceChunk(5, 8);
