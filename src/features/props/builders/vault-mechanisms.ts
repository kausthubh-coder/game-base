import type * as THREE from 'three';
import { Shape, type MeshOptions, type Tone } from '../shape.ts';
import * as arch from '../arch.ts';
import { P } from '../palette.ts';

export type V3 = [number, number, number];

export type XY = readonly [number, number];

export const TAU = Math.PI * 2;

export const STONE = arch.HEARTH;

export const BRASS = [P.oak, P.ochre, P.gold, P.butter] as const;

export const TEAL = arch.TEAL;

/** The rock round a room goes this far under its floor: `vaultEarth` and the pieces of the trench stand that much lower. */
export const VAULT_EARTH = { drop: 7 } as const;

/** How deep the Pump House's trench is drawn: `vaultChannel`, `vaultBridge` and `vaultOutlet` stand that much under the floor. */
export const VAULT_TRENCH = 0.8;

/** The Seed Vault's wall is sixteen bays round its middle: how far each face is from it, and how wide. */
export const SEED_RING = { apothem: 12.1, bays: 16, width: 2 * 12.1 * Math.tan(Math.PI / 16) } as const;

/**
 * A flat shape in the x-y plane, `d` thick about z: the strip between two curves that run from one end to the
 * other, point for point. A leaf, a blade, the face of an arch.
 */
export function slab(s: Shape, upper: readonly XY[], lower: readonly XY[], z: number, d: number, tone: Tone, o: MeshOptions = {}): void {
  const n = upper.length, pts: number[] = [], tris: number[] = [], hints: number[] = [];
  const strip = (base: number): void => { for (let i = 0; i < n - 1; i++) { const a = base + i * 2; tris.push(a, a + 1, a + 3, a, a + 3, a + 2); } };
  for (const side of [1, -1]) {
    const base = pts.length / 3, zz = z + (side * d) / 2;
    for (let i = 0; i < n; i++) { pts.push(upper[i]![0], upper[i]![1], zz, lower[i]![0], lower[i]![1], zz); hints.push(0, 0, side, 0, 0, side); }
    strip(base);
  }
  for (const [curve, other, sign] of [[upper, lower, 1], [lower, upper, 1]] as const) {
    const base = pts.length / 3;
    for (let i = 0; i < n; i++) {
      const hx = (curve[i]![0] - other[i]![0]) * sign, hy = (curve[i]![1] - other[i]![1]) * sign;
      pts.push(curve[i]![0], curve[i]![1], z + d / 2, curve[i]![0], curve[i]![1], z - d / 2);
      hints.push(hx, hy, 0, hx, hy, 0);
    }
    strip(base);
  }
  for (const [i, j] of [[0, 1], [n - 1, n - 2]] as const) {
    const base = pts.length / 3, hx = upper[i]![0] - upper[j]![0], hy = upper[i]![1] - upper[j]![1];
    if (Math.hypot(upper[i]![0] - lower[i]![0], upper[i]![1] - lower[i]![1]) < 0.01) continue;
    for (const p of [upper[i]!, lower[i]!]) { pts.push(p[0], p[1], z + d / 2, p[0], p[1], z - d / 2); hints.push(hx, hy, 0, hx, hy, 0); }
    tris.push(base, base + 1, base + 3, base, base + 3, base + 2);
  }
  s.mesh(pts, tris, tone, { smooth: false, light: 0.2, mottle: 0.12, cavity: 0.2, ...o, hints });
}

/** A leaf carved in shallow relief on a face that looks toward +z, `h` tall, its stalk at (x, y): the ancients' one ornament. */
export function carving(s: Shape, x: number, y: number, z: number, h: number, tone: Tone = [STONE[2], STONE[3]]): void {
  const n = 7, left: XY[] = [], right: XY[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, half = Math.sin(Math.PI * t ** 0.8) * h * 0.3;
    left.push([x - half, y + t * h]); right.push([x + half, y + t * h]);
  }
  slab(s, left, right, z + 0.03, 0.06, tone, { skin: 'limestone' });
  s.box(x, y - h * 0.06, z + 0.07, 0.05, h * 1.02, 0.03, BRASS, { skin: 'flat' });
  if (s.detail >= 1) for (const side of [-1, 1]) for (const t of [0.3, 0.52, 0.72]) {
    const reach = Math.sin(Math.PI * t ** 0.8) * h * 0.22;
    s.poly([[x, y + t * h - 0.03, z + 0.075], [x + side * reach, y + t * h + reach * 0.7, z + 0.075], [x, y + t * h + 0.03, z + 0.075]], BRASS, { two: true, skin: 'flat' });
  }
}

/** A toothed brass wheel lying flat, its hub at the origin, `r` to the tips of its teeth. */
export function gear(s: Shape, r: number, teeth: number, thick = 0.22): void {
  const rim = r - 0.16;
  s.lathe(0, -thick / 2, 0, [[rim - 0.3, 0], [rim, 0], [rim, thick], [rim - 0.3, thick], [rim - 0.3, 0]], BRASS, { sides: 28, cap: false, skin: 'flat', cavity: 0.2 });
  for (let k = 0; k < teeth; k++) s.at(0, 0, 0, (k / teeth) * TAU, () => s.box(0, -thick / 2, r - 0.1, (rim * TAU) / teeth * 0.5, thick, 0.2, BRASS, { skin: 'flat' }));
  for (let k = 0; k < 6; k++) s.at(0, 0, 0, (k / 6) * TAU, () => s.box(0, -thick * 0.3, rim / 2, 0.18, thick * 0.6, rim - 0.3, BRASS, { skin: 'flat' }));
  s.lathe(0, -thick * 0.8, 0, [[0.34, 0], [0.4, thick * 0.4], [0.4, thick * 1.2], [0.3, thick * 1.6]], BRASS, { sides: 12, skin: 'flat' });
}

/** The keystone: a round stone the size of the Old Gate's socket, a brass rim and a leaf on its face (`vaultKeystone`). It lies flat. */
export function vaultKeystone(_v: number, _d: unknown, detail = 1): THREE.BufferGeometry {
  const s = new Shape(7714, detail);
  s.lathe(0, 0, 0, [[0.3, 0], [0.34, 0.03], [0.34, 0.15], [0.3, 0.18]], [STONE[1], STONE[2], STONE[3]], { sides: 20, skin: 'limestone' });
  s.lathe(0, 0, 0, [[0.34, 0.04], [0.37, 0.06], [0.37, 0.12], [0.34, 0.14]], BRASS, { sides: 20, skin: 'flat', cap: false });
  s.at(0, 0.185, 0.16, { rx: -Math.PI / 2 }, () => carving(s, 0, 0, 0, 0.34, [P.teal, P.tealPale]));
  return s.done();
}

/** A vault's memory stone as it lies on its pedestal: plum-sized and dull. Not a prop of its own: the Hall's `memoryStone` is the one in the table. */
export function vaultMemoryStone(detail = 1): THREE.BufferGeometry {
  const s = new Shape(7716, detail);
  s.rock(0, 0, 0, 0.3, 0.24, 0.26, [P.slate, P.iron, P.pewter, P.pearl], { level: 2, planes: 3, skin: 'rock', shadow: false });
  return s.done();
}

/** One blade of the Harvester's claw: a broad blunt leaf from the wrist at the origin toward -x, edged in brass. */
function blade(s: Shape, z: number, splay: number): void {
  const upper: XY[] = [[0.1, 0.34], [-0.55, 0.62], [-1.2, 0.58], [-1.75, 0.2], [-2.05, -0.5], [-2.12, -1.05]];
  const lower: XY[] = [[0.1, -0.3], [-0.4, -0.3], [-0.95, -0.34], [-1.4, -0.52], [-1.8, -0.86], [-2.12, -1.05]];
  s.at(0, 0, z, splay, () => {
    for (const face of [-1, 1]) {
      const points: V3[] = [], triangles: [number, number, number][] = [];
      for (let i = 0; i < upper.length; i++) {
        const a = upper[i]!, b = lower[i]!;
        points.push([a[0], a[1], face * 0.07], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, face * (i === 5 ? 0.07 : 0.22)], [b[0], b[1], face * 0.07]);
        if (i) for (let j = 0; j < 2; j++) { const k = i * 3 + j; triangles.push([k - 3, k, k + 1], [k - 3, k + 1, k - 2]); }
      }
      s.mesh(points.flat(), triangles.flat(), BRASS, { hints: points.flatMap(() => [0, 0, face]), skin: 'flat', key: 0.7, mottle: 0.42, cavity: 0.65 });
    }
    // Shallow leaf engraving follows the raised blade ridge on both faces.
    for (const face of [-1, 1]) for (let i = 0; i < 3; i++) {
      const x = -0.45 - i * 0.43, y = 0.13 - i * i * 0.1, z = face * 0.225;
      s.poly([[x + 0.12, y, z], [x - 0.04, y + 0.19, z], [x - 0.3, y + 0.22, z], [x - 0.13, y + 0.02, z]], [P.tealDeep, P.tealDark, P.teal], { two: true, skin: 'flat' });
    }
    s.sweep(upper.map(([x, y]): V3 => [x, y + 0.03, 0]), [0.09, 0.1, 0.1, 0.09, 0.07, 0.04], [P.oak, P.ochre, P.gold], { sides: 6, steps: 2, skin: 'flat' });
    s.sweep(lower.map(([x, y]): V3 => [x, y - 0.02, 0]), [0.06, 0.06, 0.06, 0.06, 0.05, 0.04], [P.oak, P.ochre, P.gold], { sides: 5, steps: 1, skin: 'flat' });
    for (const side of [-1, 1]) s.sweep([[-0.1, 0.02, side * 0.1], [-1, 0.14, side * 0.1], [-1.8, -0.5, side * 0.1]], [0.045, 0.055, 0.03], TEAL, { sides: 4, steps: 2, skin: 'flat' });
  });
}

/** Recessed axle plate with a bright rim and a dark hub, facing out along local y. */
export function axlePlate(s: Shape, r: number): void {
  s.lathe(0, 0, 0, [[r, 0], [r * 0.84, 0.045], [r * 0.72, 0.025], [r * 0.3, 0.025]], [P.oakDark, P.oak, P.ochre], { sides: 16, skin: 'flat', key: 0.7, mottle: 0.38 });
  s.lathe(0, 0.025, 0, [[r * 0.22, 0], [r * 0.22, 0.055]], BRASS, { sides: 6, skin: 'flat' });
  for (let i = 0; i < 2; i++) {
    const a = i * TAU / 2;
    s.lathe(Math.cos(a) * r * 0.6, 0.035, Math.sin(a) * r * 0.6, [[r * 0.08, 0], [r * 0.08, 0.035]], BRASS, { sides: 4, skin: 'flat' });
  }
}

/** A brass wheel of a joint on its side, its axle along z, flanged at both rims. */
function joint(s: Shape, x: number, y: number, r: number, w: number): void {
  if (x !== 0) for (const side of [-1, 1]) s.at(x, y, side * w / 2, { rx: side * Math.PI / 2 }, () => axlePlate(s, r * 0.8));
  s.at(x, y, 0, { rx: Math.PI / 2 }, () => s.lathe(0, -w / 2, 0, [[r * 0.84, 0], [r, w * 0.1], [r, w * 0.26], [r, w * 0.74], [r, w * 0.9], [r * 0.84, w]], BRASS, { sides: 18, skin: 'flat', key: 0.65, mottle: 0.35 }));
}

/** The Wild Harvester's arm from its shoulder at the origin, reaching 6 toward -x: counterweight, upper arm, elbow, forearm, wrist and claw. */
export function armOf(s: Shape): void {
  const start = s.mark();
  const limb = [STONE[1], STONE[2], STONE[3]] as const;
  // The counterweight: a brass barrel behind the shoulder.
  s.at(0.45, 0, 0, { rz: -Math.PI / 2 }, () => s.lathe(0, 0, 0, [[0.36, 0], [0.52, 0.12], [0.56, 0.62], [0.5, 1.02], [0.3, 1.14], [0, 1.18]], BRASS, { sides: 14, skin: 'flat', key: 0.3 }));
  s.sweep([[0.1, 0.05, 0], [-1.05, 0.46, 0], [-2.1, 0.62, 0]], [0.56, 0.6, 0.56], limb, { sides: 12, steps: 2, squash: 0.8, skin: 'limestone', key: 0.3 });
  s.sweep([[-2.1, 0.62, 0], [-3.1, 0.56, 0], [-3.9, 0.2, 0]], [0.56, 0.5, 0.4], limb, { sides: 12, steps: 2, squash: 0.8, skin: 'limestone', key: 0.3 });
  // Brass along both edges, and the leaf inlaid along its back.
  for (const side of [-1, 1]) s.sweep([[0, 0.1, side * 0.52], [-1.05, 0.46, side * 0.56], [-2.1, 0.62, side * 0.52], [-3.1, 0.56, side * 0.46], [-3.9, 0.2, side * 0.36]], [0.1, 0.1, 0.1, 0.09, 0.08], BRASS, { sides: 6, steps: 2, skin: 'flat' });
  s.sweep([[-0.5, 0.72, 0], [-1.2, 0.98, 0], [-2.1, 1.1, 0], [-3.1, 0.98, 0], [-3.6, 0.66, 0]], [0.08, 0.2, 0.24, 0.2, 0.08], TEAL, { sides: 6, steps: 2, squash: 0.35, skin: 'flat' });
  joint(s, 0, 0, 0.74, 1.36);
  joint(s, -2.1, 0.62, 0.62, 1.24);
  joint(s, -3.9, 0.2, 0.46, 1.04);
  // The spring under the elbow.
  const coil: V3[] = [];
  for (let i = 0; i <= 18; i++) { const t = i / 18, a = t * TAU * 4; coil.push([-0.7 - t * 1.1 + Math.cos(a) * 0.05, -0.85 + t * 1.05 + Math.sin(a) * 0.22, Math.cos(a) * 0.22]); }
  s.sweep(coil, coil.map(() => 0.05), BRASS, { sides: 5, steps: 1, skin: 'flat' });
  s.at(-3.9, 0.2, 0, 0, () => { blade(s, 0.32, 0.16); blade(s, -0.32, -0.16); });
  s.weather(start, { wear: 0.5, soot: 0.22, sootReach: 1.2 });
}

/** Broad tarnish and rubbed highlights baked into brass, including the cap interiors.
 * Applied once at construction; the moving arm carries its paint as it turns. */
export function agedBrass(g: THREE.BufferGeometry, height = 0): THREE.BufferGeometry {
  const p = g.getAttribute('position'), c = g.getAttribute('color');
  for (let i = 0; i < p.count; i++) {
    const r = c.getX(i), green = c.getY(i), b = c.getZ(i);
    if (r < green * 1.15 || b > green * 0.72) continue;
    const x = p.getX(i), y = p.getY(i) - height, z = p.getZ(i);
    const cloud = Math.sin(x * 3.1 + y * 2.3) * Math.cos(z * 3.7 - y * 1.2);
    const shade = 0.77 + 0.22 * cloud;
    c.setXYZ(i, r * shade, green * shade, b * shade);
  }
  return g;
}

// ------------------------------------------------------------------------------------------ what the game moves

/**
 * The parts the game moves, each with its pivot at the origin:
 *   shaft   the wheel's shaft, 9.3 long along x; turn it about x
 *   gear    a brass gear 1.3 in radius lying flat; turn it about y (stand it up to turn it about x)
 *   pinion  a small gear, 0.62 in radius, the same way
 *   gate    a sluice's brass gate, 2 wide and 1.6 high, its foot at the origin; lift it along y
 *   bars    the gallery's bars, 14 wide and 2.7 high, their foot at the origin; lift them along y
 *   arm     the Wild Harvester's arm, its shoulder at the origin, reaching toward -x; turn it about y
 */
export function vaultMovingParts(detail = 1): Record<'shaft' | 'gear' | 'pinion' | 'gate' | 'bars' | 'arm', THREE.BufferGeometry> {
  const shaft = new Shape(7780, detail);
  shaft.sweep([[-4.65, 0, 0], [4.65, 0, 0]], [0.16, 0.16], BRASS, { sides: 10, steps: 1, skin: 'flat' });
  for (const x of [-3.9, -1.3, 1.3, 3.9]) shaft.at(x, 0, 0, { rz: Math.PI / 2 }, () => shaft.lathe(0, -0.1, 0, [[0.24, 0], [0.24, 0.2]], BRASS, { sides: 6, skin: 'flat' }));
  const big = new Shape(7781, detail);
  gear(big, 1.3, 20);
  const small = new Shape(7782, detail);
  gear(small, 0.62, 10);
  const gate = new Shape(7783, detail);
  gate.box(0, 0, 0, 2, 1.6, 0.1, [P.oak, P.ochre, P.gold], { skin: 'flat' });
  for (const x of [-0.66, 0, 0.66]) gate.box(x, 0, 0, 0.1, 1.6, 0.16, BRASS, { skin: 'flat' });
  for (const y of [0, 0.75, 1.5]) gate.box(0, y, 0, 2.06, 0.1, 0.18, BRASS, { skin: 'flat' });
  gate.box(0, 1.6, 0, 0.12, 1, 0.12, BRASS, { skin: 'flat' });
  for (const z of [-0.06, 0.06]) gate.at(0, 0, z, z > 0 ? 0 : Math.PI, () => carving(gate, 0, 0.42, 0, 0.7, TEAL));
  const bars = new Shape(7784, detail);
  for (let x = -6.75; x <= 6.76; x += 0.5) {
    bars.box(x, 0, 0, 0.09, 2.5, 0.09, BRASS, { skin: 'flat' });
    bars.cone(x, 2.5, 0, 0.08, 0.24, 4, [P.gold, P.butter], { skin: 'flat' });
  }
  for (const y of [0.35, 2.1]) bars.box(0, y, 0, 13.9, 0.1, 0.12, BRASS, { skin: 'flat' });
  const arm = new Shape(7785, detail);
  armOf(arm);
  return { shaft: shaft.done(), gear: big.done(), pinion: small.done(), gate: gate.done(), bars: bars.done(), arm: agedBrass(arm.done()) };
}
