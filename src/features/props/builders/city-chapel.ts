import * as A from '../arch.ts';
import { P } from '../palette.ts';
import { Shape, type MeshOptions, type Skin, type Tone } from '../shape.ts';

export type V3 = readonly [number, number, number];

export type XY = readonly [number, number];

export const fine = (s: Shape): boolean => s.detail >= 0.75;

export const [H0, H1, H2, H3] = A.HEARTH;

/** The stones a mason dresses finer and that catch the light: voussoirs, copings, caps, quoins. */
export const DRESSED = [H1, H2, H3, P.plasterLight] as const;

/** Stone in shade and damp: a soffit, the inside of a passage, the bed under paving. */
export const DAMP = [P.slate, P.iron, H0, H1] as const;

// ---------------------------------------------------------------- shared forms

/** One flat face through these points, shaded as the soft forms are. */
export function face(s: Shape, p: readonly V3[], toward: V3, tone: Tone, o: MeshOptions = {}): void {
  const tris: number[] = [];
  for (let k = 1; k < p.length - 1; k++) tris.push(0, k, k + 1);
  s.mesh(p.flat(), tris, tone, { smooth: false, light: 0.2, mottle: 0.2, cavity: 0.3, ...o, hints: p.flatMap(() => toward) });
}

export interface Cut {
  /** How long each stone is. Default 1.3. */
  stone?: number;
  /** How far one stone's shade moves from the next. Default 0.16. */
  vary?: number;
  skin?: Skin;
  moss?: number;
}

/** The middle of a profile, so each of its faces knows which way is out. */
export function middle(profile: readonly XY[]): XY {
  let q = 0, u = 0;
  for (const p of profile) { q += p[0] / profile.length; u += p[1] / profile.length; }
  return [q, u];
}

export const DRESS: MeshOptions = { crease: 0.5, light: 0.25, key: 0.3, mottle: 0.14, cavity: 0.4 };

/**
 * A moulding: `profile` ([out, up] from the line a to b, `out` the level way it faces) carried along the line and
 * cut into stones, each its own shade. Its ends lie exactly in the planes at a and b, so two runs meet with no gap
 * and no doubled part; `caps` closes an end that shows. 2 triangles a profile edge a stone.
 */
export function moulding(s: Shape, a: V3, b: V3, out: V3, profile: readonly XY[], tone: Tone, o: Cut & { caps?: 'start' | 'end' | 'both' } = {}): void {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(d[0], d[1], d[2]);
  const n = Math.max(1, Math.round(len / ((o.stone ?? 1.3) * (fine(s) ? 1 : 2))));
  const m = profile.length, [cq, cu] = middle(profile);
  const pts: number[] = [], hints: number[] = [], shifts: number[] = [], tris: number[] = [];
  const at = (t: number, [q, u]: XY): V3 => [a[0] + d[0] * t + out[0] * q, a[1] + d[1] * t + u, a[2] + d[2] * t + out[2] * q];
  for (let k = 0; k < n; k++) {
    const shift = (s.r() - 0.5) * 2 * (o.vary ?? 0.16), first = pts.length / 3;
    for (const t of [k / n, (k + 1) / n]) for (const p of profile) {
      pts.push(...at(t, p));
      hints.push(out[0] * (p[0] - cq), p[1] - cu, out[2] * (p[0] - cq));
      shifts.push(shift);
    }
    for (let i = 0; i < m - 1; i++) tris.push(first + i, first + i + 1, first + m + i + 1, first + i, first + m + i + 1, first + m + i);
  }
  s.mesh(pts, tris, tone, { ...DRESS, skin: o.skin ?? 'limestone', moss: o.moss ?? 0, hints, shifts });
  for (const [end, t, sign] of [['start', 0, -1], ['end', 1, 1]] as const)
    if (o.caps === end || o.caps === 'both') face(s, profile.map((p) => at(t, p)), [(d[0] / len) * sign, (d[1] / len) * sign, (d[2] / len) * sign], tone, { skin: o.skin ?? 'limestone' });
}

export interface Arc {
  /** The radius of the opening's curve, and the height of the circle's middle. */
  r: number;
  cy: number;
  /** The height the arch springs from. Below it the opening is straight. */
  spring: number;
  /** How wide the ring of voussoirs is. */
  ring: number;
}

const half = (r: number, dy: number): number => (Math.abs(dy) >= r ? 0 : Math.sqrt(r * r - dy * dy));

/**
 * The coursed wall round an arched opening, on a face toward +z at `z`: `reach` wide each side of the arch's
 * middle, from `bottom` to `top`. Below the springing it lays the two piers; above, each course runs in from the
 * wall's ends to just under the ring that `voussoirs` lays over its stepped ends. Where the arch lies flat the
 * courses are made thinner, so no block's corner shows in the opening.
 */
export function archWall(s: Shape, reach: number, bottom: number, top: number, z: number, arc: Arc, o: A.StoneOptions = {}): void {
  const course = o.course ?? 0.8, open = half(arc.r, arc.spring - arc.cy), outer = arc.r + arc.ring - 0.06;
  const lines = [bottom];
  if (arc.spring - bottom > 0.05) {
    const n = Math.max(1, Math.round((arc.spring - bottom) / course));
    for (let i = 1; i <= n; i++) lines.push(bottom + ((arc.spring - bottom) * i) / n);
  }
  for (let a = Math.max(bottom, arc.spring); a < top - 1e-6; ) {
    let e = top - (a + course) < course * 0.4 ? top : a + course;
    while (half(outer, e - arc.cy) < half(arc.r, a - arc.cy) - 0.05 && e - a > 0.3) e = a + (e - a) * 0.62;
    lines.push(e);
    a = e;
  }
  const lay = (x0: number, x1: number, a: number, e: number) => A.ashlar(s, (x0 + x1) / 2, a, z - 0.08, x1 - x0, e - a, 0.16, { ...o, course: 99, faces: '+z' });
  for (let c = 0; c < lines.length - 1; c++) {
    const a = lines[c], e = lines[c + 1];
    const inner = e <= arc.spring + 1e-6 ? open : Math.max(half(outer, e - arc.cy), half(arc.r, a - arc.cy) + 0.02);
    if (inner < 0.3) lay(-reach, reach, a, e);
    else if (reach - inner > 0.12) { lay(-reach, -inner, a, e); lay(inner, reach, a, e); }
  }
}

/**
 * A ring of voussoirs along an arc in a plane toward +z: `n` stones from the angle a0 to a1 (from +x toward +y)
 * round (0, cy), between the radii r and r + ring, their faces at z. Each is a pillow with its own shade, and the
 * keystone stands taller and proud. 10 triangles a stone, 2 at low detail.
 */
export function voussoirs(s: Shape, arc: Arc, a0: number, a1: number, n: number, z: number, o: { tone?: Tone; key?: number } = {}): void {
  const pts: number[] = [], hints: number[] = [], shifts: number[] = [], tris: number[] = [];
  const add = (t: number, rad: number, off: number, shift: number): number => {
    pts.push(Math.cos(t) * rad, arc.cy + Math.sin(t) * rad, z + off);
    hints.push(0, 0, 1);
    shifts.push(shift);
    return pts.length / 3 - 1;
  };
  const quad = (a: number, b: number, c: number, d: number) => tris.push(a, b, c, a, c, d);
  const rel = 0.05, ch = 0.06;
  for (let i = 0; i < n; i++) {
    const t0 = a0 + ((a1 - a0) * i) / n, t1 = a0 + ((a1 - a0) * (i + 1)) / n;
    const key = n % 2 === 1 && i === (n - 1) / 2;
    const r1 = arc.r + arc.ring + (key ? (o.key ?? 0.14) : i % 2 ? 0.05 : 0), lift = key ? 0.05 : 0;
    const shift = (s.r() - 0.5) * 0.4 + (key ? 0.12 : 0);
    const edge = [add(t0, arc.r, lift, shift), add(t1, arc.r, lift, shift), add(t1, r1, lift, shift), add(t0, r1, lift, shift)];
    if (!fine(s)) { quad(edge[0], edge[1], edge[2], edge[3]); continue; }
    const da = (ch / (arc.r + arc.ring / 2)) * Math.sign(a1 - a0);
    const top = [add(t0 + da, arc.r + ch, lift + rel, shift), add(t1 - da, arc.r + ch, lift + rel, shift), add(t1 - da, r1 - ch, lift + rel, shift), add(t0 + da, r1 - ch, lift + rel, shift)];
    quad(top[0], top[1], top[2], top[3]);
    for (let k = 0; k < 4; k++) quad(edge[k], edge[(k + 1) % 4], top[(k + 1) % 4], top[k]);
  }
  s.mesh(pts, tris, o.tone ?? DRESSED, { skin: 'limestone', crease: 0.4, light: 0.25, key: 0.3, mottle: 0.16, cavity: 0.55, hints, shifts });
}

/** The underside of an arch: its arc from a0 to a1 carried from z0 back to z1, in shade. */
export function barrel(s: Shape, arc: Arc, a0: number, a1: number, z0: number, z1: number, glow = 0, tone: Tone = DAMP): void {
  const n = fine(s) ? 10 : 5, pts: number[] = [], hints: number[] = [], tris: number[] = [];
  for (let k = 0; k <= n; k++) {
    const t = a0 + ((a1 - a0) * k) / n;
    for (const z of [z0, z1]) {
      pts.push(Math.cos(t) * arc.r, arc.cy + Math.sin(t) * arc.r, z);
      hints.push(-Math.cos(t), -Math.sin(t), 0);
    }
    if (k < n) tris.push(k * 2, k * 2 + 1, k * 2 + 3, k * 2, k * 2 + 3, k * 2 + 2);
  }
  s.mesh(pts, tris, tone, { skin: 'stone', hints, light: 0.1, mottle: 0.2, cavity: 0.3, glow });
}

// ---------------------------------------------------------------- the chapel

// The Order's chapel on its rise, to its sheet (assets-src/concept/5-order/chapel.webp): 10 wide, 14 deep, 13 to
// the top of its bellcote. Its brass doors are two leaves hinged at [-1.6, 0.6, 5.66] and [1.6, 0.6, 5.66].
const WHITE = [P.sand, P.plaster, P.plasterLight, P.ivory] as const;

const CHALK = [P.tealDark, P.teal, P.tealLight, P.tealPale] as const;

const BRASS = [P.oak, P.ochre, P.gold, P.butter] as const;

const GILT = [P.ochre, P.gold, P.butter, P.lemon] as const;

const CHAPEL = { wall: 4.1, front: 5.5, back: -3.6, foot: 0.6, eave: 6.3, ridge: 8.95, apse: -3.45 } as const;

/**
 * A stepped buttress against a wall that faces +z, its middle at x: three stages, each narrower and shallower than
 * the one under it, each with a weathered slope on its top. 30 triangles.
 */
function buttress(s: Shape, x: number, top: number): void {
  const stages = [[1.15, 0.9, 0, 0.34 * top], [0.9, 0.6, 0.34 * top, 0.66 * top], [0.7, 0.32, 0.66 * top, 0.92 * top]];
  stages.forEach(([w, out, y0, y1], i) => {
    const next = i < 2 ? stages[i + 1][1] : 0, y2 = i < 2 ? y1 + 0.3 : top, hw = w / 2;
    const pts: number[] = [], hints: number[] = [], tris: number[] = [];
    for (const sx of [-1, 1]) for (const [q, y] of [[0, y0], [out, y0], [out, y1], [next, y2], [0, y2]]) { pts.push(x + sx * hw, y, q); hints.push(sx * 2, y > y1 ? 1 : 0, q > 0 ? 1 : 0); }
    // The front, the slope, and the two cheeks.
    tris.push(1, 6, 7, 1, 7, 2, 2, 7, 8, 2, 8, 3);
    for (const k of [0, 5]) tris.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 3, k + 4);
    s.mesh(pts, tris, DRESSED, { skin: 'limestone', crease: 0.5, hints, light: 0.3, key: 0.35, mottle: 0.22, cavity: 0.45, moss: 0.1 });
  });
}

/** A round-headed window of amber glass in a ring of dressed stone, on a wall that faces +z: `w` wide, `h` to its crown, its sill at y. */
function chapelWindow(s: Shape, x: number, y: number, w: number, h: number): void {
  const r = w / 2, spring = y + h - r, n = fine(s) ? 8 : 4;
  s.at(x, 0, 0, 0, () => {
    const pts: number[] = [-r, y, 0.03, r, y, 0.03, r, spring, 0.03, -r, spring, 0.03, 0, spring, 0.03], tris = [0, 1, 2, 0, 2, 3];
    for (let k = 0; k <= n; k++) {
      pts.push(Math.cos((k * Math.PI) / n) * r, spring + Math.sin((k * Math.PI) / n) * r, 0.03);
      if (k > 0) tris.push(4, 4 + k, 5 + k);
    }
    s.mesh(pts, tris, [P.ochre, P.gold, P.lamp, P.lampHot], { skin: 'flat', smooth: false, hints: pts.map((_, i) => (i % 3 === 2 ? 1 : 0)), glow: 1, light: 0, mottle: 0.3, cavity: 0 });
    // Its leads, its stone ring and jambs, and a sill that sheds the rain.
    A.timber(s, [0, y, 0.06], [0, y + h, 0.06], 0.07, [P.oak, P.ochre]);
    A.timber(s, [-r, spring - 0.1, 0.06], [r, spring - 0.1, 0.06], 0.07, [P.oak, P.ochre]);
    voussoirs(s, { r, cy: spring, spring, ring: 0.24 }, Math.PI, 0, 7, 0.07);
    for (const side of [-1, 1]) face(s, [[side * r, y, 0.12], [side * (r + 0.24), y, 0.12], [side * (r + 0.24), spring, 0.12], [side * r, spring, 0.12]], [0, 0, 1], DRESSED, { skin: 'limestone' });
    moulding(s, [-r - 0.34, 0, 0], [r + 0.34, 0, 0], [0, 0, 1], [[0, y - 0.22], [0.2, y - 0.16], [0.2, y - 0.04], [0, y + 0.02]], DRESSED, { stone: 9, caps: 'both' });
    s.light(0, y + h * 0.5, 0.6);
  });
}

/** One leaf of the brass door, hinged at the pen and reaching 1.6 toward the doorway's middle: `side` is the jamb it hangs on. */
function chapelLeaf(s: Shape, side: number): void {
  const pts: number[] = [0, 0, 0, -side * 1.6, 0, 0, -side * 1.6, 4.4, 0], n = fine(s) ? 8 : 4;
  for (let i = 1; i <= n; i++) { const a = (i * Math.PI) / (2 * n); pts.push(-side * (1.6 - 1.6 * Math.sin(a)), 2.8 + 1.6 * Math.cos(a), 0); }
  const tris: number[] = [];
  for (let k = 1; k < pts.length / 3 - 1; k++) tris.push(0, k, k + 1);
  for (const sign of [1, -1]) s.mesh(pts, tris, BRASS, { skin: 'flat', smooth: false, hints: pts.map((_, i) => (i % 3 === 2 ? sign : 0)), light: 0, key: 0.5, mottle: 0.25, cavity: 0.2 });
  // Raised stiles, a rail at the springing, and a ring to pull.
  for (const x of [0.12, 0.8, 1.48]) A.timber(s, [-side * x, 0.05, 0.03], [-side * x, 2.8 + Math.sqrt(Math.max(0, 2.56 - (1.6 - x) ** 2)) - 0.05, 0.03], 0.12, GILT, { height: 0.05, skin: 'flat' });
  A.timber(s, [-side * 0.1, 2.75, 0.035], [-side * 1.5, 2.75, 0.035], 0.12, GILT, { height: 0.05, skin: 'flat' });
  const ring: V3[] = [];
  for (let i = 0; i <= 8; i++) ring.push([-side * 1.22 + 0.14 * Math.cos((i * Math.PI) / 4), 1.55 + 0.14 * Math.sin((i * Math.PI) / 4), 0.09]);
  s.tube(ring, ring.map(() => 0.028), 3, P.butter, { cap: 'none', skin: 'flat' });
}

function chapelFixed(s: Shape): void {
  const C = CHAPEL, stone: A.StoneOptions = { tone: A.HEARTH, vary: 0.25, chip: 0.15 };
  const masonry = s.mark();
  // The nave: lime-washed walls on a stone foot, three windows a side between four buttresses.
  for (const side of [-1, 1]) s.at(0, 0, 0, (side * Math.PI) / 2, () => {
    // Along this wall x runs toward the front on one side and toward the apse on the other.
    const at = (z: number) => -side * z;
    face(s, [[at(C.back), C.foot, C.wall], [at(C.front), C.foot, C.wall], [at(C.front), C.eave, C.wall], [at(C.back), C.eave, C.wall]], [0, 0, 1], WHITE, { skin: 'plaster', light: 0.1, key: 0.15 });
    A.ashlar(s, at((C.back + C.front) / 2), 0, C.wall, C.front - C.back, C.foot, 0.2, { ...stone, course: 99, long: [1.3, 2], faces: '+z+y' });
    for (const z of [-3.0, -0.2, 2.6, 5.05]) s.at(at(z), 0, C.wall, 0, () => buttress(s, 0, 5.75));
    for (const z of [-1.6, 1.2, 3.85]) s.at(0, 0, C.wall, 0, () => chapelWindow(s, at(z), 2.05, 1.2, 2.5));
  });
  // The front: the doorway in its stone arch, the rising sun over it, a buttress at each corner, three steps.
  A.wall(s, 0, C.foot, C.front, 2 * C.wall, C.eave - C.foot, { tone: WHITE, plinth: 0, frame: 'none', patches: 0, moss: 0, stains: false, stone, openings: [{ kind: 'arch', x: 0, y: 0, w: 3.2, h: 4.4, inside: 0.9 }] });
  face(s, [[-C.wall, C.eave, C.front], [C.wall, C.eave, C.front], [0, C.ridge, C.front]], [0, 0, 1], WHITE, { skin: 'plaster', light: 0.1, key: 0.15 });
  for (const x of [-3.5, 3.5]) s.at(x, 0, C.front, 0, () => buttress(s, 0, 5.75));
  A.ashlar(s, 0, 0, C.front, 2 * C.wall + 0.4, C.foot, 0.2, { ...stone, course: 99, long: [1.3, 2], faces: '+z+y' });
  A.steps(s, 0, 0, C.front + 0.12, 5.1, C.foot, 1.35, { n: 3, stone });
  const sun: number[] = [0, 5.72, C.front + 0.07], rays: number[] = [];
  for (let k = 0; k <= 6; k++) { sun.push(Math.cos((k * Math.PI) / 6) * 0.62, 5.72 + Math.sin((k * Math.PI) / 6) * 0.62, C.front + 0.07); if (k > 0) rays.push(0, k, k + 1); }
  s.mesh(sun, rays, GILT, { skin: 'flat', smooth: false, hints: sun.map((_, i) => (i % 3 === 2 ? 1 : 0)), light: 0, key: 0.4, cavity: 0 });
  for (let k = 0; k < 5; k++) {
    const a = ((k + 1) * Math.PI) / 6, c = Math.cos(a), q = Math.sin(a);
    A.timber(s, [c * 0.86, 5.72 + q * 0.86, C.front + 0.06], [c * 1.5, 5.72 + q * 1.5, C.front + 0.06], 0.11, GILT, { height: 0.04, skin: 'flat' });
  }
  // The back of the nave, where the apse takes over.
  face(s, [[-C.wall, 0, C.back], [C.wall, 0, C.back], [C.wall, C.eave, C.back], [0, C.ridge, C.back], [-C.wall, C.eave, C.back]], [0, 0, -1], WHITE, { skin: 'plaster', light: 0.1 });

  // The apse: a round drum under a gilded dome.
  s.lathe(0, 0, C.apse, [[3.5, 0], [3.5, 0.5], [3.38, C.foot], [3.38, 6.5]], WHITE, { sides: 20, skin: 'plaster', cap: false, light: 0.1, key: 0.2, mottle: 0.2 });
  s.lathe(0, 6.4, C.apse, [[3.38, 0], [3.56, 0.14], [3.56, 0.42], [3.4, 0.6], [3.3, 0.62]], A.HEARTH, { sides: 20, skin: 'limestone', cap: false, light: 0.3, key: 0.3 });
  const dome: XY[] = [];
  for (let k = 0; k <= 6; k++) dome.push([3.34 * Math.cos((k * Math.PI) / 12), 3.34 * Math.sin((k * Math.PI) / 12)]);
  s.lathe(0, 7, C.apse, dome, GILT, { sides: 20, skin: 'flat', light: 0.3, key: 0.55, mottle: 0.2, cavity: 0.15 });
  if (fine(s)) for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4, rib: V3[] = [];
    for (let i = 0; i <= 4; i++) rib.push([3.37 * Math.cos((i * Math.PI) / 8) * Math.cos(a), 7 + 3.37 * Math.sin((i * Math.PI) / 8), C.apse + 3.37 * Math.cos((i * Math.PI) / 8) * Math.sin(a)]);
    s.tube(rib, rib.map(() => 0.04), 3, P.butter, { cap: 'none', skin: 'flat' });
  }
  s.lathe(0, 10.3, C.apse, [[0.2, 0], [0.12, 0.12], [0.16, 0.26], [0, 0.42]], GILT, { sides: 6, skin: 'flat', key: 0.5 });
  s.weather(masonry, { moss: 0.5, wear: 0.15 });

  // The roof: chalky teal, laid in long panels with a seam between each.
  const over = 0.35, z0 = C.back, z1 = C.front + over, panels = fine(s) ? 9 : 3, eave = C.wall + over, y0 = C.eave - 0.12;
  for (const side of [-1, 1]) {
    const pts: number[] = [], shifts: number[] = [], tris: number[] = [];
    for (let k = 0; k < panels; k++) {
      const a = z0 + ((z1 - z0) * k) / panels, b = z0 + ((z1 - z0) * (k + 1)) / panels, i = pts.length / 3, shift = (s.r() - 0.5) * 0.22;
      pts.push(side * eave, y0, a, side * eave, y0, b, 0, C.ridge + 0.12, b, 0, C.ridge + 0.12, a);
      shifts.push(shift, shift, shift, shift);
      tris.push(i, i + 1, i + 2, i, i + 2, i + 3);
      if (fine(s) && k > 0) A.timber(s, [side * eave, y0 + 0.05, a], [0, C.ridge + 0.17, a], 0.07, [P.tealDark, P.teal], { height: 0.05, skin: 'flat' });
    }
    s.mesh(pts, tris, CHALK, { skin: 'plaster', smooth: false, hints: pts.map((_, i) => [side * 0.6, 1, 0][i % 3]), light: 0.2, key: 0.3, mottle: 0.3, cavity: 0.2, shifts });
    face(s, [[side * eave, y0, z0], [side * eave, y0, z1], [side * eave, y0 - 0.2, z1], [side * eave, y0 - 0.2, z0]], [side, 0, 0], [P.tealDeep, P.tealDark, P.teal], { skin: 'flat' });
    face(s, [[side * eave, y0, z1], [0, C.ridge + 0.12, z1], [0, C.ridge - 0.1, z1], [side * eave, y0 - 0.2, z1]], [0, 0, 1], [P.tealDeep, P.tealDark, P.teal], { skin: 'flat' });
    face(s, [[side * eave, y0 - 0.2, z0], [side * eave, y0 - 0.2, z1], [side * C.wall, C.eave - 0.1, z1], [side * C.wall, C.eave - 0.1, z0]], [0, -1, 0], [P.tealDeep, P.tealDark], { skin: 'flat', light: 0 });
  }
  s.tube([[0, C.ridge + 0.14, z0], [0, C.ridge + 0.14, z1 + 0.04]], [0.11, 0.11], 4, [P.tealDark, P.teal], { cap: 'end', turn: Math.PI / 4 });

  // The bellcote over the front gable: an arch on two piers, the brass bell in it, and its own little roof.
  const arc: Arc = { r: 0.72, cy: 10.55, spring: 10.55, ring: 0.26 }, reach = 1.2, base = 7.6, crown = 11.75, depth = 0.42, zc = C.front - depth;
  for (const turn of [0, Math.PI]) s.at(0, 0, zc, turn, () => {
    archWall(s, reach, base, crown, depth, arc, { tone: DRESSED, course: 0.75, long: [0.5, 0.9], vary: 0.14, chip: 0.1 });
    voussoirs(s, arc, Math.PI, 0, 7, depth + 0.05, { key: 0.1 });
  });
  for (const side of [-1, 1]) {
    face(s, [[side * reach, base, zc - depth], [side * reach, base, zc + depth], [side * reach, crown, zc + depth], [side * reach, crown, zc - depth]], [side, 0, 0], DRESSED, { skin: 'limestone' });
    face(s, [[side * arc.r, base, zc - depth], [side * arc.r, base, zc + depth], [side * arc.r, arc.spring, zc + depth], [side * arc.r, arc.spring, zc - depth]], [-side, 0, 0], [H0, H1, H2], { skin: 'limestone' });
    // Its roof, gable to the front.
    const eaveX = reach + 0.28, top = crown + 1.2;
    face(s, [[side * eaveX, crown, zc - depth - 0.25], [side * eaveX, crown, zc + depth + 0.25], [0, top, zc + depth + 0.25], [0, top, zc - depth - 0.25]], [side, 1, 0], CHALK, { skin: 'plaster', light: 0.2, key: 0.3 });
    for (const e of [-1, 1]) face(s, [[side * eaveX, crown, zc + e * (depth + 0.25)], [0, top, zc + e * (depth + 0.25)], [0, top - 0.2, zc + e * (depth + 0.25)], [side * eaveX, crown - 0.16, zc + e * (depth + 0.25)]], [0, 0, e], [P.tealDeep, P.tealDark, P.teal], { skin: 'flat' });
    face(s, [[side * eaveX, crown - 0.16, zc - depth - 0.25], [side * eaveX, crown - 0.16, zc + depth + 0.25], [side * reach, crown, zc + depth + 0.25], [side * reach, crown, zc - depth - 0.25]], [0, -1, 0], [P.tealDeep, P.tealDark], { skin: 'flat', light: 0 });
  }
  for (const e of [-1, 1]) face(s, [[-reach, crown, zc + e * depth], [reach, crown, zc + e * depth], [0, crown + 1.05, zc + e * depth]], [0, 0, e], DRESSED, { skin: 'limestone' });
  barrel(s, arc, Math.PI, 0, zc - depth - 0.05, zc + depth + 0.05, 0, [H0, H1, H2]);
  A.timber(s, [-arc.r, 10.95, zc], [arc.r, 10.95, zc], 0.2);
  s.lathe(0, 9.75, zc, [[0.5, 0], [0.44, 0.08], [0.33, 0.36], [0.29, 0.72], [0.2, 0.94], [0.08, 1.08], [0.07, 1.2]], BRASS, { sides: 8, skin: 'flat', cap: false, light: 0.2, key: 0.6, mottle: 0.15 });
  s.shadowBox(0, 0, (C.back + C.front) / 2, 2 * C.wall, C.eave + 1, C.front - C.back);
  s.shadowBlob(0, 6.5, C.apse, 3.4, 3.6, 3.4);
  s.shadowBox(0, 0, C.apse, 5, 6.5, 6.4);
}

/** The chapel with its doors shut. */
export function cityChapel(_v = 0, _def?: unknown, detail = 1) {
  const s = new Shape(9310, detail);
  chapelFixed(s);
  for (const side of [-1, 1]) s.at(side * 1.6, CHAPEL.foot, 5.66, 0, () => chapelLeaf(s, side));
  return s.done();
}

/** The chapel in parts, for a door that opens: turn the left leaf toward -PI/2 and the right toward PI/2 about y, at their hinges. */
export function cityChapelParts(detail = 1) {
  const part = (draw: (s: Shape) => void) => { const s = new Shape(9310, detail); draw(s); return s.done(); };
  return { fixed: part(chapelFixed), left: part((s) => chapelLeaf(s, -1)), right: part((s) => chapelLeaf(s, 1)) };
}
