import * as THREE from 'three';
import { QUALITY } from '../../content/quality.ts';
import type { ViewContext, ViewSystem } from '../../engine/system.ts';
import type { Quality } from '../../engine/types.ts';
import { createFieldMaterial } from './paint.view.ts';

interface FieldTile {
  h: number;
  surface: 'soil' | 'stone' | 'grass' | 'ditch' | 'spring';
  soil: 'plain' | 'churned' | 'stubble';
  plant: string;
  moss: number;
  dry: number;
}

interface FieldWater {
  water: Uint8Array;
  damp: Uint8Array;
  reach: Int32Array;
  flow: Int32Array;
}

interface FieldGrid { width: number; depth: number; x0: number; z0: number }

export interface FarmlandOptions {
  /** The painted land height in world metres, or NaN for an unloaded patch. */
  groundAt(x: number, z: number): number;
  /**
   * A number that moves whenever the world's blocks under the land change, so the cached ground is read again.
   * Left out, the ground is read again only for a new board.
   */
  stamp?(): number;
  /** Rules tuning, in the same units as the board arrays. */
  reach: number;
  mossGrowSteps: number;
  mossFadeSteps: number;
}

/**
 * The drawn ground's height at five points of each tile, read once and kept: the painted land's height reader is
 * costly and boxes every number it is handed, so a frame or a refresh that asked it again would allocate.
 */
export interface FarmGround {
  /**
   * Five heights a tile, NaN where the drawn land is not made yet: its corners a millimetre in (west-north,
   * east-north, west-south, east-south), then its middle. Current for a tile after `read`. Read the property again
   * after a refresh: a new board makes a new array.
   */
  readonly heights: Float32Array;
  /** Makes tile `i`, at world column (`wx`, `wz`), current in `heights`. */
  read(i: number, wx: number, wz: number): void;
  /** Moves on whenever the heights may have changed, so a caller's own cache keyed by it reads again. */
  readonly gen: number;
}

export interface Farmland extends ViewSystem {
  group: THREE.Group;
  readonly ready: Promise<void>;
  readonly ground: FarmGround;
  /** Call at the farm view's ground refresh, using the existing board arrays and world-space focus. */
  refresh(grid: FieldGrid, tiles: readonly FieldTile[], land: FieldWater, x: number, z: number, radius: number): void;
}

// Cardinal order matches the farm grid. A set of edges fits into one float attribute.
const DX = [1, 0, -1, 0] as const;
const DZ = [0, 1, 0, -1] as const;
const SURFACE = { grass: 0, soil: 1, stone: 2, ditch: 3, spring: 4 };
const STRIDE = 24;
const ATTRIBUTES = [['column', 0], ['heights', 4], ['field', 8], ['edges', 12], ['stream', 16], ['mouths', 20]] as const;
/** Refreshes after the world's blocks change during which the ground is read again: the painted land redraws late. */
const SETTLE = 6;
/** The five points of a tile the ground is read at, as offsets from its north-west corner. */
const AT_X = [0.001, 0.999, 0.001, 0.999, 0.5] as const;
const AT_Z = [0.001, 0.001, 0.999, 0.999, 0.5] as const;
/** three.js empties an attribute's update ranges after each upload. The one range is kept and reused instead. */
function keepRanges(): void {}

/** One quad per painted tile and one more down each flowing drop. Unworked dry grass stays the world's own. */
export function createFarmland(ctx: ViewContext, options: FarmlandOptions): Farmland {
  const group = new THREE.Group();
  group.name = 'farmland-ground';
  ctx.scene.add(group);
  const { material, uniforms, ready, dispose } = createFieldMaterial();
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, 1,0,0, 0,0,1, 1,0,1], 3));
  geometry.setIndex([0,2,1, 1,2,3]);
  geometry.instanceCount = 0;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; // refresh already selects the hero's window
  mesh.renderOrder = 2.1; // paint over the world's water, below goods and marks
  group.add(mesh);
  let buffer: THREE.InstancedInterleavedBuffer;
  let capacity = 0;
  const upload = { start: 0, count: 0 };
  const frameData = uniforms.fieldFrame.value;
  let lastTiles: readonly FieldTile[] | undefined;
  let mossSide = new Uint8Array(0);
  const wings = new Float32Array(4);

  // ---------------------------------------------------------------- the ground, cached
  let heights = new Float32Array(0);
  let heightsGen = new Int32Array(0);
  /** Each fall's two feet, by tile and side, the half width they were read for, and when. */
  let feet = new Float32Array(0);
  let feetHalf = new Float32Array(0);
  let feetGen = new Int32Array(0);
  let gen = 1, stampSeen = Number.NaN, settle = 0;
  function newBoard(size: number) {
    heights = new Float32Array(size * 5);
    heightsGen = new Int32Array(size);
    feet = new Float32Array(size * 8);
    feetHalf = new Float32Array(size * 4);
    feetGen = new Int32Array(size * 4);
    gen++;
  }
  /** Once a refresh: a new board, or a change to the world's blocks, makes every height be read again. */
  function checkGround(size: number) {
    if (heightsGen.length !== size) newBoard(size);
    const stamp = options.stamp ? options.stamp() : 0;
    if (stamp !== stampSeen) {
      stampSeen = stamp;
      settle = SETTLE;
    }
    if (settle > 0) {
      settle--;
      gen++;
    }
  }
  const ground: FarmGround = {
    get heights() { return heights; },
    get gen() { return gen; },
    read(i, wx, wz) {
      if (heightsGen[i] === gen) return;
      let made = true;
      for (let k = 0; k < 5; k++) {
        const y = options.groundAt(wx + AT_X[k]!, wz + AT_Z[k]!);
        heights[i * 5 + k] = y;
        if (y !== y) made = false;
      }
      // Where the land is not made yet the heights are NaN; they are read again next time.
      heightsGen[i] = made ? gen : 0;
    },
  };

  function reserve(count: number) {
    if (count <= capacity) return;
    capacity = count;
    geometry.dispose();
    buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(count * STRIDE), STRIDE);
    buffer.setUsage(THREE.DynamicDrawUsage);
    buffer.updateRanges.push(upload);
    buffer.clearUpdateRanges = keepRanges;
    // Four floats each, in the order refresh writes a row.
    for (const [name, offset] of ATTRIBUTES) geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, offset));
  }

  function quality(level: Quality) {
    frameData[2] = Number(QUALITY[level].farmlandFoam);
  }
  quality(ctx.quality);
  return {
    group, ready, ground,
    setQuality: quality,
    refresh(grid, tiles, land, focusX, focusZ, radius) {
      const { x0, z0, width: cols, depth } = grid;
      const cx = Math.floor(focusX) - x0, cz = Math.floor(focusZ) - z0;
      const left = Math.max(0, cx - radius), right = Math.min(cols - 1, cx + radius);
      const back = Math.max(0, cz - radius), front = Math.min(depth - 1, cz + radius);
      if (tiles !== lastTiles) {
        lastTiles = tiles;
        mossSide = new Uint8Array(tiles.length);
        newBoard(tiles.length);
      }
      checkGround(tiles.length);
      // A wet tile can feed lower ditches on all four sides. The board's single flow
      // index tells goods which branch to take; each downhill mouth still needs a face.
      reserve(5 * Math.min(cols, 2 * radius + 1) * Math.min(depth, 2 * radius + 1));
      let count = 0;
      const a = buffer.array;
      for (let row = back; row <= front; row++) for (let col = left; col <= right; col++) {
        const i = row * cols + col, t = tiles[i]!;
        const wet = land.water[i] === 1, damp = land.damp[i] === 1;
        const to = wet ? land.flow[i]! : -1;
        // A stream narrows over its last two tiles of reach. Worked out here, not in a helper, so no number is boxed.
        const reach = options.reach;
        const radiusHere = 0.44 - 0.12 * Math.min(2, Math.max(0, land.reach[i]! - reach + 2));
        let stain = 0, wetSides = 0, fallsIn = 0, fallsOut = 0;
        for (let d = 0; d < 4; d++) {
          const nx = col + DX[d]!, nz = row + DZ[d]!, j = nz * cols + nx;
          wings[d] = 0;
          if (nx < 0 || nx >= cols || nz < 0 || nz >= depth) continue;
          const n = tiles[j]!;
          if (land.damp[j] && (n.h === t.h || (land.water[j] && Math.abs(n.h - t.h) <= 1))) stain |= 1 << d;
          if (!land.water[j]) continue;
          wetSides |= 1 << d;
          if (!wet) continue;
          wings[d] = Math.min(radiusHere, 0.44 - 0.12 * Math.min(2, Math.max(0, land.reach[j]! - reach + 2)));
          if (t.surface === 'ditch' && n.h > t.h) fallsIn |= 1 << d;
          if (n.surface === 'ditch' && n.h < t.h) fallsOut |= 1 << d;
        }
        if (!wet && !damp && !stain && t.surface === 'grass') continue;
        if (wetSides) mossSide[i] = wetSides;
        const wx = x0 + col, wz = z0 + row;
        // Straight into the interleaved array, one row of STRIDE a tile: column, heights, field, edges, stream, mouths.
        const o = count++ * STRIDE;
        a[o] = wx; a[o + 1] = wz; a[o + 2] = SURFACE[t.surface]; a[o + 3] = -1;
        if (wet || t.surface === 'ditch') {
          // The world's water is .14 below the top of its block. A dry ditch's h is its bed.
          const y = wet ? t.h + 0.88 : t.h + 0.025;
          a[o + 4] = a[o + 5] = a[o + 6] = a[o + 7] = y;
        } else {
          const top = t.h + 1;
          ground.read(i, wx, wz);
          const g = i * 5;
          const y0 = heights[g]!, y1 = heights[g + 1]!, y2 = heights[g + 2]!, y3 = heights[g + 3]!;
          a[o + 4] = (Math.abs(y0 - top) <= 0.75 ? y0 : top) + 0.025;
          a[o + 5] = (Math.abs(y1 - top) <= 0.75 ? y1 : top) + 0.025;
          a[o + 6] = (Math.abs(y2 - top) <= 0.75 ? y2 : top) + 0.025;
          a[o + 7] = (Math.abs(y3 - top) <= 0.75 ? y3 : top) + 0.025;
        }
        a[o + 8] = damp ? 1 : 0;
        a[o + 9] = t.soil === 'churned' ? 1 : t.soil === 'stubble' ? 2 : 0;
        a[o + 10] = Math.min(1, t.moss / options.mossGrowSteps) * Math.max(0, 1 - t.dry / options.mossFadeSteps);
        a[o + 11] = wet && t.plant === 'wheat' ? 1 : 0;
        a[o + 12] = stain; a[o + 13] = mossSide[i] || 1; a[o + 14] = fallsIn; a[o + 15] = wet ? 1 : 0;
        a[o + 16] = to < 0 ? 0 : to % cols - col;
        a[o + 17] = to < 0 ? 0 : Math.floor(to / cols) - row;
        a[o + 18] = radiusHere;
        a[o + 19] = Number(t.surface === 'spring' && (col === 0 || tiles[i - 1]!.surface !== 'spring')
          && (row === 0 || tiles[i - cols]!.surface !== 'spring'));
        a[o + 20] = wings[0]!; a[o + 21] = wings[1]!; a[o + 22] = wings[2]!; a[o + 23] = wings[3]!;
        for (let side = 0; fallsOut; side++, fallsOut >>= 1) {
          if (!(fallsOut & 1)) continue;
          const f = count++ * STRIDE, below = i + DZ[side]! * cols + DX[side]!;
          a.copyWithin(f, o, o + STRIDE);
          a[f + 3] = side;
          const dx = DX[side]!, dz = DZ[side]!, half = wings[side]!;
          const upper = t.h + 0.88, lower = tiles[below]!.h + 0.88;
          // The ground under the fall's two feet, read once for its width.
          const k = i * 4 + side;
          if (feetGen[k] !== gen || feetHalf[k] !== half) {
            const x = wx + 0.5 + dx * 0.503, z = wz + 0.5 + dz * 0.503;
            const l = options.groundAt(x + dz * half, z - dx * half), r = options.groundAt(x - dz * half, z + dx * half);
            feet[k * 2] = l;
            feet[k * 2 + 1] = r;
            feetHalf[k] = half;
            feetGen[k] = l === l && r === r ? gen : 0;
          }
          // The painted bank slopes across the block step. End the sheet at the first
          // surface it meets so its foam stays at the visible foot of the fall.
          const l = feet[k * 2]!, r = feet[k * 2 + 1]!;
          a[f + 4] = a[f + 5] = upper;
          a[f + 6] = l > lower ? Math.min(upper, l + 0.025) : lower;
          a[f + 7] = r > lower ? Math.min(upper, r + 0.025) : lower;
        }
      }
      geometry.instanceCount = count;
      mesh.visible = count > 0;
      if (count) {
        upload.count = count * STRIDE;
        buffer.needsUpdate = true;
      }
    },
    update(dt, frame) {
      const settings = QUALITY[frame.quality];
      frameData[0] = (frameData[0]! + dt * settings.farmlandStreakSpeed) % 4096;
      frameData[1] = Math.max(0, Math.min(1, (Math.cos(frame.ambient.timeOfDay * Math.PI * 2) + 0.15) * 1.5));
      frameData[2] = Number(settings.farmlandFoam);
    },
    dispose() {
      group.removeFromParent();
      geometry.dispose();
      dispose();
    },
  };
}
