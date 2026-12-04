// The land's plain view (docs/round-nov29/farming-campaign.md 5.4 S6, farming-design.md section 6): what the
// farms system's board holds, drawn flat and readable so the new farming plays. Astra's slice S8 makes it good.
//
// - The ground: damp soil and grass as a dark stain that runs a little past its tile, damp stone dark, moss green as
//   it grows, churned soil and stubble, and a lamp's warm pool where its light reaches at night. One mesh, rebuilt a
//   few times a second from the board, with each corner on the drawn ground.
// - Marks on the land: loose goods as their icons on a blob shadow, tumbling while they roll and bobbing while they
//   float; one ring for each sound, grown to its true radius in 0.4 s; the body meters (the Gearling's key, the
//   Thistlehog's quills, the Rootsnare's vines); the gold outline of the Mossling lesson's two digs; the lens's tile.
// - Cues over everything: the one need a creature lacks in a bubble while it seeks, its own good with a hand while it
//   is blocked, the startle and the give puff.
// - Creatures stand in their state's pose: on each sim step the board's game actors are switched to the farm pose
//   sheet for every state but Go, which walks on the base sheet.
// - The lens: hold X over a tile to read its water, light, surface and flow, and what a creature on it lacks.
//
// The board is read straight from the farms system's arrays (farming-campaign.md 1.5): nothing here makes an object
// per frame. Reach, caps and the ground's refresh come from src/content/quality.ts.
import * as THREE from 'three';
import { emptyHit } from '../../features/world/index.ts';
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
import { BEE, BURROWER, FOX, FROG, GEARLING, LANTERNFLY, LIGHT, MOSS, ROOTSNARE, THISTLEHOG, steps } from '../farming-lab/numbers.sim.ts';
import { wheelTurns } from '../farming-lab/parts.sim.ts';
import { ITEMS, type Actor, type Item, type Species } from '../farming-lab/state.sim.ts';
import { touchDevice } from '../shell/keys.ts';
import { spriteHeight } from '../shell/art.ts';
import type { GameView, ScreenPoint } from '../shell/view.ts';
import { bookOf } from '../uiview/book.ts';
import { addStyle } from '../uiview/theme.ts';

// ------------------------------------------------------------------------------------------------- the atlas
// One canvas of 16 by 16 cells of 32 pixels: painted cues and decals first, goods icons from GOODS on.
const CELLS = 16, SIDE = 32;
const BLOB = 0, RING = 1, OUTLINE = 2, BUBBLE = 3, NEED0 = 4, HAND = 11, STARTLE = 12, PUFF = 13, KEY0 = 14, QUILL0 = 17, VINE0 = 20;
const DAMP = 23, DAMP_GRASS = 24, STONE_DAMP = 25, MOSS_CELL = 26, CHURNED = 27, STUBBLE = 28, POOL = 29;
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
/** The stain of damp ground runs this far past its tile on each side. */
const SPREAD = 1 / 6;
/** Above the drawn ground, so the decals never fight with it. */
const LIFT = 0.03;
/** How the board's moss steps read as 0 to 1. */
const MOSS_FULL = steps(MOSS.grow);
/** Sim steps between two readings of what each creature lacks. */
const BUBBLE_EVERY = 10;
/** How far round a creature its need is looked for, in tiles. */
const NEED_REACH = 14;
const SLOTS = 4096, GOOD_SLOTS = 1024, SOUNDS = 32;
/** The sprite layer's glide toward the actor's position, so the marks stay on the drawn body. */
const GLIDE = 24, SNAP = 3;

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
attribute float cell;
attribute float alpha;
varying vec2 vAt;
varying float vAlpha;
varying float vLit;
void main() {
  // Negative cell numbers mark overhead cues in the same draw as the goods.
  float tile = cell < 0.0 ? -cell - 1.0 : cell;
  vLit = step(0.0, cell);
  vAt = (vec2(mod(tile, ${CELLS}.0), ${CELLS - 1}.0 - floor(tile / ${CELLS}.0)) + uv) / ${CELLS}.0;
  vAlpha = alpha;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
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

interface Layer {
  mesh: THREE.InstancedMesh;
  cell: THREE.InstancedBufferAttribute;
  alpha: THREE.InstancedBufferAttribute;
  limit: number;
}

export function install(view: GameView): void {
  const { game, scene } = view;
  const sys = game.systems as Partial<Systems>;
  const book = bookOf(view);
  const group = new THREE.Group();
  group.name = 'farmland';
  scene.add(group);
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
  /** A soft blot of colour that fades to its cell's edge, with flecks of a second colour. */
  function blot(cell: number, inner: string, outer: string, fleck: string | null, seed: number) {
    const x = cellX(cell), y = cellY(cell);
    const g = pen2d.createRadialGradient(x + 16, y + 16, 2, x + 16, y + 16, 16);
    g.addColorStop(0, inner);
    g.addColorStop(0.7, inner);
    g.addColorStop(1, outer);
    pen2d.fillStyle = g;
    pen2d.fillRect(x, y, SIDE, SIDE);
    if (!fleck) return;
    pen2d.fillStyle = fleck;
    let s = seed;
    for (let k = 0; k < 9; k++) {
      s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
      const fx = 6 + (s % 20);
      s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
      const fy = 6 + (s % 20);
      pen2d.fillRect(x + fx, y + fy, 2, 2);
    }
  }
  /**
   * A stain that fills its cell and fades over the last quarter to each edge, so the quads of side-by-side damp
   * tiles, which overlap by that much, join into one band. Flecks of a second colour on top.
   */
  function stain(cell: number, rgb: readonly [number, number, number], alpha: number, fleck: readonly [number, number, number] | null, seed: number) {
    const img = pen2d.createImageData(SIDE, SIDE);
    const fade = SIDE / 4;
    let s = seed;
    for (let y = 0; y < SIDE; y++)
      for (let x = 0; x < SIDE; x++) {
        const edge = Math.min(x + 0.5, y + 0.5, SIDE - x - 0.5, SIDE - y - 0.5);
        s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
        const grain = 0.9 + 0.2 * ((s >> 8) % 100) / 100;
        const k = (y * SIDE + x) * 4;
        img.data[k] = rgb[0]; img.data[k + 1] = rgb[1]; img.data[k + 2] = rgb[2];
        img.data[k + 3] = Math.round(255 * Math.min(1, alpha * grain) * Math.min(1, edge / fade));
        if (fleck && edge > fade && (s >> 4) % 23 === 0) {
          img.data[k] = fleck[0]; img.data[k + 1] = fleck[1]; img.data[k + 2] = fleck[2]; img.data[k + 3] = 230;
        }
      }
    pen2d.putImageData(img, cellX(cell), cellY(cell));
  }
  function paintAtlas() {
    pen2d.clearRect(0, 0, canvas.width, canvas.height);
    // A blob shadow.
    blot(BLOB, 'rgba(14,16,12,0.55)', 'rgba(14,16,12,0)', null, 0);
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
    blit('farm-take', HAND);
    blit('farm-startle', STARTLE);
    blit('farm-give-puff', PUFF);
    ['farm-key-upright', 'farm-key-diagonal', 'farm-key-sideways'].forEach((n, k) => blit(n, KEY0 + k));
    ['farm-quill-left', 'farm-quill-up', 'farm-quill-right'].forEach((n, k) => blit(n, QUILL0 + k));
    ['farm-vine-left', 'farm-vine-back', 'farm-vine-right'].forEach((n, k) => blit(n, VINE0 + k));
    // Ground states. Damp soil dark brown with bright flecks; damp grass a darker green-brown; damp stone dark and
    // glossy; moss green; churned soil in rough clods; stubble short pale stalks; a lamp's pool warm.
    stain(DAMP, [44, 30, 18], 0.78, [150, 190, 220], 7);
    stain(DAMP_GRASS, [22, 38, 24], 0.42, null, 3);
    x = cellX(STONE_DAMP); y = cellY(STONE_DAMP);
    pen2d.fillStyle = 'rgba(38,44,52,0.62)';
    pen2d.fillRect(x + 2, y + 2, SIDE - 4, SIDE - 4);
    pen2d.fillStyle = 'rgba(200,226,255,0.55)';
    pen2d.fillRect(x + 7, y + 8, 9, 2);
    pen2d.fillRect(x + 18, y + 19, 6, 2);
    x = cellX(MOSS_CELL); y = cellY(MOSS_CELL);
    let s = 91;
    for (let k = 0; k < 44; k++) {
      s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
      const mx = 3 + (s % 24);
      s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
      const my = 3 + (s % 24);
      pen2d.fillStyle = k % 3 === 0 ? '#9fd05a' : k % 3 === 1 ? '#5f9a3a' : '#3f7a2c';
      pen2d.fillRect(x + mx, y + my, 5, 4);
    }
    x = cellX(CHURNED); y = cellY(CHURNED);
    pen2d.fillStyle = 'rgba(52,34,20,0.85)';
    pen2d.fillRect(x + 2, y + 2, SIDE - 4, SIDE - 4);
    s = 33;
    for (let k = 0; k < 14; k++) {
      s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
      const cx = 3 + (s % 23);
      s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
      const cz = 3 + (s % 23);
      pen2d.fillStyle = '#7a5434';
      pen2d.fillRect(x + cx, y + cz, 5, 3);
      pen2d.fillStyle = '#26160c';
      pen2d.fillRect(x + cx, y + cz + 3, 5, 1);
    }
    x = cellX(STUBBLE); y = cellY(STUBBLE);
    for (let row = 0; row < 4; row++)
      for (let k = 0; k < 6; k++) {
        const sx = x + 3 + k * 5 + (row % 2) * 2, sy = y + 4 + row * 7;
        pen2d.fillStyle = '#e8d49a';
        pen2d.fillRect(sx, sy, 2, 4);
        pen2d.fillStyle = '#8f7a44';
        pen2d.fillRect(sx, sy + 4, 2, 1);
      }
    blot(POOL, 'rgba(255,196,96,0.55)', 'rgba(255,196,96,0.08)', null, 0);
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
    thistlehog: THISTLE_PIC, bee: FLOWER_PIC, fox: cellOf('berry'), burrower: cellOf('carrot'), gearling: WHEEL_PIC,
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
  const plane = new THREE.PlaneGeometry(1, 1);
  function layer(limit: number): Layer {
    const geometry = plane.clone();
    const cell = new THREE.InstancedBufferAttribute(new Float32Array(limit), 1);
    const alpha = new THREE.InstancedBufferAttribute(new Float32Array(limit), 1);
    cell.setUsage(THREE.DynamicDrawUsage);
    alpha.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('cell', cell);
    geometry.setAttribute('alpha', alpha);
    const mesh = new THREE.InstancedMesh(geometry, makeMaterial(VERTEX_MARK), limit);
    mesh.name = 'farmland-marks';
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.renderOrder = 14;
    group.add(mesh);
    return { mesh, cell, alpha, limit };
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
  const decalGeometry = new THREE.BufferGeometry();
  const decals = new THREE.Mesh(decalGeometry, decalMaterial);
  decals.name = 'farmland-ground';
  decals.frustumCulled = false;
  decals.renderOrder = 2;
  group.add(decals);
  function sizeDecals(reach: number) {
    const cap = 5 * (2 * reach + 1) ** 2; // Up to three soil layers and two plant cards per tile.
    if (cap === decalCap) return;
    decalCap = cap;
    decalPos = new Float32Array(cap * 12);
    decalUv = new Float32Array(cap * 8);
    decalOpacity = new Float32Array(cap * 4);
    const index = new Uint32Array(cap * 6);
    for (let k = 0; k < cap; k++) index.set([k * 4, k * 4 + 2, k * 4 + 1, k * 4 + 1, k * 4 + 2, k * 4 + 3], k * 6);
    decalGeometry.setIndex(new THREE.BufferAttribute(index, 1));
    decalGeometry.setAttribute('position', new THREE.BufferAttribute(decalPos, 3).setUsage(THREE.DynamicDrawUsage));
    decalGeometry.setAttribute('uv', new THREE.BufferAttribute(decalUv, 2).setUsage(THREE.DynamicDrawUsage));
    decalGeometry.setAttribute('opacity', new THREE.BufferAttribute(decalOpacity, 1).setUsage(THREE.DynamicDrawUsage));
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
    marks.mesh.dispose();
    marks = layer(q.farmlandMarks);
    sizeDecals(q.farmlandReach);
    decalsAt = -Infinity;
  }

  // ------------------------------------------------------------------------------------------------ the ground
  /** Where the drawn ground is at a corner, near a column whose block top is `top`. */
  const groundNear = (x: number, z: number, top: number): number => {
    const g = view.groundAt(x, z);
    return g === g && Math.abs(g - top) <= 0.75 ? g : top;
  };
  let decalCount = 0;
  function quad(cell: number, x0: number, z0: number, size: number, top: number, smooth: boolean, alpha: number, tileU = 0, tileV = 0, tiles = 1) {
    if (decalCount >= decalCap) return;
    const k = decalCount++;
    const x1 = x0 + size, z1 = z0 + size;
    const p = k * 12;
    decalPos[p] = x0; decalPos[p + 2] = z0;
    decalPos[p + 3] = x1; decalPos[p + 5] = z0;
    decalPos[p + 6] = x0; decalPos[p + 8] = z1;
    decalPos[p + 9] = x1; decalPos[p + 11] = z1;
    decalPos[p + 1] = (smooth ? groundNear(x0, z0, top) : top) + LIFT;
    decalPos[p + 4] = (smooth ? groundNear(x1, z0, top) : top) + LIFT;
    decalPos[p + 7] = (smooth ? groundNear(x0, z1, top) : top) + LIFT;
    decalPos[p + 10] = (smooth ? groundNear(x1, z1, top) : top) + LIFT;
    quadInk(k, cell, alpha, tileU, tileV, tiles);
  }
  function quadInk(k: number, cell: number, alpha: number, tileU = 0, tileV = 0, tiles = 1) {
    const span = (SIDE - 1) / tiles;
    const u0 = (cellX(cell) + 0.5 + tileU * span) / canvas.width, u1 = u0 + span / canvas.width;
    const v0 = 1 - (cellY(cell) + SIDE - 0.5 - tileV * span) / canvas.height, v1 = v0 + span / canvas.height;
    const u = k * 8;
    decalUv[u] = u0; decalUv[u + 1] = v1;
    decalUv[u + 2] = u1; decalUv[u + 3] = v1;
    decalUv[u + 4] = u0; decalUv[u + 5] = v0;
    decalUv[u + 6] = u1; decalUv[u + 7] = v0;
    decalOpacity.fill(alpha, k * 4, k * 4 + 4);
  }
  let decalsAt = -Infinity, decalsX = NaN, decalsZ = NaN;
  function drawGround(b: Board, cx: number, cz: number) {
    const { s, land } = b.run;
    const { width, depth, x0, z0 } = b.grid;
    const reach = q.farmlandReach;
    const tx0 = Math.max(0, Math.floor(cx) - x0 - reach), tx1 = Math.min(width - 1, Math.floor(cx) - x0 + reach);
    const tz0 = Math.max(0, Math.floor(cz) - z0 - reach), tz1 = Math.min(depth - 1, Math.floor(cz) - z0 + reach);
    for (let tz = tz0; tz <= tz1; tz++)
      for (let tx = tx0; tx <= tx1; tx++) {
        const i = tz * width + tx;
        const t = s.tiles[i];
        const wx = x0 + tx, wz = z0 + tz, top = t.h + 1;
        const damp = land.damp[i] === 1 && land.water[i] === 0;
        if (t.surface === 'soil') {
          if (damp) quad(DAMP, wx - SPREAD, wz - SPREAD, 1 + SPREAD * 2, top, false, 1);
          if (t.soil === 'churned') quad(CHURNED, wx, wz, 1, top, false, 1);
          else if (t.soil === 'stubble') quad(STUBBLE, wx, wz, 1, top, false, 1);
        } else if (t.surface === 'grass') {
          if (damp) quad(DAMP_GRASS, wx - SPREAD, wz - SPREAD, 1 + SPREAD * 2, top, true, 1);
        } else if (t.surface === 'stone') {
          if (damp) quad(STONE_DAMP, wx, wz, 1, top, true, 1);
          const moss = hasMoss(t) ? 1 : Math.min(1, t.moss / MOSS_FULL);
          if (moss > 0) quad(MOSS_CELL, wx + 0.04, wz + 0.04, 0.92, top, true, 0.25 + 0.75 * moss);
        }
        if (land.light[i] === LIGHT_LAMP && !land.water[i]) {
          // Each lit tile samples its part of one pool centred on the closest lamp.
          let closest = -1, distance = Infinity;
          for (const lamp of land.lamps) {
            const dx = wx - b.colX(lamp), dz = wz - b.colZ(lamp);
            if (Math.max(Math.abs(dx), Math.abs(dz)) > LIGHT.lampRadius) continue;
            const d = dx * dx + dz * dz;
            if (d < distance) { closest = lamp; distance = d; }
          }
          if (closest >= 0) quad(POOL, wx, wz, 1, top, t.surface === 'grass', 1,
            wx - b.colX(closest) + LIGHT.lampRadius, wz - b.colZ(closest) + LIGHT.lampRadius, 2 * LIGHT.lampRadius + 1);
        }
      }
  }

  /** Board plants share the decal buffer. When S8 supplies the ground the plant cards still stand on their tiles. */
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
          case 'reeds': cell = REEDS; height = 1.25; break;
          case 'hedge':
            if (t.surface === 'soil' || t.surface === 'ditch') continue; // Already in crops.all().
            cell = t.stage ? BERRIES : HEDGE; height = 1.2; break;
          default: continue;
        }
        const y = groundNear(x + 0.5, z + 0.5, t.h + 1);
        for (let side = 0; side < 2; side++) {
          if (decalCount === decalCap) return;
          const k = decalCount++, j = k * 12, za = z + (side ? 0.85 : 0.15), zb = z + (side ? 0.15 : 0.85);
          decalPos[j] = decalPos[j + 6] = x + 0.15;
          decalPos[j + 3] = decalPos[j + 9] = x + 0.85;
          decalPos[j + 2] = decalPos[j + 8] = za;
          decalPos[j + 5] = decalPos[j + 11] = zb;
          decalPos[j + 1] = decalPos[j + 4] = y + height;
          decalPos[j + 7] = decalPos[j + 10] = y;
          quadInk(k, cell, 1);
        }
      }
    }
  }
  function commitQuads() {
    decalGeometry.setDrawRange(0, decalCount * 6);
    for (const name of ['position', 'uv', 'opacity'] as const) {
      const attr = decalGeometry.getAttribute(name) as THREE.BufferAttribute;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, decalCount * (name === 'position' ? 12 : name === 'uv' ? 8 : 4));
      attr.needsUpdate = true;
    }
  }

  // ------------------------------------------------------------------------------------------------ marks
  const pen = new THREE.Object3D();
  const camQ = new THREE.Quaternion();
  const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const right = new THREE.Vector3(), up = new THREE.Vector3(), toward = new THREE.Vector3();
  const _turn = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1);
  function put(cell: number, x: number, y: number, z: number, w: number, h: number, alpha = 1, angle = 0, flat = false) {
    const { mesh } = marks;
    if (mesh.count >= marks.limit) return;
    pen.position.set(x, y, z);
    pen.quaternion.copy(flat ? flatQ : camQ);
    if (angle) pen.quaternion.multiply(_turn.setFromAxisAngle(_z, angle));
    pen.scale.set(w, h, 1);
    pen.updateMatrix();
    marks.cell.setX(mesh.count, cell);
    marks.alpha.setX(mesh.count, alpha);
    mesh.setMatrixAt(mesh.count++, pen.matrix);
  }
  /** A billboard whose centre lies `across` right and `lift` up on the screen from a point, nudged toward the camera. */
  function beside(cell: number, x: number, y: number, z: number, across: number, lift: number, size: number, mirror = false) {
    put(
      cell,
      x + right.x * across + up.x * lift + toward.x * 0.05,
      y + right.y * across + up.y * lift + toward.y * 0.05,
      z + right.z * across + up.z * lift + toward.z * 0.05,
      mirror ? -size : size, size,
    );
  }
  function begin(l: Layer) { l.mesh.count = 0; }
  function finish(l: Layer) {
    l.mesh.instanceMatrix.needsUpdate = true;
    l.cell.needsUpdate = true;
    l.alpha.needsUpdate = true;
    l.mesh.visible = l.mesh.count > 0;
  }

  // ------------------------------------------------------------------------------------------------ the creatures
  /** The game actor that draws each board actor, by its slot, and the board actor id it was found for. */
  const actorOf: (GameActor | null)[] = new Array(SLOTS).fill(null);
  const actorFor = new Int32Array(SLOTS).fill(-1);
  /** Each actor's base sheet, by slot, as the land first set it (or a fallback when that is not a sprite). */
  const baseOf: string[] = new Array(SLOTS).fill('');
  /** What each creature lacks now, by slot: -1 nothing, a NEEDS index, or TAKE. */
  const need = new Int8Array(SLOTS).fill(-1);
  /** Where its marks are drawn, gliding as the sprite layer glides. */
  const drawnX = new Float32Array(SLOTS), drawnZ = new Float32Array(SLOTS), drawnY = new Float32Array(SLOTS);
  const drawnFor = new Int32Array(SLOTS).fill(-1);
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

  function needOf(b: Board, a: Actor): number {
    if (a.kind === 'bramble' || a.kind === 'hobb' || a.kind === 'wren' || a.kind === 'dax') return -1;
    if (a.mood === 'blocked') return a.kind === 'gearling' ? NEEDS.indexOf('room') : a.kind === 'rootsnare' ? NEEDS.indexOf('shade') : TAKE;
    if (a.mood !== 'seek') return -1;
    const { s, land } = b.run;
    const { width } = b.grid;
    const near = (i: number) => Math.abs((i % width) - a.x) <= NEED_REACH && Math.abs(Math.floor(i / width) - a.z) <= NEED_REACH;
    switch (a.kind) {
      case 'mossling': {
        // A damp stone in shade it could use means another one holds it: it needs room.
        let damp = false;
        for (const i of land.busy) {
          if (s.tiles[i].surface !== 'stone' || !land.damp[i] || land.water[i] || !near(i)) continue;
          if (land.light[i] === LIGHT_NONE) return NEEDS.indexOf('room');
          damp = true;
        }
        return NEEDS.indexOf(damp ? 'shade' : 'water');
      }
      case 'thistlehog': case 'fox': case 'bee': return NEEDS.indexOf('food');
      case 'burrower':
        for (const i of land.busy) if (s.tiles[i].plant === 'carrot' && b.run.g.within(a.at, i, BURROWER.smell)) return NEEDS.indexOf('shade');
        return NEEDS.indexOf('food');
      case 'lanternfly': return NEEDS.indexOf('light');
      case 'frog':
        for (const i of land.wet) if (stillEnd(s.tiles, land, i) && near(i)) return NEEDS.indexOf('light');
        return NEEDS.indexOf('water');
      case 'gearling':
        for (const i of land.busy) if (b.run.g.within(a.at, i, GEARLING.hearWheel) && wheelTurns(b.run, i)) return -1;
        return NEEDS.indexOf('food');
      case 'rootsnare': return NEEDS.indexOf('sun');
      default: return -1;
    }
  }

  // The sounds of each step, kept with the moment they were heard so their rings grow.
  const soundX = new Float32Array(SOUNDS), soundZ = new Float32Array(SOUNDS), soundY = new Float32Array(SOUNDS);
  const soundR = new Float32Array(SOUNDS), soundAt = new Float64Array(SOUNDS).fill(-Infinity);
  let soundNext = 0;

  view.onSimStep(() => {
    const b = landOf(game)?.board();
    if (!b) return;
    simTicks++;
    const { s } = b.run;
    const fresh = simTicks % BUBBLE_EVERY === 0;
    for (const a of s.actors) {
      const slot = a.id & (SLOTS - 1);
      let actor = actorFor[slot] === a.id ? actorOf[slot] : null;
      if (!actor || game.actors.get(actor.id) !== actor) {
        actor = game.actors.get(`land:${a.kind}:${a.id}`) ?? null;
        actorOf[slot] = actor;
        actorFor[slot] = a.id;
        baseOf[slot] = actor ? (isSprite(actor.sprite) ? actor.sprite : BASE_SHEET[a.kind] ?? actor.sprite) : '';
        need[slot] = -1;
      }
      if (!actor || a.at < 0) continue;
      const farm = FARM_SHEET[a.kind];
      if (farm && a.mood !== 'go' && isSprite(farm)) {
        actor.sprite = farm;
        actor.anim = a.mood;
      } else {
        actor.sprite = baseOf[slot];
        if (a.mood === 'go') actor.anim = 'walk';
      }
      if (a.mood !== 'seek' && a.mood !== 'blocked') need[slot] = -1;
      else if (fresh || need[slot] < 0 || a.mood === 'blocked') need[slot] = needOf(b, a);
    }
    for (const snd of s.sounds) {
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
  let lensHeld = false, lensX = NaN, lensY = NaN;
  let lensTile = -1, lensRead = -Infinity, lensBoard: Board | null = null;
  const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyX' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    lensHeld = true;
    lensRead = -Infinity;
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
    timer = window.setTimeout(() => { touchHeld = true; lensRead = -Infinity; }, 400);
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
  function check(label: string, met: boolean) {
    const node = checks[checkCount++];
    node.hidden = false;
    node.className = met ? 'is-yes' : 'is-no';
    write(node, (met ? '✓ ' : '✗ ') + label);
  }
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
        for (const i of land.busy)
          if (g.within(origin, i, radius) && s.tiles[i].plant === plant && s.tiles[i].stage > 0) { ripe = true; break; }
        check(plant === 'hedge' ? 'Ripe berries' : plant === 'carrot' ? 'Carrot' : 'Thistles', ripe);
        if (a.kind === 'burrower') check('Soft, dark ground', comeUpOn(s.tiles, land, site));
        if (a.kind === 'fox') check('Den', s.tiles[a.home].part === 'den');
        break;
      }
      case 'gearling': {
        let turns = false;
        for (const i of land.busy) if (g.within(origin, i, radius) && wheelTurns(b.run, i)) { turns = true; break; }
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
        for (const i of land.lamps) if (g.within(pullAt, i, radius) && !a.marks.includes(i)) { lamp = true; break; }
        check('Night', land.night);
        check('Lit lamp', lamp);
        break;
      }
      case 'frog': {
        check('Still water', stillEnd(s.tiles, land, a.home));
        let fly = false;
        for (const other of s.actors) if (other.kind === 'lanternfly' && other.at >= 0 && g.within(origin, other.at, radius)) { fly = true; break; }
        check('Fly in reach', fly);
        break;
      }
      case 'rootsnare':
        check('Sun to grow', land.light[a.at] === LIGHT_SUN);
        check('Damp for faster growth', !!land.damp[a.at]);
        break;
      case 'bramble': case 'wren': {
        let posts = 0;
        for (const i of land.busy) if (s.tiles[i].part === 'post') posts++;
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
    for (const a of b.run.s.actors) {
      const slot = a.id & (SLOTS - 1), actor = actorOf[slot];
      if (a.at < 0 || drawnFor[slot] !== a.id || !actor) continue;
      const x = drawnX[slot], y = drawnY[slot], z = drawnZ[slot];
      if (!view.project(x, y, z, point) || !view.project(x, y + heightOf(actor.sprite), z, other)) continue;
      const h = Math.max(4, point.y - other.y);
      if (py < other.y || py > point.y || Math.abs(px - point.x) > h * 0.42) continue;
      const distance = Math.hypot(px - point.x, py - (point.y - h / 2));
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
    if (flow >= 0 && view.project(b.colX(i) + 0.5, t.h + 1, b.colZ(i) + 0.5, point)
      && view.project(b.colX(flow) + 0.5, t.h + 1, b.colZ(flow) + 0.5, other))
      cells[3].picture.style.rotate = Math.atan2(other.y - point.y, other.x - point.x) + 'rad';
    else cells[3].picture.style.rotate = '';
    let title: string = t.part !== 'none' ? t.part : t.plant !== 'none' ? t.plant : 'The land';
    checkCount = 0;
    radius = 0;
    for (const a of s.actors) if (a.at === i) {
      title = a.kind + ' · ' + a.mood;
      readCreature(b, a);
      break;
    }
    write(heading, title[0].toUpperCase() + title.slice(1));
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

  // ------------------------------------------------------------------------------------------------ each frame
  let wasTime = view.ctx.time;
  view.onFrame((dt) => {
    relevel();
    const time = view.ctx.time;
    const b = view.started ? landOf(game)?.board() ?? null : null;
    const me = view.playerPosition;
    // Drawn while the hero is on the land or within reach of its edge.
    const inside = !!b && Math.abs(me.x - (b.grid.x0 + b.grid.width / 2)) < b.grid.width / 2 + q.farmlandReach
      && Math.abs(me.z - (b.grid.z0 + b.grid.depth / 2)) < b.grid.depth / 2 + q.farmlandReach;
    group.visible = !!b && inside;
    if (!b || !inside) {
      lensKey.style.display = 'none';
      lens.style.display = 'none';
      return;
    }
    const night = darkness(game.clock.timeOfDay);
    decalMaterial.uniforms.night.value = night * 0.5;
    (marks.mesh.material as THREE.ShaderMaterial).uniforms.night.value = night * 0.6;

    // The ground, a few times a second or when the hero has walked a few tiles.
    if (time - decalsAt >= q.farmlandRefresh || Math.abs(me.x - decalsX) + Math.abs(me.z - decalsZ) > 3 || time < decalsAt) {
      decalsAt = time;
      decalsX = me.x;
      decalsZ = me.z;
      decalCount = 0;
      drawGround(b, me.x, me.z);
      drawPlants(b, me.x, me.z);
      commitQuads();
    }

    const cam = view.ctx.camera;
    camQ.copy(cam.quaternion);
    right.set(1, 0, 0).applyQuaternion(camQ);
    up.set(0, 1, 0).applyQuaternion(camQ);
    toward.set(0, 0, 1).applyQuaternion(camQ);
    begin(marks);
    const { s, land } = b.run;
    const reach = q.farmlandReach + 2;
    const ease = 1 - Math.exp(-GLIDE * Math.max(0, dt));
    if (time < wasTime) soundAt.fill(-Infinity);
    wasTime = time;

    // Creatures: meters on the body, bubbles and marks over it.
    for (const a of s.actors) {
      if (a.at < 0) continue;
      const slot = a.id & (SLOTS - 1);
      const actor = actorFor[slot] === a.id ? actorOf[slot] : null;
      const tx = b.grid.x0 + a.x + 0.5, tz = b.grid.z0 + a.z + 0.5;
      if (Math.abs(tx - me.x) > reach || Math.abs(tz - me.z) > reach) continue;
      const ty = s.tiles[a.at].h + 1;
      const py = ty + view.liftOnLand(tx, ty, tz);
      if (drawnFor[slot] !== a.id || Math.abs(tx - drawnX[slot]) + Math.abs(tz - drawnZ[slot]) > SNAP) {
        drawnFor[slot] = a.id;
        drawnX[slot] = tx; drawnZ[slot] = tz; drawnY[slot] = py;
      } else {
        drawnX[slot] += (tx - drawnX[slot]) * ease;
        drawnZ[slot] += (tz - drawnZ[slot]) * ease;
        drawnY[slot] += (py - drawnY[slot]) * ease;
      }
      const ax = drawnX[slot], ay = drawnY[slot], az = drawnZ[slot];
      const head = actor ? heightOf(actor.sprite) : 0.7;
      const px = head / 20;
      if (a.kind === 'thistlehog' && a.n > 0) {
        // Up to six loose quills fanned round the coat, the inner three first.
        const n = Math.min(6, a.n);
        for (let k = 0; k < n; k++) {
          const side = k === 0 ? 0 : k % 2 === 1 ? -1 : 1, ring = Math.ceil(k / 2);
          beside(QUILL0 + (side < 0 ? 0 : side > 0 ? 2 : 1), ax, ay, az, side * ring * 3.2 * px, head * 0.86 - ring * 1.6 * px, 6 * px);
        }
      }
      if (a.kind === 'gearling') {
        const key = a.n ? 0 : a.mood === 'go' ? Math.floor(time * 6) % 3 : a.m >= 3 ? 1 : 2;
        beside(KEY0 + key, ax, ay, az, 2 * px, head * 0.62, 6 * px);
      }
      if (a.kind === 'rootsnare')
        for (let k = 0; k < Math.min(3, a.marks.length); k++) {
          const v = a.marks[k];
          const dx = b.colX(v) + 0.5 - tx, dz = b.colZ(v) + 0.5 - tz;
          const across = right.x * dx + right.z * dz;
          put(VINE0 + (across < -0.3 ? 0 : across > 0.3 ? 2 : 1), ax + dx * 0.5, ay + 0.12, az + dz * 0.5, 0.6, 0.6);
        }
      if (a.mood === 'startled') beside(overhead(STARTLE), ax, ay, az, 0, head + 0.25, 0.5);
      if (a.mood === 'give') beside(overhead(PUFF), ax, ay, az, -0.3, head * 0.4, 0.45);
      const n = need[slot];
      if (n >= 0) {
        const bob = 0.03 * Math.sin(time * 2.4 + a.id);
        if (n === TAKE) {
          const good = OWN_GOOD[a.kind];
          beside(overhead(BUBBLE), ax, ay, az, 0.4, head + 0.42 + bob, BUBBLE_SIZE);
          if (good) beside(overhead(cellOf(good)), ax, ay, az, 0.4, head + 0.47 + bob, BUBBLE_SIZE * 0.62);
          // The hand sits on the bubble's lower right corner, outside the good, so the two never read as one thing.
          beside(overhead(HAND), ax, ay, az, 0.4 + BUBBLE_SIZE * 0.48, head + 0.42 - BUBBLE_SIZE * 0.3 + bob, BUBBLE_SIZE * 0.42);
        } else {
          beside(overhead(BUBBLE), ax, ay, az, 0.4, head + 0.42 + bob, BUBBLE_SIZE);
          const picture = NEEDS[n] === 'food' ? foodPictures[a.kind] ?? NEED0 + n : NEED0 + n;
          beside(overhead(picture), ax, ay, az, 0.4, head + 0.47 + bob, BUBBLE_SIZE * 0.62);
        }
      }
    }

    // Loose goods: tumbling while they roll, bobbing while they float, popping out with a puff when new.
    const fresh = goodsBoard !== b;
    if (fresh) {
      goodSeen.fill(-1);
      occupied = new Uint8Array(b.grid.size);
    } else occupied.fill(0);
    for (const good of s.goods) if (good.at >= 0) occupied[good.at] = 1;
    goodsBoard = b;
    for (const g of s.goods) {
      if (g.at < 0) continue;
      const gx = b.colX(g.at) + 0.5, gz = b.colZ(g.at) + 0.5;
      if (Math.abs(gx - me.x) > reach || Math.abs(gz - me.z) > reach) continue;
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
      if (!floating && t.surface === 'grass') ground = groundNear(x, z, ground);
      const y = (floating ? t.h + 0.88 + 0.05 * Math.sin(time * 3 + g.id) : ground) + (pop > 0 ? 0.3 * pop * Math.abs(Math.sin(age * 10)) : 0);
      if (g.held) {
        // A Rootsnare grips what it grabbed at its foot.
        for (const a of s.actors)
          if (a.id === g.held && a.at >= 0) {
            const slotA = a.id & (SLOTS - 1);
            beside(cellOf(g.item), drawnX[slotA], drawnY[slotA], drawnZ[slotA], 0.3, 0.2, 0.4);
          }
        continue;
      }
      put(BLOB, x, (floating ? t.h + 0.9 : ground) + 0.02, z, 0.55, 0.38, floating ? 0.4 : 0.9, 0, true);
      put(cellOf(g.item), x + up.x * 0.26, y + 0.26, z + up.z * 0.26, 0.5, 0.5, 1, g.rolling ? time * 6 : floating ? 0.18 * Math.sin(time * 2 + g.id) : 0);
      if (g.count > 1) put(cellOf(g.item), x + right.x * 0.12 + up.x * 0.3, y + 0.34, z + right.z * 0.12 + up.z * 0.3, 0.42, 0.42, 0.9);
      if (pop > 0) beside(overhead(PUFF), x, y, z, -0.3, 0.3, 0.25 + 0.3 * pop);
    }

    // A ring for each sound, grown from the source to its true radius in 0.4 s.
    for (let k = 0; k < SOUNDS; k++) {
      const age = time - soundAt[k];
      if (!(age >= 0 && age < RING_GROW + RING_FADE)) continue;
      const grow = Math.min(1, age / RING_GROW);
      const size = 2 * soundR[k] * grow;
      const alpha = age < RING_GROW ? 1 : 1 - (age - RING_GROW) / RING_FADE;
      put(RING, soundX[k], soundY[k] + 0.08, soundZ[k], size, size, alpha, 0, true);
    }

    // The Mossling lesson's two digs, outlined in gold while the step is open and the tile not yet dug.
    if (lessonOpen()) {
      const pulse = 0.7 + 0.3 * Math.sin(time * 3);
      const digs = FARM_PLAN.lesson.dig;
      for (let k = 0; k < digs.length; k++) {
        const dx = digs[k][0], dz = digs[k][1];
        const i = b.index(dx, dz);
        if (i < 0 || s.tiles[i].surface === 'ditch') continue;
        const top = s.tiles[i].h + 1;
        put(OUTLINE, dx + 0.5, groundNear(dx + 0.5, dz + 0.5, top) + 0.06, dz + 0.5, 1, 1, pulse, 0, true);
      }
    }

    // The lens: the hero's aimed tile, or the one they stand on.
    const open = !book.menuOpen && !book.covered && !game.player.busy;
    if (touchId >= 0 && (!open || view.paused || view.keys.primary || sys.build?.active)) endTouch();
    const reading = touchHeld || lensHeld;
    lensKey.style.display = open && !reading && b.index(me.x, me.z) >= 0 ? '' : 'none';
    if (reading && open) {
      const i = tileUnderLens(b);
      if (i >= 0) {
        const top = s.tiles[i].h + 1;
        const cx = b.colX(i) + 0.5, cz = b.colZ(i) + 0.5;
        put(OUTLINE, cx, groundNear(cx, cz, top) + 0.07, cz, 1.04, 1.04, 1, 0, true);
        if (i !== lensTile || lensBoard !== b || time - lensRead > 0.25 || time < lensRead) {
          lensTile = i;
          lensBoard = b;
          lensRead = time;
          readLens(b, i);
        }
        if (radius > 0 && pullAt >= 0)
          put(RING, b.colX(pullAt) + 0.5, s.tiles[pullAt].h + 1.08, b.colZ(pullAt) + 0.5, radius * 2, radius * 2, 0.85, 0, true);
        const on = view.project(cx, top + 1.4, cz, point);
        if (on) {
          lens.style.display = '';
          const x = Math.max(8, Math.min(view.root.clientWidth - lens.offsetWidth - 8, on.x - lens.offsetWidth / 2));
          const y = Math.max(8, Math.min(view.root.clientHeight - lens.offsetHeight - 8, on.y - lens.offsetHeight - 18));
          if (Math.round(x) !== lensX || Math.round(y) !== lensY) {
            lensX = Math.round(x); lensY = Math.round(y);
            lens.style.transform = `translate(${lensX}px, ${lensY}px)`;
          }
        } else lens.style.display = 'none';
      } else lens.style.display = 'none';
    } else lens.style.display = 'none';

    finish(marks);
  });
}
