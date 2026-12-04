import * as arch from '../arch.ts';
import { type MeshOptions, Shape, type Skin, type Tone } from '../shape.ts';

// The sheet's palette (and assets-src/concept/stone.md): warm limestone with lavender shade, aged brass, sage
// moss, ochre roots, a teal accent. Every ramp runs from dark to light.
export const STONE = arch.HEARTH;

export const BRASS = [0x4a3220, 0x7a5a2a, 0xa57e3c, 0xc79f4e, 0xe8cb78, 0xfff0c0];

/** The Heartstone's cradle: brass kept polished, and the same with the stone's light on it. */
const GOLD = [0x5a3414, 0x8f5a1e, 0xbd8430, 0xdca545, 0xf4cc6a, 0xffeeb0];

const GOLD_LIT = [0x8f5a1e, 0xc98a30, 0xeab550, 0xfbe090];

export const SAGE = [0x58674c, 0x89936b, 0xa0a18e];

export const IVY = [0x3c5537, 0x516b3c, 0x6c8043, 0x8d9a4a];

export const LILAC = [0x8b6a9b, 0xb395bd, 0xd6bfda];

export const TEAL = [0x4a7777, 0x648f88, 0x83aba2];

/** The settlement's honey wood, cream linen and its red stripe, hemp rope, amber glass. */
export const HONEY = [0x8a5f33, 0x9b6f3e, 0xb78b5a, 0xc99d68];

export const AMBER = [0x9a6a20, 0xb8862c, 0xd8aa48, 0xf0d488];

/** Glass with no light in it: the ancients' dormant lavender. */
export const DORMANT = [0x6c6f8c, 0x7e829e, 0x9a9db5];

export const TAU = Math.PI * 2;

export type V3 = [number, number, number];

/** A clump of the court's lilac flowers in their leaves. */
export function flowers(s: Shape, x: number, y: number, z: number, n = 5, spread = 0.36): void {
  s.blob(x, y, z, spread * 0.95, 0.17, spread * 0.65, IVY, { sides: 6, rings: 2, floor: y, jitter: 0.25, skin: 'flat' });
  const count = s.detail < 0.75 ? Math.ceil(n / 2) : n;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + s.rr(0, 0.8), r = spread * s.rr(0.2, 1), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r * 0.7, h = s.rr(0.16, 0.38);
    s.tube([[px, y + 0.06, pz], [px + 0.02, y + h, pz]], [0.014, 0.01], 3, IVY[2], { skin: 'flat', cap: 'none' });
    s.disc(px + 0.02, y + h, pz, s.rr(0.1, 0.14), 5, LILAC[i % 3], { turn: a, skin: 'flat' });
    s.disc(px + 0.02, y + h + 0.014, pz, 0.036, 4, 0xf7e09a, { skin: 'flat' });
  }
}

/** A low pad of moss in a joint or on a ledge. */
export function mossPad(s: Shape, x: number, y: number, z: number, w: number, d: number): void {
  s.blob(x, y, z, w / 2, 0.07, d / 2, SAGE, { sides: 6, rings: 2, floor: y, jitter: 0.3, skin: 'moss' });
}

// ---------------------------------------------------------------- shared forms

/** A point at t, 0 to 1, on the smooth curve through `pts`. Each point may carry any count of numbers. */
export function along(pts: readonly (readonly number[])[], t: number): number[] {
  const last = pts.length - 1, f = Math.max(0, Math.min(1, t)) * last, i = Math.min(last - 1, Math.floor(f)), u = f - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(last, i + 2)];
  return p1.map((_, c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u * u + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * u * u * u));
}

/** How many pieces a soft surface is cut into: fewer at a low detail. */
export const cut = (s: Shape, n: number) => Math.max(2, Math.round(n * (s.detail < 0.75 ? 0.55 : 1)));

/**
 * A smooth surface over a grid. `at(u, v)`, u and v from 0 to 1, gives a point, and as a fourth number how far
 * that point moves along the ramp. `side` 1 faces the way u cross v points, -1 the other way, 0 both, the back
 * in `backTone`.
 */
export function grid(s: Shape, nu: number, nv: number, at: (u: number, v: number) => readonly number[], tone: Tone, o: MeshOptions & { side?: number; backTone?: Tone } = {}): void {
  const points: number[] = [], hints: number[] = [], shifts: number[] = [], tris: number[] = [], e = 1e-3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, p = at(u, v);
    points.push(p[0], p[1], p[2]);
    shifts.push(p[3] ?? 0);
    const a = at(Math.min(1, u + e), v), b = at(Math.max(0, u - e), v), c = at(u, Math.min(1, v + e)), d = at(u, Math.max(0, v - e));
    const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = c[0] - d[0], vy = c[1] - d[1], vz = c[2] - d[2];
    hints.push(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    if (i < nu && j < nv) {
      const q = j * (nu + 1) + i;
      tris.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1);
    }
  }
  const { side = 1, backTone, ...rest } = o;
  if (side >= 0) s.mesh(points, tris, tone, { ...rest, hints, shifts });
  if (side <= 0) s.mesh(points, tris, backTone ?? tone, { ...rest, hints: hints.map((h) => -h), shifts });
}

/** Where a surface is at (u, v) and `off` out from it: a point, then the way out. */
export type Mapper = (u: number, v: number, off: number) => number[];

/** Dressed blocks gathered for one mesh: each a face a little proud, with chamfers down to the joints round it, in its own shade. */
export class Blocks {
  private readonly p: number[] = [];
  private readonly t: number[] = [];
  private readonly h: number[] = [];
  private readonly sh: number[] = [];
  add(q: readonly number[], shift = 0): number {
    this.p.push(q[0], q[1], q[2]);
    this.h.push(q[3], q[4], q[5]);
    this.sh.push(shift);
    return this.p.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number): void {
    this.t.push(a, b, c, a, c, d);
  }
  tri(a: number, b: number, c: number): void {
    this.t.push(a, b, c);
  }
  /** A flat face through four points that all look the way `n` says. */
  face(a: V3, b: V3, c: V3, d: V3, n: V3, shift = 0): void {
    this.quad(this.add([...a, ...n], shift), this.add([...b, ...n], shift), this.add([...c, ...n], shift), this.add([...d, ...n], shift));
  }
  /** One block over u0..u1 and v0..v1 of a surface, cut into k pieces along u. `cu` and `cv` are its chamfers. */
  block(at: Mapper, u0: number, u1: number, v0: number, v1: number, cu: number, cv: number, rel: number, k: number, shift: number, flat = false): void {
    const us = (a: number, b: number) => Array.from({ length: k + 1 }, (_, j) => a + ((b - a) * j) / k);
    const row = (list: number[], v: number, off: number) => list.map((u) => this.add(at(u, v, off), shift));
    if (flat) {
      const bottom = row(us(u0, u1), v0, 0), top = row(us(u0, u1), v1, 0);
      for (let j = 0; j < k; j++) this.quad(bottom[j], bottom[j + 1], top[j + 1], top[j]);
      return;
    }
    const mu = Math.min(cu, (u1 - u0) * 0.3), mv = Math.min(cv, (v1 - v0) * 0.3);
    const ob = row(us(u0, u1), v0, 0), ot = row(us(u0, u1), v1, 0), ib = row(us(u0 + mu, u1 - mu), v0 + mv, rel), it = row(us(u0 + mu, u1 - mu), v1 - mv, rel);
    for (let j = 0; j < k; j++) {
      this.quad(ib[j], ib[j + 1], it[j + 1], it[j]);
      this.quad(ob[j], ob[j + 1], ib[j + 1], ib[j]);
      this.quad(it[j], it[j + 1], ot[j + 1], ot[j]);
    }
    this.quad(ob[0], ib[0], it[0], ot[0]);
    this.quad(ib[k], ob[k], ot[k], it[k]);
  }
  draw(s: Shape, tone: Tone, o: MeshOptions = {}): void {
    if (this.t.length) s.mesh(this.p, this.t, tone, { ...o, hints: this.h, shifts: this.sh });
  }
}

/** The look of the ancients' dressed stone, as `arch.ts` shades it. */
export const dressed = (moss = 0, skin: Skin = 'limestone'): MeshOptions => ({ skin, crease: 0.4, light: 0.25, key: 0.3, mottle: 0.16, cavity: 0.5, moss, mossTone: SAGE });

interface RingStones {
  /** Where the arc starts and ends, as angles from +z toward +x. Default all round. */
  from?: number;
  to?: number;
  /** How far one stone's shade moves from the next. Default 0.2. */
  vary?: number;
  /** Turns the joints, as a share of one stone, so two rings do not line up. */
  phase?: number;
  rel?: number;
  chamfer?: number;
  /** Laid flat, with no chamfers: where nobody looks closely. */
  flat?: boolean;
}

/** A ring of paving, looking up: `n` wedge stones between two radii at height y. */
export function paveRing(s: Shape, b: Blocks, r0: number, r1: number, y: number, n: number, o: RingStones = {}): void {
  const from = o.from ?? 0, to = o.to ?? TAU, step = (to - from) / n, whole = to - from > TAU - 1e-6;
  const top: Mapper = (a, r, off) => [Math.sin(a) * r, y + off, Math.cos(a) * r, 0, 1, 0];
  const c = o.chamfer ?? 0.045, flat = o.flat || s.detail < 0.75;
  for (let i = 0; i < n; i++) {
    const a0 = from + (i + (whole ? o.phase ?? 0 : 0)) * step;
    b.block(top, a0, a0 + step, r0, r1, c / ((r0 + r1) / 2), c, o.rel ?? 0.02, Math.max(1, Math.ceil((step * r1) / 0.75)), (s.r() - 0.5) * 2 * (o.vary ?? 0.2), flat);
  }
}

/** The upright face of a ring of stones at radius r, from y up by h: `sign` 1 looks out, -1 in toward the middle. */
export function riseRing(s: Shape, b: Blocks, r: number, y: number, h: number, n: number, sign: number, o: RingStones = {}): void {
  const from = o.from ?? 0, to = o.to ?? TAU, step = (to - from) / n, whole = to - from > TAU - 1e-6;
  const side: Mapper = (a, v, off) => [Math.sin(a) * (r + off * sign), y + v, Math.cos(a) * (r + off * sign), Math.sin(a) * sign, 0, Math.cos(a) * sign];
  const c = o.chamfer ?? 0.04, flat = o.flat || s.detail < 0.75;
  for (let i = 0; i < n; i++) {
    const a0 = from + (i + (whole ? o.phase ?? 0 : 0)) * step;
    b.block(side, a0, a0 + step, 0, h, c / r, c, o.rel ?? 0.02, Math.max(1, Math.ceil((step * r) / 0.75)), (s.r() - 0.5) * 2 * (o.vary ?? 0.2), flat);
  }
}

// ---------------------------------------------------------------- the Heartstone
//
// An egg of clear crystal 2.5 blocks tall, a warm core and leaf veins inside it, held in brass leaves on a carved
// round base. Every prop is one opaque mesh, so the crystal is drawn the way a painter fakes glass: its near wall
// is left out, the far wall faces inward and is seen from any side with the core in front of it, and the near
// wall is only its cut edges and a few glints. `heartstoneParts` gives the same three parts apart.
const EGG_Y = 0.55, EGG_H = 2.5;

/** The egg's radius at t, 0 at its foot and 1 at its tip: widest two fifths of the way up. */
const eggR = (t: number) => 0.86 * Math.pow(Math.sin(Math.PI * Math.pow(Math.max(0, Math.min(1, t)), 0.8)), 0.68);

/**
 * The crystal's wall from foot to tip, dull, faint and awake. A lit part gives off 2.2 times its own colour on top
 * of the daylight on it, so the lit ramps are kept dim: they come out as warm amber low and pale lavender high.
 */
const SHELL: readonly (readonly number[])[] = [
  [0x8f8ca6, 0xa5a3ba, 0xbdbccc, 0xd3d3dd, 0xe2e3ea],
  [0x5e4826, 0x665a4c, 0x66647a, 0x6c6c88, 0x74769a],
  [0x8e6222, 0xa07a3a, 0xa08c62, 0x8c8a8c, 0x82829a],
];

/** The cut edges of its near wall, and the glints on it. */
const EDGE = [[0xcfd0dc, 0xf2f2f6], [0x7f7c8c, 0x9a98ac], [0xa49a8a, 0xbcb6b0]] as const;

/** The core and its veins from their edges to their hot middle. */
const CORE: readonly (readonly number[])[] = [
  [0x6c6f8c, 0x7e829e, 0x9799b3, 0xafb0c6],
  [0x5a3c18, 0x6e5426, 0x8a6c36, 0xa88848],
  [0x845418, 0x967c36, 0xc8a850, 0xf0dc90, 0xfff6d8],
];

function crystal(s: Shape, variant: number): void {
  const glow = variant === 0 ? 0 : 2, sides = s.detail < 0.75 ? 8 : 12, rows = s.detail < 0.75 ? 6 : 10;
  const tone = SHELL[variant];
  const at = (k: number, j: number, scale = 1): V3 => {
    const t = (1 - Math.cos((Math.PI * j) / rows)) / 2, a = (k / sides) * TAU, r = eggR(t) * scale;
    return [Math.sin(a) * r, EGG_Y + t * EGG_H, Math.cos(a) * r];
  };
  // The far wall, facet by facet, each a shade of its own.
  const points: number[] = [], hints: number[] = [], shifts: number[] = [], tris: number[] = [];
  for (let j = 0; j < rows; j++) for (let k = 0; k < sides; k++) {
    const t = (1 - Math.cos((Math.PI * (j + 0.5)) / rows)) / 2, facet = (s.r() - 0.5) * 0.14 + (k % 2 ? 0.04 : -0.04);
    const first = points.length / 3;
    for (const [dk, dj] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const p = at(k + dk, j + dj), tt = (1 - Math.cos((Math.PI * (j + dj)) / rows)) / 2;
      points.push(...p);
      hints.push(-p[0], 0.2 - tt * 0.4, -p[2]);
      shifts.push(Math.pow(tt, 0.8) - 0.5 + facet * (0.4 + t));
    }
    tris.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  s.mesh(points, tris, tone, { hints, shifts, smooth: false, light: 0, mottle: 0, cavity: 0, glow, skin: 'flat' });
  // The near wall: a thread along every other cut edge, and a glint on the shoulder between.
  for (let k = 0; k < sides; k++) {
    const a = (k / sides) * TAU, ax = Math.cos(a), az = -Math.sin(a);
    if (k % 2) {
      for (let j = 2; j < rows - 2; j++) {
        const p = at(k, j, 1.006), q = at(k, j + 1, 1.006), w = 0.007;
        s.poly([[p[0] - ax * w, p[1], p[2] - az * w], [p[0] + ax * w, p[1], p[2] + az * w], [q[0] + ax * w, q[1], q[2] + az * w], [q[0] - ax * w, q[1], q[2] - az * w]], EDGE[variant][0], { toward: [p[0], 0, p[2]], glow, skin: 'flat' });
      }
      continue;
    }
    if (k % 4) continue;
    const j = Math.round(rows * 0.6), m = (u: number, v: number): V3 => at(k + u, j + v, 1.01);
    s.poly([m(0.3, 0.2), m(0.52, 0), m(0.5, 1.5), m(0.34, 1.8)], EDGE[variant][1], { toward: [Math.sin(a + 0.2), 0.3, Math.cos(a + 0.2)], glow, skin: 'flat' });
    s.poly([m(0.62, 0.9), m(0.72, 0.8), m(0.7, 1.6), m(0.64, 1.7)], EDGE[variant][1], { toward: [Math.sin(a + 0.3), 0.3, Math.cos(a + 0.3)], glow, skin: 'flat' });
  }
}

function livingCore(s: Shape, variant: number): void {
  const glow = variant === 0 ? 0 : 2, tone = CORE[variant];
  const paint: MeshOptions = { glow, skin: 'flat', light: 0, mottle: 0, cavity: 0 };
  // The bud of light at its heart: hottest low in its middle.
  const bud = (t: number) => 0.24 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.6)), 0.9);
  grid(s, cut(s, 10), cut(s, 7), (u, v) => {
    const a = u * TAU, r = bud(v);
    return [Math.sin(a) * r, 0.72 + v * 1.35, Math.cos(a) * r, 0.45 - v * 0.75];
  }, tone, paint);
  // Three leaves of light curl up round it, and three small ones between them.
  for (let i = 0; i < 6; i++) {
    const big = i % 2 === 0, turn = (i / 6) * TAU + 0.3;
    const line = big ? [[0.1, 0.8], [0.4, 1.2], [0.52, 1.72], [0.4, 2.2], [0.2, 2.56]] : [[0.12, 0.78], [0.42, 0.98], [0.58, 1.3], [0.56, 1.62]];
    const half = big ? 0.18 : 0.11;
    grid(s, cut(s, 4), cut(s, big ? 7 : 5), (u, v) => {
      const [r, y] = along(line, v), uu = u * 2 - 1, wide = half * Math.pow(Math.sin(Math.PI * (0.1 + 0.9 * v)), 0.7);
      const rr = r + 0.05 * (1 - Math.abs(uu)) - 0.04 * uu * uu, a = turn + (uu * wide) / Math.max(0.25, r) + v * 0.5;
      return [Math.sin(a) * rr, y, Math.cos(a) * rr, 0.25 - 0.5 * Math.abs(uu) - v * 0.2];
    }, tone, { ...paint, side: 0 });
    if (!big) continue;
    // Veins run from each leaf to the crystal's wall and up into its tip.
    const root = (v: number): V3 => {
      const [r, y] = along(line, v), a = turn + v * 0.5;
      return [Math.sin(a) * r, y, Math.cos(a) * r];
    };
    const wall = (t: number, da: number, share: number): V3 => {
      const a = turn + da, r = eggR(t) * share;
      return [Math.sin(a) * r, EGG_Y + t * EGG_H, Math.cos(a) * r];
    };
    // Each vein leaves the leaf and climbs to the wall above it.
    const threads: [number, number, number][] = [[0.5, 0.42, 0.62], [0.72, -0.4, 0.78]];
    for (const [v, da, t] of threads) {
      const a = root(v), c = wall(t, da + 0.25, 0.94), b: V3 = [a[0] * 0.55 + c[0] * 0.45, a[1] * 0.4 + c[1] * 0.6, a[2] * 0.55 + c[2] * 0.45];
      s.tube([a, b, c], [0.02, 0.014, 0.005], 3, tone[tone.length - 2], { glow, skin: 'flat' });
    }
    s.tube([root(1), wall(0.9, 0.6, 0.55), wall(0.96, 0.9, 0.6)], [0.018, 0.012, 0.005], 3, tone[tone.length - 2], { glow, skin: 'flat' });
  }
  if (variant > 0) s.light(0, 1.65, 0);
}

/** One brass leaf of the cradle: `line` is its middle from root to tip as [radius, height]. */
function brassLeaf(s: Shape, turn: number, line: readonly (readonly number[])[], half: number, lit: number): void {
  grid(s, cut(s, 4), cut(s, line.length > 4 ? 8 : 5), (u, v) => {
    const [r, y] = along(line, v), uu = u * 2 - 1, wide = half * Math.pow(Math.sin(Math.PI * (0.16 + 0.84 * v)), 0.8);
    // A thick rib down its middle, and edges that wrap in toward the egg, so it reads as a horn and not a sheet.
    const rr = r + 0.11 * Math.pow(1 - Math.abs(uu), 1.2) - 0.07 * uu * uu, a = turn + (uu * wide) / Math.max(0.5, r);
    // Dark at the root and in the hollows either side of the rib; the rib and the rim catch the light.
    return [Math.sin(a) * rr, y, Math.cos(a) * rr, -0.2 + v * 0.24 + 0.26 * Math.pow(Math.abs(uu), 4) + 0.36 * Math.pow(1 - Math.abs(uu), 5)];
  }, GOLD, { side: 0, backTone: lit ? GOLD_LIT : GOLD, skin: 'flat', key: 0.4, light: 0.12, mottle: 0.1, cavity: 0.3, glow: 0.035 * lit });
}

function cradle(s: Shape, variant: number): void {
  const b = new Blocks(), start = s.mark();
  // The carved base: two rings of wedge stones.
  riseRing(s, b, 1.5, 0, 0.17, 14, 1);
  paveRing(s, b, 1.27, 1.5, 0.17, 14);
  riseRing(s, b, 1.27, 0.17, 0.17, 10, 1, { phase: 0.5 });
  paveRing(s, b, 0.7, 1.27, 0.34, 10, { phase: 0.5 });
  b.draw(s, STONE, dressed());
  s.weather(start, { moss: 0.1, wear: 0.5 });
  // A leaf cut into every stone of the upper ring, filled with brass.
  for (let i = 0; i < 10; i++) s.at(0, 0, 0, ((i + 1) / 10) * TAU, () =>
    s.poly([[-0.1, 0.25, 1.295], [0, 0.31, 1.3], [0.1, 0.25, 1.295], [0, 0.2, 1.3]], GOLD[2], { toward: [0, 0, 1], skin: 'flat' }));
  // The brass collar the leaves grow from: a rolled rim, and the cup the egg stands in.
  grid(s, cut(s, 24), 7, (u, v) => {
    const [r, y, shift] = along([[0.86, 0.34, -0.3], [0.9, 0.39, 0.1], [0.86, 0.45, 0.35], [0.74, 0.47, -0.1], [0.66, 0.53, -0.25], [0.6, 0.62, 0.1], [0.5, 0.66, 0.3], [0.4, 0.62, -0.2]], v), a = u * TAU;
    return [Math.sin(a) * r, y, Math.cos(a) * r, shift - 0.28];
  }, GOLD, { skin: 'flat', key: 0.4, light: 0.1, mottle: 0.1, cavity: 0.2, glow: 0.035 * variant });
  // Six great leaves cup the egg's lower half and open outward, and six small ones curl out between them.
  for (let i = 0; i < 6; i++) {
    const turn = (i / 6) * TAU;
    brassLeaf(s, turn, [[0.6, 0.5], [0.95, 0.74], [1.09, 1.12], [1.1, 1.46], [1.2, 1.72], [1.4, 1.87]], 0.33, variant);
    brassLeaf(s, turn + TAU / 12, [[0.74, 0.44], [1.04, 0.56], [1.3, 0.74], [1.44, 0.66]], 0.2, variant);
  }
  s.shadowBox(0, 0, 0, 2.1, 0.5, 2.1);
  s.shadowBlob(0, 1.7, 0, 0.95, 1.4, 0.95);
}

export function heartstone(variant = 0, _def?: unknown, detail = 1) {
  const s = new Shape(8100, detail);
  cradle(s, variant);
  livingCore(s, variant);
  crystal(s, variant);
  return s.done();
}

/**
 * The Heartstone apart, from one origin at its foot: `cradle` (stone and brass), `core` (the light and its veins)
 * and `crystal` (the shell). Each is the part `heartstone` draws, so the three laid over each other with the
 * props material are the prop itself. A view that would rather blend the shell draws `core` first, then
 * `crystal` with both sides and no depth write.
 */
export function heartstoneParts(variant = 0, detail = 1) {
  const base = new Shape(8100, detail), core = new Shape(8102, detail), shell = new Shape(8101, detail);
  cradle(base, variant);
  livingCore(core, variant);
  crystal(shell, variant);
  return { cradle: base.done(), crystal: shell.done(), core: core.done() };
}

// ---------------------------------------------------------------- the court, its rill and bridges

/** The masonry of the hall: Hearth limestone in courses a block high, a little moss in its joints. */
export const ASHLAR = { tone: STONE, course: 0.9, long: [1.3, 2.1] as [number, number], moss: 0.1, mossTone: SAGE };

// ---------------------------------------------------------------- the lamps

/** A lantern's four panes between y0 and y1, wider at the top: lit amber from a hot foot, or dormant. */
function panes(s: Shape, y0: number, y1: number, w0: number, w1: number, lit: boolean, skip: (side: number) => boolean = () => false): void {
  for (let side = 0; side < 4; side++) {
    if (skip(side)) continue;
    s.at(0, 0, 0, (side * Math.PI) / 2, () => {
      grid(s, 1, 3, (u, v) => {
        const w = w0 + (w1 - w0) * v;
        return [(u - 0.5) * 2 * w, y0 + (y1 - y0) * v, w, lit ? 0.5 - v * 0.9 : 0.25 - Math.abs(u + v - 1) * 0.6];
      }, lit ? AMBER : DORMANT, { skin: 'flat', light: 0, mottle: lit ? 0 : 0.1, cavity: 0, glow: lit ? 2 : 0 });
    });
  }
}

// The lamps round the court: a stone foot with a band of teal enamel, a brass lantern on it. The dark and the lit
// keep their old numbers; the broken one has lost its glass and its roof lies beside it.
export function hallLamp(v = 0, _d?: unknown, detail = 1) {
  const s = new Shape(8160 + (v === 2 ? 1 : 0), detail), lit = v === 1, broken = v === 2, start = s.mark();
  const block = { ...ASHLAR, faces: '+z-z+x-x+y', moss: broken ? 0.3 : 0.08, chip: broken ? 0.8 : 0.25 };
  arch.stoneBlock(s, 0, 0, 0, 0.86, 0.24, 0.86, block);
  arch.stoneBlock(s, 0, 0.24, 0, 0.6, 0.22, 0.6, { ...block, faces: '+z-z+x-x' });
  s.box(0, 0.46, 0, 0.64, 0.16, 0.64, TEAL[1], { bevel: 0.025, top: TEAL[2], skin: 'flat', skip: '-y+y' });
  for (const y of [0.45, 0.61]) s.box(0, y, 0, 0.67, 0.022, 0.67, BRASS[3], { skin: 'flat', skip: '-y' });
  arch.stoneBlock(s, 0, 0.632, 0, 0.6, 0.1, 0.6, { ...block, faces: '+z-z+x-x' });
  arch.stoneBlock(s, 0, 0.73, 0, 0.76, 0.09, 0.76, block);
  s.weather(start, { moss: broken ? 0.5 : 0.2, wear: 0.5 });
  const y = 0.82;
  s.box(0, y, 0, 0.5, 0.05, 0.5, BRASS[2], { bevel: 0.015, skin: 'flat', skip: '-y' });
  const roof = () => {
    s.lathe(0, 0, 0, [[0.36, 0], [0.37, 0.035], [0.2, 0.12], [0.1, 0.24], [0.05, 0.3]], [BRASS[1], BRASS[2], BRASS[3], BRASS[4]], { sides: 4, turn: Math.PI / 4, skin: 'flat', key: 0.4, light: 0.15, cavity: 0.15, capTone: BRASS[0] });
    s.blob(0, 0.34, 0, 0.055, 0.06, 0.055, BRASS[4], { sides: 5, rings: 2, jitter: 0, noise: 0.1, skin: 'flat' });
  };
  if (!broken) {
    panes(s, y + 0.05, y + 0.6, 0.17, 0.21, lit);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.tube([[sx * 0.185, y + 0.05, sz * 0.185], [sx * 0.225, y + 0.6, sz * 0.225]], [0.022, 0.022], 4, BRASS[2], { skin: 'flat', cap: 'none' });
    for (let side = 0; side < 4; side++) s.at(0, 0, 0, (side * Math.PI) / 2, () => s.box(0, y + 0.31, 0.205, 0.4, 0.022, 0.02, BRASS[2], { skin: 'flat' }));
    s.at(0, y + 0.6, 0, 0, roof);
    if (lit) s.light(0, y + 0.3, 0);
    // Flowers have come up at its foot.
    flowers(s, 0.46, 0, 0.5, 3, 0.24);
  } else {
    // Two bent posts, a shard of glass and the roof on the ground beside it.
    s.tube([[-0.185, y + 0.05, 0.185], [-0.25, y + 0.5, 0.26]], [0.022, 0.022], 4, BRASS[1], { skin: 'flat' });
    s.tube([[0.185, y + 0.05, -0.185], [0.2, y + 0.3, -0.3], [0.34, y + 0.42, -0.36]], [0.022, 0.022, 0.02], 4, BRASS[1], { skin: 'flat' });
    s.poly([[-0.17, y + 0.05, 0.19], [0.02, y + 0.05, 0.19], [-0.06, y + 0.3, 0.2], [-0.19, y + 0.36, 0.21]], DORMANT[1], { two: true, skin: 'flat' });
    s.at(0.66, 0.34, 0.3, { rz: -1.25, ry: 0.5 }, roof);
    mossPad(s, 0.1, 0.82, -0.05, 0.4, 0.3);
  }
  s.shadowBox(0, 0, 0, 0.7, broken ? 0.9 : 1.6, 0.7);
  return s.done();
}

// A bench two blocks long: two planks on a board at each end, a stretcher between.
export function homeBench(_v = 0, _d?: unknown, detail = 1) {
  const s = new Shape(8220, detail), wood = { skin: 'grain' as const, skip: '-y' };
  for (const [z, shade] of [[-0.155, 2], [0.155, 3]]) s.box(0, 0.44, z, 2, 0.11, 0.3, HONEY[shade], { ...wood, bevel: 0.018, top: HONEY[shade === 2 ? 3 : 2] });
  for (const x of [-0.72, 0.72]) {
    s.box(x, 0, 0, 0.11, 0.44, 0.52, HONEY[1], { ...wood, skip: '-y+y' });
    s.box(x + Math.sign(x) * 0.075, 0.2, 0, 0.05, 0.05, 0.05, HONEY[3], { skin: 'grain' });
  }
  s.box(0, 0.19, 0, 1.4, 0.08, 0.1, HONEY[0], wood);
  s.shadowBox(0, 0, 0, 2, 0.55, 0.6);
  return s.done();
}

// A dinner chair: a plank seat, a raked back of two slats under a top rail.
export function homeChair(_v = 0, _d?: unknown, detail = 1) {
  const s = new Shape(8230, detail), wood = { skin: 'grain' as const, skip: '-y' };
  for (const x of [-0.31, 0.31]) {
    s.box(x, 0, 0.3, 0.09, 0.45, 0.09, HONEY[1], { ...wood, skip: '-y+y' });
    s.at(x, 0, -0.3, { rx: -0.07 }, () => s.box(0, 0, 0, 0.09, 1.19, 0.09, HONEY[1], wood));
    s.box(x, 0.3, 0, 0.05, 0.07, 0.56, HONEY[0], wood);
  }
  s.box(0, 0.45, 0.02, 0.74, 0.07, 0.7, HONEY[2], { ...wood, bevel: 0.018, top: HONEY[3] });
  s.box(0, 0.72, -0.35, 0.56, 0.12, 0.045, HONEY[2], { skin: 'grain' });
  s.box(0, 0.9, -0.365, 0.56, 0.08, 0.045, HONEY[2], { skin: 'grain' });
  s.box(0, 1.07, -0.38, 0.72, 0.13, 0.06, HONEY[3], { skin: 'grain', bevel: 0.015 });
  s.shadowBox(0, 0, 0, 0.76, 1.2, 0.76);
  return s.done();
}
