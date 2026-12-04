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
  /** Rules tuning, in the same units as the board arrays. */
  reach: number;
  mossGrowSteps: number;
  mossFadeSteps: number;
}

export interface Farmland extends ViewSystem {
  group: THREE.Group;
  readonly ready: Promise<void>;
  /** Call at the farm view's ground refresh, using the existing board arrays and world-space focus. */
  refresh(grid: FieldGrid, tiles: readonly FieldTile[], land: FieldWater, x: number, z: number, radius: number): void;
}

// Cardinal order matches the farm grid. A set of edges fits into one float attribute.
const DX = [1, 0, -1, 0] as const;
const DZ = [0, 1, 0, -1] as const;
const SURFACE = { grass: 0, soil: 1, stone: 2, ditch: 3, spring: 4 };
const STRIDE = 24;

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
  let column: THREE.InterleavedBufferAttribute;
  let heights: THREE.InterleavedBufferAttribute;
  let field: THREE.InterleavedBufferAttribute;
  let edges: THREE.InterleavedBufferAttribute;
  let stream: THREE.InterleavedBufferAttribute;
  let mouths: THREE.InterleavedBufferAttribute;
  let phase = 0;
  let lastTiles: readonly FieldTile[] | undefined;
  let mossSide = new Uint8Array(0);
  const wings = new Float32Array(4);

  function reserve(count: number) {
    if (count <= capacity) return;
    capacity = count;
    geometry.dispose();
    buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(count * STRIDE), STRIDE);
    buffer.setUsage(THREE.DynamicDrawUsage);
    function attribute(name: string, offset: number) {
      const attr = new THREE.InterleavedBufferAttribute(buffer, 4, offset);
      geometry.setAttribute(name, attr);
      return attr;
    }
    column = attribute('column', 0);
    heights = attribute('heights', 4);
    field = attribute('field', 8);
    edges = attribute('edges', 12);
    stream = attribute('stream', 16);
    mouths = attribute('mouths', 20);
  }

  function corner(x: number, z: number, top: number) {
    const y = options.groundAt(x, z);
    return (Math.abs(y - top) <= 0.75 ? y : top) + 0.025;
  }
  // The painted bank slopes across the block step. End the sheet at the first
  // surface it meets so its foam stays at the visible foot of the fall.
  function foot(x: number, z: number, lower: number, upper: number) {
    const ground = options.groundAt(x, z);
    return ground > lower ? Math.min(upper, ground + 0.025) : lower;
  }
  function width(spent: number) {
    return 0.44 - 0.12 * Math.min(2, Math.max(0, spent - options.reach + 2));
  }
  function quality(level: Quality) {
    uniforms.foam.value = Number(QUALITY[level].farmlandFoam);
  }
  quality(ctx.quality);
  return {
    group, ready,
    setQuality: quality,
    refresh(grid, tiles, land, focusX, focusZ, radius) {
      const { x0, z0, width: cols, depth } = grid;
      const cx = Math.floor(focusX) - x0, cz = Math.floor(focusZ) - z0;
      const left = Math.max(0, cx - radius), right = Math.min(cols - 1, cx + radius);
      const back = Math.max(0, cz - radius), front = Math.min(depth - 1, cz + radius);
      if (tiles !== lastTiles) {
        lastTiles = tiles;
        mossSide = new Uint8Array(tiles.length);
      }
      // A wet tile can feed lower ditches on all four sides. The board's single flow
      // index tells goods which branch to take; each downhill mouth still needs a face.
      reserve(5 * Math.min(cols, 2 * radius + 1) * Math.min(depth, 2 * radius + 1));
      let count = 0;
      const a = buffer.array;
      for (let row = back; row <= front; row++) for (let col = left; col <= right; col++) {
        const i = row * cols + col, t = tiles[i]!;
        const wet = land.water[i] === 1, damp = land.damp[i] === 1;
        const to = wet ? land.flow[i]! : -1;
        const radiusHere = width(land.reach[i]!);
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
          wings[d] = Math.min(radiusHere, width(land.reach[j]!));
          if (t.surface === 'ditch' && n.h > t.h) fallsIn |= 1 << d;
          if (n.surface === 'ditch' && n.h < t.h) fallsOut |= 1 << d;
        }
        if (!wet && !damp && !stain && t.surface === 'grass') continue;
        if (wetSides) mossSide[i] = wetSides;
        const wx = x0 + col, wz = z0 + row;
        const slot = count++;
        column.setXYZW(slot, wx, wz, SURFACE[t.surface], -1);
        if (wet || t.surface === 'ditch') {
          // The world's water is .14 below the top of its block. A dry ditch's h is its bed.
          const y = wet ? t.h + 0.88 : t.h + 0.025;
          heights.setXYZW(slot, y, y, y, y);
        } else {
          const top = t.h + 1;
          heights.setXYZW(slot,
            corner(wx + .001, wz + .001, top), corner(wx + .999, wz + .001, top),
            corner(wx + .001, wz + .999, top), corner(wx + .999, wz + .999, top));
        }
        const soil = t.soil === 'churned' ? 1 : t.soil === 'stubble' ? 2 : 0;
        const moss = Math.min(1, t.moss / options.mossGrowSteps) * Math.max(0, 1 - t.dry / options.mossFadeSteps);
        field.setXYZW(slot, Number(damp), soil, moss, Number(wet && t.plant === 'wheat'));
        edges.setXYZW(slot, stain, mossSide[i] || 1, fallsIn, Number(wet));
        stream.setXYZW(slot, to < 0 ? 0 : to % cols - col, to < 0 ? 0 : Math.floor(to / cols) - row, radiusHere, 0);
        mouths.setXYZW(slot, wings[0], wings[1], wings[2], wings[3]);
        for (let side = 0; fallsOut; side++, fallsOut >>= 1) {
          if (!(fallsOut & 1)) continue;
          const fall = count++, below = i + DZ[side]! * cols + DX[side]!;
          a.copyWithin(fall * STRIDE, slot * STRIDE, (slot + 1) * STRIDE);
          column.setW(fall, side);
          const dx = DX[side]!, dz = DZ[side]!, half = wings[side]!;
          const x = wx + 0.5 + dx * 0.503, z = wz + 0.5 + dz * 0.503;
          const upper = t.h + 0.88, lower = tiles[below]!.h + 0.88;
          heights.setXYZW(fall, upper, upper,
            foot(x + dz * half, z - dx * half, lower, upper),
            foot(x - dz * half, z + dx * half, lower, upper));
        }
      }
      geometry.instanceCount = count;
      mesh.visible = count > 0;
      if (count) {
        buffer.clearUpdateRanges();
        upload.count = count * STRIDE;
        buffer.updateRanges.push(upload);
        buffer.needsUpdate = true;
      }
    },
    update(dt, frame) {
      const settings = QUALITY[frame.quality];
      phase = (phase + dt * settings.farmlandStreakSpeed) % 4096;
      uniforms.time.value = phase;
      uniforms.foam.value = Number(settings.farmlandFoam);
      uniforms.night.value = Math.max(0, Math.min(1, (Math.cos(frame.ambient.timeOfDay * Math.PI * 2) + 0.15) * 1.5));
    },
    dispose() {
      group.removeFromParent();
      geometry.dispose();
      dispose();
    },
  };
}
