// The farm board in the world (farming-design.md section 6). The field paints the ground, water and falls.
// Wild plant cards and night-time lamp pools share a second mesh.
// - Marks on the land: loose goods as their icons on a blob shadow, tumbling while they roll and bobbing while they
//   float; one ring for each sound, grown to its true radius in 0.4 s; the body meters (the Gearling's key, the
//   Thistlehog's quills, the Rootsnare's vines); the gold outline of the Mossling lesson's two digs; the lens's tile.
// - Cues over everything: the one need a creature lacks in a bubble while it seeks, its own good with a hand while it
//   is blocked, the startle and the give puff.
// - Creatures stand in their state's pose: on each sim step the board's game actors are switched to the farm pose
//   sheet for every state but Go, which walks on the base sheet.
// - The lens: hold X over a tile to read its water, light, surface and flow, and what a creature on it lacks.
//
// Field refreshes share the drawn ground cache. Marks write into the same instance buffer each frame.
// The lens keeps its nodes and updates their text when the selected tile or its contents change.
import * as THREE from 'three';
import { createFarmland } from '../../features/farmland/index.ts';
import { emptyHit } from '../../features/world/index.ts';
import { watchChunks } from '../../features/farmland/chunk-window.ts';
import { QUALITY } from '../../content/quality.ts';
import { darkness } from '../../features/props/light.sim.ts';
import type { Actor as GameActor, Systems } from '../api.sim.ts';
import { FARM_PLAN } from '../content/region.ts';
import type { Board } from '../farms/land.sim.ts';
import { landOf } from '../farms/index.sim.ts';
import { LIGHT_LAMP, LIGHT_NONE, LIGHT_SUN, hasMoss, stillEnd } from '../farming-lab/board.sim.ts';
import { spotFree } from '../farming-lab/goods.sim.ts';
import { boxKept } from '../farming-lab/bees.sim.ts';
import { comeUpOn } from '../farming-lab/burrower.sim.ts';
import { BEE, BURROWER, FOX, FROG, GEARLING, LANTERNFLY, LIGHT, MOSS, ROOTSNARE, THISTLEHOG, WATER, steps } from '../farming-lab/numbers.sim.ts';
import { ITEMS, type Actor, type Item, type Species } from '../farming-lab/state.sim.ts';
import { touchDevice } from '../shell/keys.ts';
import { spriteHeight } from '../shell/art.ts';
import { readActorFeet } from './core-actors.view.ts';
import type { GameView, ScreenPoint } from '../shell/view.ts';
import { bookOf } from '../uiview/book.ts';
import { addStyle } from '../uiview/theme.ts';

// ------------------------------------------------------------------------------------------------- the atlas
// One canvas of 16 by 16 cells of 32 pixels: painted cues and decals first, goods icons from GOODS on.
const CELLS = 16, SIDE = 32;
const BLOB = 0, RING = 1, OUTLINE = 2, BUBBLE = 3, NEED0 = 4, HAND = 11, STARTLE = 12, PUFF = 13, KEY0 = 14, QUILL0 = 17, VINE0 = 20;
const POND_FLY = 23, SPRING = 24, BLOCKED_TUFT = 25, POOL = 29;
const THISTLE_PIC = 30, FLOWER_PIC = 31, WHEEL_PIC = 32, REEDS = 33, LEAVES = 34, HEDGE = 35, BERRIES = 36, GOODS = 37;
/** The vertex shader draws a negative cell as an overhead cue. */
const overhead = (cell: number) => -cell - 1;
/** The need pictures of the `farm-cues` sheet, in the order of the bubble cells. */
const NEEDS = ['water', 'shade', 'sun', 'light', 'quiet', 'food', 'room'] as const;
const TAKE = NEEDS.length;
/** The good each creature makes, shown with a hand while it cannot drop it. */
const OWN_GOOD: Partial<Record<Species, Item>> = {
  mossling: 'moss_fiber', thistlehog: 'quill', burrower: 'copper', fox: 'carrot_seeds', bee: 'honey', lanternfly: 'glow_dust',
  frog: 'frog_slick', rootsnare: 'vine_rope', bramble: 'tusk_tip', gearling: 'gear_spring',
};
/** The farm pose sheets (assets-src/fc-sprites): every state but Go. Bramble walks in Wren's steps and keeps its own. */
const FARM_SHEET: Partial<Record<Species, string>> = {
  mossling: 'mossling-farm', thistlehog: 'thistlehog-farm', gearling: 'gearling-farm', burrower: 'burrower-farm', fox: 'fox-farm',
  bee: 'bee-farm', lanternfly: 'lanternfly-farm', frog: 'frog-farm', rootsnare: 'rootsnare-farm',
};
/** The base sheet to walk on when the actor's own name is not a sprite. */
const BASE_SHEET: Partial<Record<Species, string>> = {
  thistlehog: 'thistlehog-calmed', rootsnare: 'rootsnare-calmed', lanternfly: 'lanternfly-world', bramble: 'boar-calmed',
};
/** Attraction distances used by the creature rules. Mosslings search all reachable stones. */
const pullRadius: Partial<Record<Species, number>> = {
  thistlehog: THISTLEHOG.grazeRange, fox: FOX.range, gearling: GEARLING.hearWheel, burrower: BURROWER.smell,
  bee: BEE.flowerRange, frog: FROG.snap, lanternfly: LANTERNFLY.lampRange, rootsnare: ROOTSNARE.grabReach,
};

/** Seconds a sound's ring grows, and then fades. */
const RING_GROW = 0.4, RING_FADE = 0.35;
/** A need bubble's size in meters: about a Mossling's height, so it reads at the 2.5D camera's middle zoom. */
const BUBBLE_SIZE = 0.85;
/** Seconds a new good bounces with a puff beside it. */
const POP = 0.6;
/** Above the drawn ground, so the decals never fight with it. */
const LIFT = 0.03;
/** Sim steps between two readings of what each creature lacks. */
const BUBBLE_EVERY = 10;
/** How far round a creature its need is looked for, in tiles. */
const NEED_REACH = 14;
const SLOTS = 4096, GOOD_SLOTS = 1024, SOUNDS = 32;
/** `wheelTurns` of parts.sim.ts written as a loop: its `some` makes a closure each time it is asked. */
function wheelTurns(r: Board['run'], i: number): boolean {
  if (r.s.tiles[i].part !== 'wheel' || r.land.flow[i] < 0) return false;
  for (let n = 0; n < r.s.actors.length; n++) {
    const a = r.s.actors[n];
    if (a.kind === 'gearling' && a.target === i && a.mood === 'blocked') return false;
  }
  return true;
}
/** True when tile `i` of a board `width` wide lies within NEED_REACH of the creature. */
const near = (a: Actor, width: number, i: number): boolean =>
  Math.abs((i % width) - a.x) <= NEED_REACH && Math.abs(Math.floor(i / width) - a.z) <= NEED_REACH;
/** three.js empties an attribute's update ranges after each upload. The decals keep their one range instead. */
function keepRanges(): void {}
/** The sprite layer's glide toward the actor's position, so the marks stay on the drawn body. */
const GLIDE = 24;

const STYLE = /* css */ `
.ui-book .fl-lens { position: absolute; left: 0; top: 0; display: grid; gap: 6px; min-width: 210px; padding: 10px 14px 12px; border-radius: 14px;
  pointer-events: none; color: var(--ui-glass-ink); background: var(--ui-glass); box-shadow: inset 0 0 0 1px var(--ui-glass-line), var(--ui-glass-shadow);
  font: 700 14px/1.25 var(--ui-font); text-shadow: 0 1px 2px rgb(10 12 20 / 0.6); will-change: transform; transform-origin: 50% 100%; }
.ui-book .fl-lens h3 { margin: 0; font: 650 16px/1.2 var(--ui-display); color: var(--ui-paper-light); }
.ui-book .fl-lens ul { display: grid; grid-template-columns: repeat(4, auto); gap: 4px 12px; margin: 0; padding: 0; list-style: none; }
.ui-book .fl-lens li { display: grid; justify-items: center; gap: 2px; min-width: 44px; }
.ui-book .fl-lens li > .ui-cell, .ui-book .fl-lens li > i { display: block; width: 32px; height: 32px; image-rendering: pixelated; }
.ui-book .fl-lens li > i { font: 800 24px/32px var(--ui-font); font-style: normal; text-align: center; color: var(--ui-gold-bright); }
.ui-book .fl-lens li > span { font: 700 12px/1.1 var(--ui-font); color: var(--ui-glass-ink-2); white-space: nowrap; }
.ui-book .fl-lens p { margin: 0; font: 700 13px/1.3 var(--ui-font); }
.ui-book .fl-lens p span { display: inline-block; margin: 2px 8px 0 0; }
.ui-book .fl-lens p span[hidden] { display: none; }
.ui-book .fl-lens .is-yes { color: var(--ui-done-light); }
.ui-book .fl-lens .is-no { color: #ffb08a; }
.ui-book .fl-lens-key { position: absolute; right: 16px; bottom: 132px; padding: 4px 10px; border-radius: 999px; pointer-events: none;
  color: var(--ui-glass-ink); background: var(--ui-glass); box-shadow: inset 0 0 0 1px var(--ui-glass-line); font: 700 13px/1.2 var(--ui-font); }
.ui-book .fl-lens-key kbd { padding: 1px 6px; margin-right: 6px; border-radius: 6px; color: var(--ui-ink); background: var(--ui-paper-light); font: 800 12px/1.2 var(--ui-font); }
`;

const VERTEX_MARK = /* glsl */ `
attribute vec4 centerCell;
attribute vec4 shape; // width, height, turn, alpha
attribute vec4 offset; // screen right, up, forward, need bubble phase (id + 1)
attribute float flatMark;
uniform float markTime;
varying vec2 vAt;
varying float vAlpha;
varying float vLit;
void main() {
  // Negative cell numbers mark overhead cues in the same draw as the goods.
  float cell = centerCell.w;
  float tile = cell < 0.0 ? -cell - 1.0 : cell;
  vLit = step(0.0, cell);
  vAt = (vec2(mod(tile, ${CELLS}.0), ${CELLS - 1}.0 - floor(tile / ${CELLS}.0)) + uv) / ${CELLS}.0;
  vAlpha = shape.w;
  vec2 p = position.xy * shape.xy;
  float c = cos(shape.z), s = sin(shape.z);
  vec2 q = vec2(c*p.x - s*p.y, s*p.x + c*p.y);
  vec4 eye = modelViewMatrix * vec4(centerCell.xyz, 1.0);
  if (flatMark > 0.5) eye += modelViewMatrix * vec4(q.x, 0.0, -q.y, 0.0);
  else eye.xy += q;
  eye.xyz += offset.xyz;
  if (offset.w > 0.0) eye.y += 0.03 * sin(markTime * 2.4 + offset.w - 1.0);
  gl_Position = projectionMatrix * eye;
  if (cell < 0.0) gl_Position.z = -0.99 * gl_Position.w;
}`;
const VERTEX_DECAL = /* glsl */ `
attribute float opacity;
varying vec2 vAt;
varying float vAlpha;
varying float vLit;
void main() {
  vAt = uv;
  vAlpha = opacity;
  vLit = 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAGMENT = /* glsl */ `
uniform sampler2D atlas;
uniform float night;
varying vec2 vAt;
varying float vAlpha;
varying float vLit;
void main() {
  vec4 paint = texture2D(atlas, vAt);
  float a = paint.a * vAlpha;
  if (a < 0.04) discard;
  gl_FragColor = vec4(paint.rgb * mix(vec3(1.0), vec3(0.62, 0.68, 0.86), night * vLit), a);
  #include <colorspace_fragment>
}`;

export function install(view: GameView): void {
  const { game, scene } = view;
  const sys = game.systems as Partial<Systems>;
  const book = bookOf(view);
  const group = new THREE.Group();
  group.name = 'farmland';
  scene.add(group);
  let stampBoard: Board | null = null;
  let groundRevision: ReturnType<typeof watchChunks> | undefined;
  function stamp(): number {
    const board = landOf(game)?.board();
    if (!board) return 0;
    if (board !== stampBoard) {
      stampBoard = board;
      const { x0, z0, width, depth } = board.grid;
      groundRevision = watchChunks(view.world.sim.chunks,
        (x0 >> 4) - 1, (z0 >> 4) - 1, ((x0 + width - 1) >> 4) + 1, ((z0 + depth - 1) >> 4) + 1);
    }
    return groundRevision!();
  }
  const field = createFarmland(view.ctx, {
    groundAt: view.groundAt,
    stamp,
    reach: WATER.reach,
    mossGrowSteps: steps(MOSS.grow),
    mossFadeSteps: steps(MOSS.fade),
  });
  group.add(field.group);
  view.perf.costs.tag(group, 'farmland');
  addStyle(view.root, 'farmland', STYLE);

  // ------------------------------------------------------------------------------------------------ the atlas
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CELLS * SIDE;
  const pen2d = canvas.getContext('2d', { willReadFrequently: true })!;
  pen2d.imageSmoothingEnabled = false;
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  const cellX = (c: number) => (c % CELLS) * SIDE, cellY = (c: number) => Math.floor(c / CELLS) * SIDE;

  /** One icon of the manifest into a cell, from its sheet's pixels. */
  function blit(name: string, cell: number, inset = 0): boolean {
    if (!view.assets.iconNames().includes(name)) return false;
    const icon = view.assets.icon(name);
    const img = icon.texture.image as { data: Uint8Array; width: number };
    const data = new ImageData(icon.tile, icon.tile);
    for (let y = 0; y < icon.tile; y++) {
      const from = ((icon.y + y) * img.width + icon.x) * 4;
      data.data.set(img.data.subarray(from, from + icon.tile * 4), y * icon.tile * 4);
    }
    const tmp = document.createElement('canvas');
    tmp.width = tmp.height = icon.tile;
    tmp.getContext('2d')!.putImageData(data, 0, 0);
    pen2d.drawImage(tmp, cellX(cell) + inset, cellY(cell) + inset, SIDE - inset * 2, SIDE - inset * 2);
    return true;
  }
  /** A soft blot of colour that fades to its cell's edge. */
  function blot(cell: number, inner: string, outer: string, core = 0.7) {
    const x = cellX(cell), y = cellY(cell);
    const g = pen2d.createRadialGradient(x + 16, y + 16, 2, x + 16, y + 16, 16);
    g.addColorStop(0, inner);
    g.addColorStop(core, inner);
    g.addColorStop(1, outer);
    pen2d.fillStyle = g;
    pen2d.fillRect(x, y, SIDE, SIDE);
  }
  function paintAtlas() {
    pen2d.clearRect(0, 0, canvas.width, canvas.height);
    // A blob shadow.
    blot(BLOB, 'rgba(14,16,12,0.55)', 'rgba(14,16,12,0)');
    // A ring for a sound: a bright line with a soft inner glow.
    let x = cellX(RING), y = cellY(RING);
    pen2d.strokeStyle = 'rgba(255,246,214,0.95)';
    pen2d.lineWidth = 2;
    pen2d.beginPath();
    pen2d.arc(x + 16, y + 16, 14.5, 0, Math.PI * 2);
    pen2d.stroke();
    pen2d.strokeStyle = 'rgba(255,246,214,0.35)';
    pen2d.lineWidth = 2;
    pen2d.beginPath();
    pen2d.arc(x + 16, y + 16, 12.5, 0, Math.PI * 2);
    pen2d.stroke();
    // A gold tile outline, for the lesson's digs and the lens.
    x = cellX(OUTLINE); y = cellY(OUTLINE);
    pen2d.strokeStyle = '#f0d48a';
    pen2d.lineWidth = 3;
    pen2d.strokeRect(x + 2.5, y + 2.5, SIDE - 5, SIDE - 5);
    pen2d.fillStyle = 'rgba(240,212,138,0.18)';
    pen2d.fillRect(x + 4, y + 4, SIDE - 8, SIDE - 8);
    // The bubble: a dark rim, a cream face, a tail down to the left. Its picture is drawn over it from its own cell,
    // at the sheet's full size, so a 32 px icon is not squeezed into the face.
    x = cellX(BUBBLE); y = cellY(BUBBLE);
    pen2d.fillStyle = '#3b2a1e';
    pen2d.beginPath();
    pen2d.roundRect(x + 1, y + 1, 30, 25, 7);
    pen2d.moveTo(x + 6, y + 23); pen2d.lineTo(x + 14, y + 23); pen2d.lineTo(x + 3, y + 31);
    pen2d.fill();
    pen2d.fillStyle = '#fff6dd';
    pen2d.beginPath();
    pen2d.roundRect(x + 3, y + 3, 26, 21, 6);
    pen2d.moveTo(x + 7, y + 22); pen2d.lineTo(x + 12, y + 22); pen2d.lineTo(x + 5, y + 28);
    pen2d.fill();
    NEEDS.forEach((n, k) => blit(`farm-need-${n}`, NEED0 + k));
    // These crops have no item icon of their own in the campaign atlas.
    for (const cell of [THISTLE_PIC, FLOWER_PIC]) {
      const x = cellX(cell), y = cellY(cell);
      pen2d.fillStyle = '#466632';
      pen2d.fillRect(x + 15, y + 13, 3, 15);
      pen2d.fillRect(x + 8, y + 18, 8, 3);
      pen2d.fillRect(x + 18, y + 21, 7, 3);
      if (cell === THISTLE_PIC) {
        pen2d.fillStyle = '#79447e'; pen2d.fillRect(x + 11, y + 7, 12, 8);
        pen2d.fillStyle = '#bc76b3';
        for (let k = 0; k < 3; k++) pen2d.fillRect(x + 11 + 4*k, y + 4, 2, 7);
      } else {
        pen2d.fillStyle = '#d8aa42';
        pen2d.fillRect(x + 13, y + 3, 7, 17);
        pen2d.fillRect(x + 8, y + 8, 17, 7);
        pen2d.fillStyle = '#714626'; pen2d.fillRect(x + 14, y + 9, 5, 5);
      }
    }
    // Reeds have tall brown heads. Grazed or drained plants keep their leaves; off the tilled beds a hedge
    // uses the same silhouette bare and in fruit. On tilled beds the crop view draws the berry bush sheet.
    for (const cell of [REEDS, LEAVES, HEDGE, BERRIES]) {
      const x = cellX(cell), y = cellY(cell);
      if (cell === REEDS) {
        for (let k = 0; k < 4; k++) {
          const px = x + 5 + k * 6, py = y + 2 + (k % 3) * 3;
          pen2d.fillStyle = '#647634'; pen2d.fillRect(px, py + 6, 2, y + 32 - py - 6);
          pen2d.fillStyle = '#6b4826'; pen2d.fillRect(px - 1, py, 4, 9);
        }
      } else {
        const bush = cell !== LEAVES;
        pen2d.fillStyle = '#334d29'; pen2d.fillRect(x + 14, y + 18, 4, 14);
        for (let k = 0; k < 5; k++) {
          const px = x + 2 + k * 5, py = y + 11 + Math.abs(2 - k) * 3;
          pen2d.fillStyle = k % 2 ? '#577d38' : '#78974a';
          pen2d.fillRect(px, py, bush ? 9 : 6, bush ? 10 : 5);
          if (cell === BERRIES) {
            pen2d.fillStyle = '#aa4246'; pen2d.fillRect(px + 2, py + 2, 4, 4);
          }
        }
      }
    }
    x = cellX(WHEEL_PIC); y = cellY(WHEEL_PIC);
    pen2d.strokeStyle = '#75502f'; pen2d.lineWidth = 3;
    pen2d.beginPath(); pen2d.arc(x + 16, y + 16, 11, 0, Math.PI * 2);
    for (let k = 0; k < 6; k++) {
      const angle = k * Math.PI / 3;
      pen2d.moveTo(x + 16, y + 16);
      pen2d.lineTo(x + 16 + 10 * Math.cos(angle), y + 16 + 10 * Math.sin(angle));
    }
    pen2d.stroke();
    blit('farm-stop-hand', HAND);
    blit('farm-pond-fly', POND_FLY);
    blit('farm-blocked-tuft', BLOCKED_TUFT);
    blit('farm-spring-upwelling', SPRING);
    blit('farm-startle', STARTLE);
    blit('farm-give-puff', PUFF);
    ['farm-key-upright', 'farm-key-diagonal', 'farm-key-sideways'].forEach((n, k) => blit(n, KEY0 + k));
    ['farm-quill-left', 'farm-quill-up', 'farm-quill-right'].forEach((n, k) => blit(n, QUILL0 + k));
    ['farm-vine-left', 'farm-vine-back', 'farm-vine-right'].forEach((n, k) => blit(n, VINE0 + k));
    blot(POOL, 'rgba(255,196,96,0.55)', 'rgba(255,196,96,0)', 0.25);
    goodCell.clear();
    texture.needsUpdate = true;
  }
  /** The cell each good's icon was put in. */
  const goodCell = new Map<string, number>();
  let nextGood = GOODS;
  function cellOf(item: string): number {
    let cell = goodCell.get(item);
    if (cell === undefined) {
      cell = nextGood < CELLS * CELLS ? nextGood++ : BLOB;
      const icon = sys.items?.get(item as Item)?.icon ?? '';
      const named = icon && view.assets.iconNames().includes(`act1-${icon}`) ? `act1-${icon}` : icon;
      if (!named || !blit(named, cell, 1)) cell = BLOB;
      goodCell.set(item, cell);
      texture.needsUpdate = true;
    }
    return cell;
  }
  paintAtlas();
  for (const item of Object.keys(ITEMS)) cellOf(item);
  const foodPictures: Partial<Record<Species, number>> = {
    thistlehog: THISTLE_PIC, bee: FLOWER_PIC, fox: cellOf('berry'), burrower: cellOf('carrot'), gearling: WHEEL_PIC, frog: POND_FLY,
  };

  // ------------------------------------------------------------------------------------------------ the layers
  function makeMaterial(vertexShader: string): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { atlas: { value: texture }, night: { value: 0 } },
      vertexShader,
      fragmentShader: FRAGMENT,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });
  }
  const markTime = { value: 0 };
  const markStride = 13;
  const plane = new THREE.PlaneGeometry(1, 1);
  function layer(limit: number) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(plane.index);
    geometry.setAttribute('position', plane.getAttribute('position'));
    geometry.setAttribute('uv', plane.getAttribute('uv'));
    const data = new Float32Array(limit * markStride);
    const buffer = new THREE.InstancedInterleavedBuffer(data, markStride).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('centerCell', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
    geometry.setAttribute('shape', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
    geometry.setAttribute('offset', new THREE.InterleavedBufferAttribute(buffer, 4, 8));
    geometry.setAttribute('flatMark', new THREE.InterleavedBufferAttribute(buffer, 1, 12));
    const material = makeMaterial(VERTEX_MARK);
    material.uniforms.markTime = markTime;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'farmland-marks';
    mesh.frustumCulled = false;
    geometry.instanceCount = 0;
    mesh.renderOrder = 14;
    group.add(mesh);
    return { mesh, data, buffer, limit };
  }
  let level = view.ctx.quality as keyof typeof QUALITY;
  let q = QUALITY[level];
  let marks = layer(q.farmlandMarks);

  // The ground's decals: one mesh of quads, each corner on the drawn ground.
  const decalMaterial = makeMaterial(VERTEX_DECAL);
  decalMaterial.polygonOffset = true;
  decalMaterial.polygonOffsetFactor = -2;
  decalMaterial.polygonOffsetUnits = -2;
  let decalCap = 0;
  let decalPos = new Float32Array(0), decalUv = new Float32Array(0), decalOpacity = new Float32Array(0);
  /** Each attribute's one upload range: the quads written this refresh. */
  const quadUploads = [
    { name: 'position', stride: 12, range: { start: 0, count: 0 } },
    { name: 'uv', stride: 8, range: { start: 0, count: 0 } },
    { name: 'opacity', stride: 4, range: { start: 0, count: 0 } },
  ];
  const decalGeometry = new THREE.BufferGeometry();
  const decals = new THREE.Mesh(decalGeometry, decalMaterial);
  decals.name = 'farmland-plants-and-pools';
  decals.frustumCulled = false;
  decals.renderOrder = 2.2;
  group.add(decals);
  function sizeDecals(reach: number) {
    const cap = 3 * (2 * reach + 1) ** 2; // One lamp pool and two plant cards per tile.
    if (cap === decalCap) return;
    decalCap = cap;
    decalPos = new Float32Array(cap * 12);
    decalUv = new Float32Array(cap * 8);
    decalOpacity = new Float32Array(cap * 4);
    const index = new Uint32Array(cap * 6);
    for (let k = 0; k < cap; k++) index.set([k * 4, k * 4 + 2, k * 4 + 1, k * 4 + 1, k * 4 + 2, k * 4 + 3], k * 6);
    decalGeometry.setIndex(new THREE.BufferAttribute(index, 1));
    for (const upload of quadUploads) {
      const array = upload.name === 'position' ? decalPos : upload.name === 'uv' ? decalUv : decalOpacity;
      const attr = new THREE.BufferAttribute(array, upload.stride / 4).setUsage(THREE.DynamicDrawUsage);
      // three empties the ranges after each upload; the one range is kept and only its count moves.
      attr.updateRanges.push(upload.range);
      attr.clearUpdateRanges = keepRanges;
      decalGeometry.setAttribute(upload.name, attr);
    }
    decalGeometry.setDrawRange(0, 0);
  }
  sizeDecals(q.farmlandReach);

  function relevel() {
    const now = view.ctx.quality as keyof typeof QUALITY;
    if (now === level) return;
    level = now;
    q = QUALITY[level];
    group.remove(marks.mesh);
    marks.mesh.geometry.dispose();
    (marks.mesh.material as THREE.Material).dispose();

    marks = layer(q.farmlandMarks);
    sizeDecals(q.farmlandReach);
    kept[DECALS_AT] = -Infinity;
  }

  // ------------------------------------------------------------------------------------------------ the ground
  /**
   * Makes tile `i`'s drawn ground current in the field's cache and returns the cache: its corners at `i * 5` to
   * `i * 5 + 3`, its middle at `i * 5 + 4`, NaN where the land is not drawn. Integer arguments only.
   */
  function groundOf(b: Board, i: number): Float32Array {
    field.ground.read(i, b.colX(i), b.colZ(i));
    return field.ground.heights;
  }
  let decalCount = 0;
  /** A one-tile quad on tile `i` whose block top is `top`, its corners on the drawn ground when `smooth`. */
  function quad(b: Board, i: number, top: number, smooth: boolean, tileU: number, tileV: number) {
    if (decalCount >= decalCap) return;
    const k = decalCount++;
    const x0 = b.colX(i), z0 = b.colZ(i), x1 = x0 + 1, z1 = z0 + 1;
    const p = k * 12;
    decalPos[p] = x0; decalPos[p + 2] = z0;
    decalPos[p + 3] = x1; decalPos[p + 5] = z0;
    decalPos[p + 6] = x0; decalPos[p + 8] = z1;
    decalPos[p + 9] = x1; decalPos[p + 11] = z1;
    if (smooth) {
      // The drawn ground, where it lies within three quarters of a block of the top.
      const g = groundOf(b, i), at = i * 5;
      const g0 = g[at], g1 = g[at + 1], g2 = g[at + 2], g3 = g[at + 3];
      decalPos[p + 1] = (Math.abs(g0 - top) <= 0.75 ? g0 : top) + LIFT;
      decalPos[p + 4] = (Math.abs(g1 - top) <= 0.75 ? g1 : top) + LIFT;
      decalPos[p + 7] = (Math.abs(g2 - top) <= 0.75 ? g2 : top) + LIFT;
      decalPos[p + 10] = (Math.abs(g3 - top) <= 0.75 ? g3 : top) + LIFT;
    } else decalPos[p + 1] = decalPos[p + 4] = decalPos[p + 7] = decalPos[p + 10] = top + LIFT;
    quadInk(k, lampInk[tileV * poolTiles + tileU]);
  }
  const ink: Float32Array[] = [], lampInk: Float32Array[] = [];
  const poolTiles = 2 * LIGHT.lampRadius + 1;
  function uvOf(cell: number, x: number, y: number, tiles: number) {
    const span = (SIDE - 1) / tiles;
    const u = (cellX(cell) + 0.5 + x * span) / canvas.width, v = 1 - (cellY(cell) + 0.5 + y * span) / canvas.height;
    return new Float32Array([u,v, u+span/canvas.width,v, u,v-span/canvas.height, u+span/canvas.width,v-span/canvas.height]);
  }
  for (const c of [THISTLE_PIC, FLOWER_PIC, REEDS, LEAVES, HEDGE, BERRIES]) ink[c] = uvOf(c, 0, 0, 1);
  for (let y = 0; y < poolTiles; y++)
    for (let x = 0; x < poolTiles; x++) lampInk.push(uvOf(POOL, x, y, poolTiles));
  function quadInk(k: number, uv: Float32Array) {
    decalUv.set(uv, k * 8);
    decalOpacity.fill(1, k * 4, k * 4 + 4);
  }
  function drawLampPools(b: Board, cx: number, cz: number) {
    const { s, land } = b.run;
    if (!land.lamps.length) return;
    const { width, depth, x0, z0 } = b.grid;
    const reach = q.farmlandReach;
    const tx0 = Math.max(0, Math.floor(cx) - x0 - reach), tx1 = Math.min(width - 1, Math.floor(cx) - x0 + reach);
    const tz0 = Math.max(0, Math.floor(cz) - z0 - reach), tz1 = Math.min(depth - 1, Math.floor(cz) - z0 + reach);
    for (let tz = tz0; tz <= tz1; tz++)
      for (let tx = tx0; tx <= tx1; tx++) {
        const i = tz * width + tx;
        const t = s.tiles[i];
        const wx = x0 + tx, wz = z0 + tz, top = t.h + 1;
        if (land.light[i] === LIGHT_LAMP && !land.water[i]) {
          // Each lit tile samples its part of one pool centred on the closest lamp.
          let closest = -1, distance = 1e9;
          for (let n = 0; n < land.lamps.length; n++) {
            const lamp = land.lamps[n];
            const dx = wx - b.colX(lamp), dz = wz - b.colZ(lamp);
            if (Math.max(Math.abs(dx), Math.abs(dz)) > LIGHT.lampRadius) continue;
            const d = dx * dx + dz * dz;
            if (d < distance) { closest = lamp; distance = d; }
          }
          if (closest >= 0) quad(b, i, top, t.surface === 'grass',
            wx - b.colX(closest) + LIGHT.lampRadius, wz - b.colZ(closest) + LIGHT.lampRadius);
        }
      }
  }

  /** Board plants share the lamp-pool buffer. */
  function drawPlants(b: Board, cx: number, cz: number) {
    const reach = q.farmlandReach, { width, depth, x0, z0 } = b.grid;
    const x1 = Math.min(x0 + width - 1, Math.floor(cx) + reach), z1 = Math.min(z0 + depth - 1, Math.floor(cz) + reach);
    for (let z = Math.max(z0, Math.floor(cz) - reach); z <= z1; z++) {
      for (let x = Math.max(x0, Math.floor(cx) - reach); x <= x1; x++) {
        const t = b.run.s.tiles[(z - z0) * width + x - x0];
        let cell: number, height: number;
        switch (t.plant) {
          case 'thistle': cell = t.stage ? THISTLE_PIC : LEAVES; height = t.stage ? 0.95 : 0.45; break;
          case 'flower': cell = t.stage && !t.timer ? FLOWER_PIC : LEAVES; height = t.stage ? 0.8 : 0.45; break;
          case 'reeds': cell = REEDS; height = .78; break;
          case 'hedge':
            if (t.surface === 'soil' || t.surface === 'ditch') continue; // Already in crops.all().
            cell = t.stage ? BERRIES : HEDGE; height = 1.2; break;
          default: continue;
        }
        const i = (z - z0) * width + x - x0, top = t.h + 1, g = groundOf(b, i)[i * 5 + 4];
        const y = Math.abs(g - top) <= 0.75 ? g : top;
        for (let side = 0; side < 2; side++) {
          if (decalCount === decalCap) return;
          const k = decalCount++, j = k * 12, za = z + (side ? 0.85 : 0.15), zb = z + (side ? 0.15 : 0.85);
          decalPos[j] = decalPos[j + 6] = x + 0.15;
          decalPos[j + 3] = decalPos[j + 9] = x + 0.85;
          decalPos[j + 2] = decalPos[j + 8] = za;
          decalPos[j + 5] = decalPos[j + 11] = zb;
          decalPos[j + 1] = decalPos[j + 4] = y + height;
          decalPos[j + 7] = decalPos[j + 10] = y;
          quadInk(k, ink[cell]);
        }
      }
    }
  }
  function commitQuads() {
    decals.visible = decalCount > 0;
    decalGeometry.setDrawRange(0, decalCount * 6);
    if (!decalCount) return;
    for (let k = 0; k < quadUploads.length; k++) {
      const { name, stride, range } = quadUploads[k];
      const attr = decalGeometry.getAttribute(name) as THREE.BufferAttribute;
      range.count = decalCount * stride;
      attr.needsUpdate = true;
    }
  }

  // ------------------------------------------------------------------------------------------------ marks
  // A mark's numbers travel in these two arrays, not as arguments: V8 boxes a fractional number handed to a
  // function it does not inline, and these are called hundreds of times a frame.
  /** The next `put`: centre x, y, z, width, height, alpha, turn about the view axis. */
  const mark = new Float64Array(7);
  const MX = 0, MY = 1, MZ = 2, MW = 3, MH = 4, MA = 5, MT = 6;
  // One ready-to-upload upright mark followed by the height used to position the next attachment.
  const by = new Float32Array(markStride + 1);
  const upright = by.subarray(0, markStride);
  const BX = 0, BY = 1, BZ = 2, SIZE = 4, ACROSS = 8, UP = 9, HEAD = markStride;
  by[7] = 1; // Opaque.
  by[10] = 0.05; // Lift an upright mark toward the camera.
  /** Camera right and up for offsetting loose goods and choosing the side of a vine. */
  const camAxes = new Float64Array(6);
  const right = new THREE.Vector3(), up = new THREE.Vector3();
  /** Sets `mark`'s alpha to 1 and turn to 0, the usual, and returns nothing. */
  function plain() { mark[MA] = 1; mark[MT] = 0; }
  let markCount = 0;
  /** A world mark, turned in the ground plane or facing the camera. The vertex shader supplies its axes. */
  function put(cell: number, flat: boolean) {
    if (markCount === marks.limit) return;
    const row = markCount++ * markStride, data = marks.data;
    data[row] = mark[MX]; data[row+1] = mark[MY]; data[row+2] = mark[MZ]; data[row+3] = cell;
    data[row+4] = mark[MW]; data[row+5] = mark[MH]; data[row+6] = mark[MT]; data[row+7] = mark[MA];
    data[row+8] = data[row+9] = data[row+10] = data[row+11] = 0;
    data[row+12] = Number(flat);
  }
  /** An upright mark offset from a creature in camera space. Need bubbles share an animation phase. */
  function beside(cell: number, phase = 0) {
    if (markCount === marks.limit) return;
    by[3] = cell;
    by[5] = by[SIZE];
    by[11] = phase;
    marks.data.set(upright, markCount++ * markStride);
  }

  // ------------------------------------------------------------------------------------------------ the creatures
  /** The game actor that draws each board actor, by its slot, and the board actor id it was found for. */
  const actorOf: (GameActor | null)[] = new Array(SLOTS).fill(null);
  const actorKeys: string[] = [], actorKinds: string[] = [];
  const actorFor = new Int32Array(SLOTS).fill(-1);
  /** Each actor's base sheet, by slot, as the land first set it (or a fallback when that is not a sprite). */
  const baseOf: string[] = new Array(SLOTS).fill('');
  /** What each creature lacks now, by slot: -1 nothing, a NEEDS index, or TAKE. */
  const need = new Int8Array(SLOTS).fill(-1);
  const feet = new THREE.Vector3();
  const heights = new Map<string, number>();
  const heightOf = (sprite: string): number => {
    let h = heights.get(sprite);
    if (h === undefined) heights.set(sprite, (h = spriteHeight(view.assets, sprite)));
    return h;
  };
  const hasSprite = new Map<string, boolean>();
  const isSprite = (name: string): boolean => {
    let has = hasSprite.get(name);
    if (has === undefined) hasSprite.set(name, (has = view.assets.hasSprite(name)));
    return has;
  };
  let simTicks = 0;
  /** The board can arrive one tick before its game actors (including after Continue). */
  const fallbackFeet = new Float64Array(SLOTS * 5).fill(NaN);
  let fallbackBoard: Board | null = null;
  function creatureFeet(b: Board, a: Actor, actor: GameActor | null) {
    if (actor && readActorFeet(view, actor.id, feet)) return;
    feet.x = b.grid.x0 + a.x + 0.5;
    feet.z = b.grid.z0 + a.z + 0.5;
    feet.y = b.run.s.tiles[a.at].h + 1;
    // A held board can also have no rendered sprite. Keep its exact standing height until it moves or the land changes.
    if (fallbackBoard !== b) {
      fallbackFeet.fill(NaN);
      fallbackBoard = b;
    }
    const i = (a.id & (SLOTS - 1)) * 5;
    if (fallbackFeet[i] !== feet.x || fallbackFeet[i + 1] !== feet.y || fallbackFeet[i + 2] !== feet.z
      || fallbackFeet[i + 3] !== field.ground.gen) {
      fallbackFeet[i] = feet.x;
      fallbackFeet[i + 1] = feet.y;
      fallbackFeet[i + 2] = feet.z;
      fallbackFeet[i + 3] = field.ground.gen;
      fallbackFeet[i + 4] = feet.y + view.liftOnLand(feet.x, feet.y, feet.z);
    }
    feet.y = fallbackFeet[i + 4];
  }

  function needOf(b: Board, a: Actor): number {
    if (a.kind === 'bramble' || a.kind === 'hobb' || a.kind === 'wren' || a.kind === 'dax') return -1;
    if (a.mood === 'blocked') return a.kind === 'gearling' ? NEEDS.indexOf('room') : a.kind === 'rootsnare' ? NEEDS.indexOf('shade') : TAKE;
    if (a.mood !== 'seek') return -1;
    const { s, land } = b.run;
    const { width } = b.grid;
    switch (a.kind) {
      case 'mossling': {
        // A damp stone in shade it could use means another one holds it: it needs room.
        let damp = false;
        for (let n = 0; n < land.busy.length; n++) { const i = land.busy[n];
          if (s.tiles[i].surface !== 'stone' || !land.damp[i] || land.water[i] || !near(a, width, i)) continue;
          if (land.light[i] === LIGHT_NONE) return NEEDS.indexOf('room');
          damp = true;
        }
        return NEEDS.indexOf(damp ? 'shade' : 'water');
      }
      case 'thistlehog': case 'fox': case 'bee': return NEEDS.indexOf('food');
      case 'burrower':
        for (let n = 0; n < land.busy.length; n++) { const i = land.busy[n]; if (s.tiles[i].plant === 'carrot' && b.run.g.within(a.at, i, BURROWER.smell)) return NEEDS.indexOf('shade'); }
        return NEEDS.indexOf('food');
      case 'lanternfly': return NEEDS.indexOf('light');
      case 'frog':
        // A frog arrives at a still ditch end and seeks the fly it can snap up there.
        return NEEDS.indexOf('food');
      case 'gearling':
        for (let n = 0; n < land.busy.length; n++) { const i = land.busy[n]; if (b.run.g.within(a.at, i, GEARLING.hearWheel) && wheelTurns(b.run, i)) return -1; }
        return NEEDS.indexOf('food');
      case 'rootsnare': return NEEDS.indexOf('sun');
      default: return -1;
    }
  }

  // The sounds of each step, kept with the moment they were heard so their rings grow.
  const soundX = new Float32Array(SOUNDS), soundZ = new Float32Array(SOUNDS), soundY = new Float32Array(SOUNDS);
  const soundR = new Float32Array(SOUNDS), soundAt = new Float64Array(SOUNDS).fill(-Infinity);
  let soundNext = 0;

  function updatePoses(b: Board) {
    simTicks++;
    const { s } = b.run;
    const fresh = simTicks % BUBBLE_EVERY === 0;
    for (let n = 0; n < s.actors.length; n++) {
      const a = s.actors[n];
      const slot = a.id & (SLOTS - 1);
      const changed = actorFor[slot] !== a.id || actorKinds[slot] !== a.kind;
      if (changed) {
        actorKeys[slot] = `land:${a.kind}:${a.id}`;
        actorKinds[slot] = a.kind;
      }
      const actor = game.actors.get(actorKeys[slot]) ?? null;
      if (changed || actor !== actorOf[slot]) {
        actorOf[slot] = actor;
        actorFor[slot] = a.id;
        baseOf[slot] = actor ? (isSprite(actor.sprite) ? actor.sprite : BASE_SHEET[a.kind] ?? actor.sprite) : '';
        need[slot] = -1;
      }
      if (!actor || a.at < 0) continue;
      // Stand beside the tuft that blocks this stone. The rule retains the creature's tile centre.
      if (a.kind === 'mossling' && a.mood === 'blocked') {
        actor.pos.x = b.grid.x0 + a.x + .22;
        actor.pos.z = b.grid.z0 + a.z + .52;
      }
      const farm = FARM_SHEET[a.kind];
      if (farm && a.mood !== 'go' && isSprite(farm)) {
        if (actor.sprite !== farm) actor.sprite = farm;
        if (actor.anim !== a.mood) actor.anim = a.mood;
      } else {
        if (actor.sprite !== baseOf[slot]) actor.sprite = baseOf[slot];
        if (a.mood === 'go' && actor.anim !== 'walk') actor.anim = 'walk';
      }
      if (a.mood !== 'seek' && a.mood !== 'blocked') need[slot] = -1;
      else if (fresh || need[slot] < 0 || a.mood === 'blocked') need[slot] = needOf(b, a);
    }
  }

  view.onSimStep(() => {
    const b = landOf(game)?.board();
    if (!b) return;
    updatePoses(b);
    const s = b.run.s;
    for (let n = 0; n < s.sounds.length; n++) {
      const snd = s.sounds[n];
      const k = soundNext++ % SOUNDS;
      soundX[k] = b.colX(snd.at) + 0.5;
      soundZ[k] = b.colZ(snd.at) + 0.5;
      soundY[k] = s.tiles[snd.at].h + 1;
      soundR[k] = snd.radius;
      soundAt[k] = view.ctx.time;
    }
  });

  // ------------------------------------------------------------------------------------------------ goods
  const goodSeen = new Int32Array(GOOD_SLOTS).fill(-1), goodBorn = new Float64Array(GOOD_SLOTS);
  const goodX = new Float32Array(GOOD_SLOTS), goodZ = new Float32Array(GOOD_SLOTS);
  let goodsBoard: Board | null = null;
  let occupied = new Uint8Array(0);

  // ------------------------------------------------------------------------------------------------ frame numbers
  // Fractional numbers kept from frame to frame live here and not in closure variables, which V8 boxes on each write.
  const kept = new Float64Array(8);
  const WAS_TIME = 0, DECALS_AT = 1, DECALS_X = 2, DECALS_Z = 3, LENS_READ = 4, DAY = 5, NIGHT = 6, EASE = 7;
  kept[DECALS_AT] = -Infinity; kept[DECALS_X] = kept[DECALS_Z] = NaN; kept[LENS_READ] = -Infinity; kept[DAY] = kept[NIGHT] = NaN;
  /** What the lens key, the lens and its parts show now, so the page is written only when that changes. */
  const SHOWN_KEY = 0, SHOWN_LENS = 1;
  const shown = new Int8Array(2).fill(-1);
  function show(node: HTMLElement, which: number, on: boolean) {
    const now = on ? 1 : 0;
    if (shown[which] === now) return;
    shown[which] = now;
    node.style.display = on ? '' : 'none';
  }

  // ------------------------------------------------------------------------------------------------ the lens
  const lensKey = document.createElement('div');
  lensKey.className = 'fl-lens-key';
  lensKey.innerHTML = touchDevice() ? 'Hold a tile to read it' : '<kbd>X</kbd>Hold to read the land';
  lensKey.style.display = 'none';
  const lens = document.createElement('div');
  lens.className = 'fl-lens';
  lens.dataset.key = 'lens';
  lens.style.display = 'none';
  view.root.append(lens, lensKey);
  let lensHeld = false, lensX = -1e6, lensY = -1e6;
  let lensTile = -1, lensBoard: Board | null = null;
  const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyX' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    lensHeld = true;
    kept[LENS_READ] = -Infinity;
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'KeyX') lensHeld = false; });
  // The first touch already aims; a stationary hold reads that tile. A pan, another finger, or a tool stroke
  // keeps the ordinary touch control. Releasing the finger closes the lens, just as releasing X does.
  let touchId = -1, touchX = 0, touchY = 0, timer = 0, touchHeld = false;
  function endTouch() {
    window.clearTimeout(timer);
    touchId = -1;
    touchHeld = false;
  }
  view.canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    endTouch();
    if (!e.isPrimary || view.keys.primary || sys.build?.active || !view.started || view.paused || book.covered || game.player.busy) return;
    touchId = e.pointerId;
    touchX = e.clientX; touchY = e.clientY;
    timer = window.setTimeout(() => { touchHeld = true; kept[LENS_READ] = -Infinity; }, 400);
  });
  window.addEventListener('pointermove', e => {
    if (e.pointerId === touchId && Math.hypot(e.clientX - touchX, e.clientY - touchY) > 8) endTouch();
  });
  const releaseTouch = (e: PointerEvent) => { if (e.pointerId === touchId) endTouch(); };
  window.addEventListener('pointerup', releaseTouch);
  window.addEventListener('pointercancel', releaseTouch);
  view.canvas.addEventListener('lostpointercapture', releaseTouch);
  window.addEventListener('blur', () => { lensHeld = false; endTouch(); });
  const point: ScreenPoint = { x: 0, y: 0 }, other: ScreenPoint = { x: 0, y: 0 };
  // Keep the four pictures and the needs list mounted while the pointer moves between tiles.
  const heading = document.createElement('h3');
  const list = document.createElement('ul');
  const detail = document.createElement('p');
  const checks = Array.from({ length: 4 }, () => document.createElement('span'));
  const cells = Array.from({ length: 4 }, () => {
    const li = document.createElement('li');
    const picture = document.createElement('i');
    const words = document.createElement('span');
    li.append(picture, words);
    list.append(li);
    return { picture, words };
  });
  detail.append(...checks);
  lens.append(heading, list, detail);
  function write(node: HTMLElement, text: string) {
    if (node.textContent !== text) node.textContent = text;
  }
  function showCell(k: number, glyph: string, words: string) {
    write(cells[k].picture, glyph);
    write(cells[k].words, words);
  }
  let checkCount = 0;
  /** The label and answer each check shows, so its words are built only when they change. */
  const checkLabel: string[] = ['', '', '', ''];
  const checkMet = new Int8Array(4).fill(-1);
  function check(label: string, met: boolean) {
    const k = checkCount++;
    const node = checks[k];
    node.hidden = false;
    if (checkLabel[k] === label && checkMet[k] === (met ? 1 : 0)) return;
    checkLabel[k] = label;
    checkMet[k] = met ? 1 : 0;
    node.className = met ? 'is-yes' : 'is-no';
    write(node, (met ? '✓ ' : '✗ ') + label);
  }
  /** The two words the heading was built from, and the flow arrow's turn in hundredths of a radian. */
  let titleA = '', titleB = '', arrowTurn = -1e6;
  let pullAt = -1, radius = 0;
  function readCreature(b: Board, a: Actor) {
    const { s, land, g } = b.run;
    const origin = a.kind === 'fox' || a.kind === 'bee' ? a.home : a.at;
    pullAt = origin;
    radius = pullRadius[a.kind] ?? 0;
    const site = a.target >= 0 ? a.target : a.at;
    let ripe = false;
    switch (a.kind) {
      case 'mossling':
        check('Stone', s.tiles[site].surface === 'stone');
        check('Damp', !!land.damp[site] && !land.water[site]);
        check('Shade', land.light[site] === LIGHT_NONE);
        check('Free spot', spotFree(b.run, site));
        break;
      case 'thistlehog': case 'fox': case 'burrower': {
        const plant = a.kind === 'fox' ? 'hedge' : a.kind === 'burrower' ? 'carrot' : 'thistle';
        for (let n = 0; n < land.busy.length; n++) { const i = land.busy[n];
          if (g.within(origin, i, radius) && s.tiles[i].plant === plant && s.tiles[i].stage > 0) { ripe = true; break; } }
        check(plant === 'hedge' ? 'Ripe berries' : plant === 'carrot' ? 'Carrot' : 'Thistles', ripe);
        if (a.kind === 'burrower') check('Soft, dark ground', comeUpOn(s.tiles, land, site));
        if (a.kind === 'fox') check('Den', s.tiles[a.home].part === 'den');
        break;
      }
      case 'gearling': {
        let turns = false;
        for (let n = 0; n < land.busy.length; n++) { const i = land.busy[n]; if (g.within(origin, i, radius) && wheelTurns(b.run, i)) { turns = true; break; } }
        check('Turning wheel', turns);
        check('Wound', a.n > 0);
        break;
      }
      case 'bee':
        check('Bee box', s.tiles[a.home].part === 'beebox');
        check('Three flowers', boxKept(s.tiles, land, a.home));
        check('Daylight', !land.night);
        break;
      case 'lanternfly': {
        pullAt = a.marks.length ? a.marks[a.marks.length - 1] : a.home;
        radius = a.marks.length ? LANTERNFLY.nextLamp : LANTERNFLY.lampRange;
        let lamp = false;
        for (let n = 0; n < land.lamps.length; n++) { const i = land.lamps[n]; if (g.within(pullAt, i, radius) && !a.marks.includes(i)) { lamp = true; break; } }
        check('Night', land.night);
        check('Lit lamp', lamp);
        break;
      }
      case 'frog': {
        check('Still water', stillEnd(s.tiles, land, a.home));
        let fly = false;
        for (let n = 0; n < s.actors.length; n++) { const other = s.actors[n]; if (other.kind === 'lanternfly' && other.at >= 0 && g.within(origin, other.at, radius)) { fly = true; break; } }
        check('Fly in reach', fly);
        break;
      }
      case 'rootsnare':
        check('Sun to grow', land.light[a.at] === LIGHT_SUN);
        check('Damp for faster growth', !!land.damp[a.at]);
        break;
      case 'bramble': case 'wren': {
        let posts = 0;
        for (let n = 0; n < land.busy.length; n++) { const i = land.busy[n]; if (s.tiles[i].part === 'post') posts++; }
        check('Two posts', posts >= 2);
        break;
      }
    }
    if (a.mood === 'blocked' && need[a.id & (SLOTS - 1)] === TAKE && a.kind !== 'mossling') check('Free drop spot', false);
  }
  const ray = new THREE.Vector3(), hit = emptyHit();
  function tileUnderLens(b: Board) {
    const pointer = view.keys.pointer;
    const locked = view.keys.mouse === 'lock' && !view.keys.touch.active;
    if (!locked && !pointer.over) return b.index(view.playerPosition.x, view.playerPosition.z);
    const nx = locked ? 0 : pointer.x, ny = locked ? 0 : pointer.y;
    const px = (1 + nx) * view.canvas.clientWidth / 2, py = (1 - ny) * view.canvas.clientHeight / 2;
    // A standing sprite may cover the tile behind it. Hit its drawn body before casting to the ground.
    let closest = Infinity, tile = -1;
    for (let n = 0; n < b.run.s.actors.length; n++) {
      const a = b.run.s.actors[n];
      const slot = a.id & (SLOTS - 1), actor = actorOf[slot];
      if (a.at < 0 || actorFor[slot] !== a.id || !actor || !readActorFeet(view, actor.id, feet)) continue;
      const { x, y, z } = feet;
      if (!view.project(x, y, z, point) || !view.project(x, y + heightOf(actor.sprite), z, other)) continue;
      const h = Math.max(4, point.y - other.y);
      if (py < other.y || py > point.y || Math.abs(px - point.x) > h * 0.42) continue;
      const ex = px - point.x, ey = py - (point.y - h / 2), distance = Math.sqrt(ex * ex + ey * ey);
      if (distance < closest) { closest = distance; tile = a.at; }
    }
    if (tile >= 0) return tile;
    const camera = view.ctx.camera, eye = camera.position;
    ray.set(nx, ny, 0.5).unproject(camera).sub(eye);
    if (!view.world.sim.raycast(eye.x, eye.y, eye.z, ray.x, ray.y, ray.z, camera.far, hit, view.camera.hides)) return -1;
    return b.index(hit.x, hit.z);
  }
  function readLens(b: Board, i: number) {
    const { s, land } = b.run, t = s.tiles[i];
    const wet = !!land.water[i], damp = !!land.damp[i], light = land.light[i];
    showCell(0, wet ? '≈' : damp ? '◒' : '◌', wet ? 'wet' : damp ? 'damp' : 'dry');
    showCell(1, light === LIGHT_SUN ? '☀' : light === LIGHT_LAMP ? '✦' : '◐', light === LIGHT_SUN ? 'sun' : light === LIGHT_LAMP ? 'lamp' : 'shade');
    const surface = t.surface === 'soil' && t.soil !== 'plain' ? t.soil : t.surface === 'stone' && hasMoss(t) ? 'moss' : t.surface;
    showCell(2, t.surface === 'stone' ? '▦' : t.surface === 'soil' ? '≋' : wet ? '≈' : '❀', surface);
    const flow = land.flow[i];
    showCell(3, flow >= 0 ? '➜' : wet ? '•' : '–', flow >= 0 ? 'flows' : wet ? 'still' : 'no flow');
    let turn = -1e6;
    if (flow >= 0 && view.project(b.colX(i) + 0.5, t.h + 1, b.colZ(i) + 0.5, point)
      && view.project(b.colX(flow) + 0.5, t.h + 1, b.colZ(flow) + 0.5, other))
      turn = Math.round(Math.atan2(other.y - point.y, other.x - point.x) * 100);
    if (turn !== arrowTurn) {
      arrowTurn = turn;
      cells[3].picture.style.rotate = turn === -1e6 ? '' : turn / 100 + 'rad';
    }
    let a1: string = t.part !== 'none' ? t.part : t.plant !== 'none' ? t.plant : 'The land', a2 = '';
    checkCount = 0;
    radius = 0;
    for (let n = 0; n < s.actors.length; n++) {
      const a = s.actors[n];
      if (a.at !== i) continue;
      a1 = a.kind;
      a2 = a.mood;
      readCreature(b, a);
      break;
    }
    if (a1 !== titleA || a2 !== titleB) {
      titleA = a1;
      titleB = a2;
      const title = a2 ? a1 + ' · ' + a2 : a1;
      write(heading, title[0].toUpperCase() + title.slice(1));
    }
    for (let k = checkCount; k < checks.length; k++) checks[k].hidden = true;
    detail.hidden = checkCount === 0;
  }

  /** True while the Mossling lesson's step is open in the tracked quest. */
  function lessonOpen(): boolean {
    const quest = game.systems.quests?.tracked();
    if (quest?.id !== 'kitchen') return false;
    for (let k = 0; k < quest.steps.length; k++) if (quest.steps[k].id === 'pen') return !quest.steps[k].done;
    return false;
  }

  function drawSprings(b: Board) {
    const wet = b.run.land.wet, me = view.playerPosition;
    for (let n = 0; n < wet.length; n++) {
      const i = wet[n], tile = b.run.s.tiles[i];
      if (tile.surface !== 'spring') continue;
      // Adjacent source tiles form a single pool. Water emerges at its upstream corner.
      const tiles = b.run.s.tiles, width = b.grid.width;
      if ((i % width > 0 && tiles[i - 1].surface === 'spring') || (i >= width && tiles[i - width].surface === 'spring')) continue;
      const x = b.colX(i) + .5, z = b.colZ(i) + .5;
      if (Math.abs(x - me.x) > q.farmlandReach || Math.abs(z - me.z) > q.farmlandReach) continue;
      mark[MX] = x; mark[MZ] = z; mark[MY] = tile.h + .88 + .46;
      mark[MW] = 1.15; mark[MH] = .98; plain();
      put(SPRING, false);
    }
  }

  function drawCreatures(b: Board) {
    const { s } = b.run, reach = q.farmlandReach + 2;
    const { x: meX, z: meZ } = view.playerPosition;
    for (let k = 0; k < s.actors.length; k++) {
      const a = s.actors[k], slot = a.id & (SLOTS - 1);
      if (a.at < 0) continue;
      const meter = a.kind === 'gearling' || (a.kind === 'rootsnare' && a.marks.length > 0) || (a.kind === 'thistlehog' && a.n > 0);
      const mood = a.mood === 'startled' || a.mood === 'give' || need[slot] >= 0;
      if (!meter && !mood) continue;
      const actor = actorFor[slot] === a.id ? actorOf[slot] : null;
      creatureFeet(b, a, actor);
      if (Math.abs(feet.x - meX) > reach || Math.abs(feet.z - meZ) > reach) continue;
      by[BX] = feet.x; by[BY] = feet.y; by[BZ] = feet.z;
      by[HEAD] = actor ? heightOf(actor.sprite) : 0.7;
      if (meter) bodyMeter(b, a);
      if (mood) moodMark(a, need[slot]);
    }
  }

  function bodyMeter(b: Board, a: Actor) {
    const head = by[HEAD], px = head / 20, time = view.ctx.time;
    if (a.kind === 'thistlehog' && a.n > 0) {
      // Up to six loose quills fanned round the coat, the inner three first.
      const n = Math.min(6, a.n);
      for (let k = 0; k < n; k++) {
        const side = k === 0 ? 0 : k % 2 === 1 ? -1 : 1, ring = Math.ceil(k / 2);
        by[ACROSS] = side * ring * 3.2 * px; by[UP] = head * 0.86 - ring * 1.6 * px; by[SIZE] = 6 * px;
        beside(QUILL0 + (side < 0 ? 0 : side > 0 ? 2 : 1));
      }
    }
    if (a.kind === 'gearling') {
      const key = a.n ? 0 : a.mood === 'go' ? Math.floor(time * 6) % 3 : a.m >= 3 ? 1 : 2;
      by[ACROSS] = 2 * px; by[UP] = head * 0.62; by[SIZE] = 6 * px;
      beside(KEY0 + key);
    }
    if (a.kind === 'rootsnare') {
      const tx = b.grid.x0 + a.x + 0.5, tz = b.grid.z0 + a.z + 0.5;
      for (let k = 0; k < Math.min(3, a.marks.length); k++) {
        const v = a.marks[k];
        const dx = b.colX(v) + 0.5 - tx, dz = b.colZ(v) + 0.5 - tz;
        const across = camAxes[0] * dx + camAxes[2] * dz;
        mark[MX] = by[BX] + dx * 0.5; mark[MY] = by[BY] + 0.12; mark[MZ] = by[BZ] + dz * 0.5; mark[MW] = mark[MH] = 0.6;
        plain();
        put(VINE0 + (across < -0.3 ? 0 : across > 0.3 ? 2 : 1), false);
      }
    }
  }

  function moodMark(a: Actor, n: number) {
    const head = by[HEAD];
    if (a.mood === 'startled') {
      by[ACROSS] = 0; by[UP] = head + 0.25; by[SIZE] = 0.5;
      beside(overhead(STARTLE));
    }
    if (a.mood === 'give') {
      by[ACROSS] = -0.3; by[UP] = head * 0.4; by[SIZE] = 0.45;
      beside(overhead(PUFF));
    }
    if (n >= 0) {
      const phase = a.id + 1;
      const frog = a.kind === 'frog' && n !== TAKE;
      const above = frog ? head * .55 + .18 : head + .42;
      by[ACROSS] = n === TAKE ? .22 : frog ? .49 : .4; by[UP] = above; by[SIZE] = BUBBLE_SIZE;
      if (n === TAKE && a.kind === 'mossling') {
        beside(overhead(BLOCKED_TUFT), phase);
        return;
      }
      beside(overhead(n === TAKE ? HAND : BUBBLE), phase);
      if (n === TAKE) {
        const good = OWN_GOOD[a.kind];
        if (good) {
          by[ACROSS] += BUBBLE_SIZE * 0.43;
          by[UP] = head + 0.21; by[SIZE] = BUBBLE_SIZE * 0.50;
          beside(overhead(cellOf(good)), phase);
        }
      } else {
        const picture = NEEDS[n] === 'food' ? foodPictures[a.kind] ?? NEED0 + n : NEED0 + n;
        by[UP] = above + .05; by[SIZE] = BUBBLE_SIZE * .62;
        beside(overhead(picture), phase);
      }
    }
  }

  function drawGoods(b: Board) {
    const { s, land } = b.run;
    const { x: meX, z: meZ } = view.playerPosition;
    const reach = q.farmlandReach + 2, time = view.ctx.time, ease = kept[EASE];
    // Loose goods: tumbling while they roll, bobbing while they float, popping out with a puff when new.
    const fresh = goodsBoard !== b;
    if (fresh) {
      goodSeen.fill(-1);
      occupied = new Uint8Array(b.grid.size);
    } else occupied.fill(0);
    for (let k = 0; k < s.goods.length; k++) if (s.goods[k].at >= 0) occupied[s.goods[k].at] = 1;
    goodsBoard = b;
    for (let gi = 0; gi < s.goods.length; gi++) {
      const g = s.goods[gi];
      if (g.at < 0) continue;
      const gx = b.colX(g.at) + 0.5, gz = b.colZ(g.at) + 0.5;
      if (Math.abs(gx - meX) > reach || Math.abs(gz - meZ) > reach) continue;
      const slot = g.id & (GOOD_SLOTS - 1);
      if (goodSeen[slot] !== g.id) {
        goodSeen[slot] = g.id;
        goodBorn[slot] = fresh ? -Infinity : time;
        goodX[slot] = gx;
        goodZ[slot] = gz;
      } else {
        goodX[slot] += (gx - goodX[slot]) * ease * 0.4;
        goodZ[slot] += (gz - goodZ[slot]) * ease * 0.4;
      }
      const t = s.tiles[g.at];
      const floating = land.water[g.at] !== 0;
      const next = land.flow[g.at];
      const queued = floating && next >= 0 && occupied[next] !== 0;
      const x = goodX[slot] + (queued ? (b.colX(next) - b.colX(g.at)) * 0.3 : 0);
      const z = goodZ[slot] + (queued ? (b.colZ(next) - b.colZ(g.at)) * 0.3 : 0);
      const age = time - goodBorn[slot];
      const pop = age < POP ? 1 - age / POP : 0;
      let ground = t.h + 1;
      if (!floating && t.surface === 'grass') {
        // A good at rest lies on its tile's middle, read from the cache; one still sliding there asks the land.
        const drawn = Math.abs(x - gx) + Math.abs(z - gz) < 0.02 ? groundOf(b, g.at)[g.at * 5 + 4] : view.groundAt(x, z);
        if (Math.abs(drawn - ground) <= 0.75) ground = drawn;
      }
      const y = (floating ? t.h + 0.88 + 0.05 * Math.sin(time * 3 + g.id) : ground) + (pop > 0 ? 0.3 * pop * Math.abs(Math.sin(age * 10)) : 0);
      if (g.held) {
        // A Rootsnare grips what it grabbed at its foot.
        for (let k = 0; k < s.actors.length; k++) {
          const a = s.actors[k];
          if (a.id !== g.held || a.at < 0) continue;
          const slotA = a.id & (SLOTS - 1);
          creatureFeet(b, a, actorFor[slotA] === a.id ? actorOf[slotA] : null);
          by[BX] = feet.x; by[BY] = feet.y; by[BZ] = feet.z;
          by[ACROSS] = 0.3; by[UP] = 0.2; by[SIZE] = 0.4;
          beside(cellOf(g.item));
        }
        continue;
      }
      mark[MX] = x; mark[MY] = (floating ? t.h + 0.9 : ground) + 0.02; mark[MZ] = z;
      mark[MW] = 0.55; mark[MH] = 0.38; mark[MA] = floating ? 0.4 : 0.9; mark[MT] = 0;
      put(BLOB, true);
      mark[MX] = x + camAxes[3] * 0.26; mark[MY] = y + 0.26; mark[MZ] = z + camAxes[5] * 0.26;
      mark[MW] = mark[MH] = 0.5; mark[MA] = 1;
      mark[MT] = g.rolling ? time * 6 : floating ? 0.18 * Math.sin(time * 2 + g.id) : 0;
      put(cellOf(g.item), false);
      if (g.count > 1) {
        mark[MX] = x + camAxes[0] * 0.12 + camAxes[3] * 0.3; mark[MY] = y + 0.34; mark[MZ] = z + camAxes[2] * 0.12 + camAxes[5] * 0.3;
        mark[MW] = mark[MH] = 0.42; mark[MA] = 0.9; mark[MT] = 0;
        put(cellOf(g.item), false);
      }
      if (pop > 0) {
        by[BX] = x; by[BY] = y; by[BZ] = z; by[ACROSS] = -0.3; by[UP] = 0.3; by[SIZE] = 0.25 + 0.3 * pop;
        beside(overhead(PUFF));
      }
    }

  }

  function drawRingsAndLesson(b: Board) {
    const { s } = b.run, time = view.ctx.time;
    // A ring for each sound, grown from the source to its true radius in 0.4 s.
    for (let k = 0; k < SOUNDS; k++) {
      const age = time - soundAt[k];
      if (!(age >= 0 && age < RING_GROW + RING_FADE)) continue;
      const grow = Math.min(1, age / RING_GROW);
      mark[MX] = soundX[k]; mark[MY] = soundY[k] + 0.08; mark[MZ] = soundZ[k];
      mark[MW] = mark[MH] = 2 * soundR[k] * grow;
      mark[MA] = age < RING_GROW ? 1 : 1 - (age - RING_GROW) / RING_FADE;
      mark[MT] = 0;
      put(RING, true);
    }

    // The Mossling lesson's two digs, outlined in gold while the step is open and the tile not yet dug.
    if (lessonOpen()) {
      const digs = FARM_PLAN.lesson.dig;
      for (let k = 0; k < digs.length; k++) {
        const i = b.index(digs[k][0], digs[k][1]);
        if (i < 0 || s.tiles[i].surface === 'ditch') continue;
        const top = s.tiles[i].h + 1, g = groundOf(b, i)[i * 5 + 4];
        mark[MX] = digs[k][0] + 0.5; mark[MY] = (Math.abs(g - top) <= 0.75 ? g : top) + 0.06; mark[MZ] = digs[k][1] + 0.5;
        mark[MW] = mark[MH] = 1; mark[MA] = 0.7 + 0.3 * Math.sin(time * 3); mark[MT] = 0;
        put(OUTLINE, true);
      }
    }

  }

  function drawLens(b: Board) {
    const { s } = b.run, time = view.ctx.time;
    const { x: meX, z: meZ } = view.playerPosition;
    // The lens: the hero's aimed tile, or the one they stand on.
    const open = !book.menuOpen && !book.covered && !game.player.busy;
    if (touchId >= 0 && (!open || view.paused || view.keys.primary || sys.build?.active)) endTouch();
    const reading = touchHeld || lensHeld;
    show(lensKey, SHOWN_KEY, open && !reading && b.index(Math.floor(meX), Math.floor(meZ)) >= 0);
    let lensOn = false;
    if (reading && open) {
      const i = tileUnderLens(b);
      if (i >= 0) {
        const top = s.tiles[i].h + 1, g = groundOf(b, i)[i * 5 + 4];
        const cx = b.colX(i) + 0.5, cz = b.colZ(i) + 0.5;
        mark[MX] = cx; mark[MY] = (Math.abs(g - top) <= 0.75 ? g : top) + 0.07; mark[MZ] = cz;
        mark[MW] = mark[MH] = 1.04; plain();
        put(OUTLINE, true);
        const lensRead = kept[LENS_READ];
        if (i !== lensTile || lensBoard !== b || time - lensRead > 0.25 || time < lensRead) {
          lensTile = i;
          lensBoard = b;
          kept[LENS_READ] = time;
          readLens(b, i);
        }
        if (radius > 0 && pullAt >= 0) {
          mark[MX] = b.colX(pullAt) + 0.5; mark[MY] = s.tiles[pullAt].h + 1.08; mark[MZ] = b.colZ(pullAt) + 0.5;
          mark[MW] = mark[MH] = radius * 2; mark[MA] = 0.85; mark[MT] = 0;
          put(RING, true);
        }
        const on = view.project(cx, top + 1.4, cz, point);
        if (on) {
          lensOn = true;
          show(lens, SHOWN_LENS, true);
          const x = Math.round(Math.max(8, Math.min(view.root.clientWidth - lens.offsetWidth - 8, on.x - lens.offsetWidth / 2)));
          const y = Math.round(Math.max(8, Math.min(view.root.clientHeight - lens.offsetHeight - 8, on.y - lens.offsetHeight - 18)));
          if (x !== lensX || y !== lensY) {
            lensX = x; lensY = y;
            lens.style.transform = `translate(${lensX}px, ${lensY}px)`;
          }
        }
      }
    }
    if (!lensOn) show(lens, SHOWN_LENS, false);

  }

  // ------------------------------------------------------------------------------------------------ each frame
  kept[WAS_TIME] = view.ctx.time;
  view.onFrame((dt) => {
    relevel();
    const time = view.ctx.time;
    const b = view.started ? landOf(game)?.board() ?? null : null;
    const me = view.playerPosition;
    const meX = me.x, meZ = me.z;
    // Drawn while the hero is on the land or within reach of its edge.
    const inside = !!b && Math.abs(meX - (b.grid.x0 + b.grid.width / 2)) < b.grid.width / 2 + q.farmlandReach
      && Math.abs(meZ - (b.grid.z0 + b.grid.depth / 2)) < b.grid.depth / 2 + q.farmlandReach;
    group.visible = !!b && inside;
    if (!b || !inside) {
      show(lensKey, SHOWN_KEY, false);
      show(lens, SHOWN_LENS, false);
      return;
    }
    field.update(dt, view.ctx);
    // The night tint moves with the time of day; it is worked out again only when the day has moved a little.
    const day = game.clock.timeOfDay;
    if (!(Math.abs(day - kept[DAY]) < 1 / 2048)) {
      kept[DAY] = day;
      const night = darkness(day);
      if (night !== kept[NIGHT]) {
        kept[NIGHT] = night;
        decalMaterial.uniforms.night.value = night * 0.5;
        (marks.mesh.material as THREE.ShaderMaterial).uniforms.night.value = night * 0.6;
      }
    }

    // The ground, a few times a second or when the hero has walked a few tiles.
    if (time - kept[DECALS_AT] >= q.farmlandRefresh || Math.abs(meX - kept[DECALS_X]) + Math.abs(meZ - kept[DECALS_Z]) > 3
      || time < kept[DECALS_AT] || kept[DECALS_X] !== kept[DECALS_X]) {
      kept[DECALS_AT] = time;
      kept[DECALS_X] = meX;
      kept[DECALS_Z] = meZ;
      decalCount = 0;
      const fx = Math.floor(meX), fz = Math.floor(meZ);
      field.refresh(b.grid, b.run.s.tiles, b.run.land, fx, fz, q.farmlandReach);
      drawLampPools(b, fx, fz);
      drawPlants(b, fx, fz);
      commitQuads();
    }

    const cam = view.ctx.camera;
    right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    camAxes[0] = right.x; camAxes[1] = right.y; camAxes[2] = right.z;
    camAxes[3] = up.x; camAxes[4] = up.y; camAxes[5] = up.z;
    markTime.value = time;
    markCount = 0;
    kept[EASE] = 1 - Math.exp(-GLIDE * Math.max(0, dt));
    if (time < kept[WAS_TIME]) soundAt.fill(-Infinity);
    kept[WAS_TIME] = time;

    drawSprings(b);
    drawCreatures(b);
    drawGoods(b);
    drawRingsAndLesson(b);
    drawLens(b);
    marks.mesh.geometry.instanceCount = markCount;
    marks.mesh.visible = markCount > 0;
    if (markCount) marks.buffer.needsUpdate = true;
  });
}
