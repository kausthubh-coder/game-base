import { P, RAMP } from '../palette.ts';
import { Shape } from '../shape.ts';

export const WOOD = RAMP.plank;

export const WALL = [P.burlapLight, P.plaster, P.plasterLight];

export const STONE = [0x9c91a7, 0xdec398, 0xf4deb2];

type Point = [number, number, number];

export function softBox(s: Shape, ...args: Parameters<Shape['roundBox']>) {
  if (s.detail >= .75) { s.roundBox(...args); return; }
  const [x, y, z, w, h, d, tone, options] = args;
  s.box(x, y, z, w, h, d, tone, { bevel: Math.min(.04, w / 4, h / 4, d / 4), skin: options?.skin });
}

export function plank(s: Shape, x: number, y: number, z: number, w: number, h: number, d: number) {
  s.box(x, y, z, w, h, d, WOOD, { bevel: 0, skin: 'grain' });
}

export function beam(s: Shape, a: Point, b: Point, r = .09) {
  s.sweep([a, b], [r, r], WOOD, { sides: 6, steps: 1, cap: 'none', skin: 'grain', lump: .02 });
  // Flat cut ends avoid the extra rounded rings of a branch cap.
  const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const axis = b.map((n, i) => (n - a[i]) / length);
  const u = Math.abs(axis[1]) < .9 ? [-axis[2], 0, axis[0]] : [0, -axis[2], axis[1]];
  const norm = Math.hypot(...u); for (let i = 0; i < 3; i++) u[i] /= norm;
  const v = [axis[1] * u[2] - axis[2] * u[1], axis[2] * u[0] - axis[0] * u[2], axis[0] * u[1] - axis[1] * u[0]];
  for (const centre of [a, b]) s.poly(Array.from({ length: 6 }, (_, i) => centre.map((n, j) => n + r * (u[j] * Math.cos(i * Math.PI / 3) + v[j] * Math.sin(i * Math.PI / 3))) as Point), P.plankLight, { two: true, skin: 'grain' });
}

// The same sampled surface seats patches and stitching on the canvas.
function canvasY(x: number, z: number) {
  const slope = 1 - Math.abs(x / 1.35);
  const span = Math.cos(Math.PI * z / 3.5);
  const fold = Math.sin(z * 4.6 + slope * 2.8) + .4 * Math.sin(z * 8.5 - slope * 3);
  return .17 + 2.30 * slope ** 1.12 - .23 * span * slope
    + .105 * fold * Math.sin(Math.PI * slope)
    + .065 * (1 - slope) * Math.sin(z * 5.4 + .7);
}

// Interpolate the same triangle used by the roof mesh. Analytic heights alone let
// a small repair intersect a coarse panel, especially at low quality.
function tentSurface(s: Shape, x: number, z: number) {
  const nx = s.detail < .75 ? 8 : 16, nz = s.detail < .75 ? 6 : 12;
  const u = (x / 2.7 + .5) * nx, v = (z / 3.5 + .5) * nz;
  const i = Math.min(nx - 1, Math.max(0, Math.floor(u)));
  const j = Math.min(nz - 1, Math.max(0, Math.floor(v)));
  const fx = u - i, fz = v - j;
  const h = (di: number, dj: number) => canvasY(((i + di) / nx - .5) * 2.7, ((j + dj) / nz - .5) * 3.5);
  return fx >= fz
    ? h(0, 0) * (1 - fx) + h(1, 0) * (fx - fz) + h(1, 1) * fz
    : h(0, 0) * (1 - fz) + h(1, 1) * fx + h(0, 1) * (fz - fx);
}

function tentRoof(s: Shape) {
  const nx = s.detail < .75 ? 8 : 16, nz = s.detail < .75 ? 6 : 12;
  const points: number[] = [], tris: number[] = [], hints: number[] = [], uv: number[] = [], shifts: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = (i / nx - .5) * 2.7, z = (j / nz - .5) * 3.5;
    points.push(x, canvasY(x, z), z); hints.push(Math.sign(x) * .6, 1, 0); uv.push(z, Math.abs(x));
    shifts.push(.19 * Math.sin(z * 4.6 + (1 - Math.abs(x / 1.35)) * 2.8) + .08 * Math.cos(z * 2 - x * 3));
    if (i < nx && j < nz) { const a = j * (nx + 1) + i; tris.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); }
  }
  const canvas = [P.burlap, P.burlapLight, P.sand, P.plasterLight];
  s.mesh(points, tris, canvas, { hints, uvs: uv, skin: 'plaster', cavity: .4, mottle: .3, shifts });
  // Even the 'flat' skin adds the outdoor sky tint. Sheltered cloth uses the
  // shared material's Lambert path to retain its warm palette in daylight.
  s.mesh(points.map((v, i) => i % 3 === 1 ? v - .014 : v), tris, [P.clay, P.peach, P.cream], { hints: hints.map(v => -v), cavity: .08, light: 0, mottle: .3, shifts });
  s.shadowBox(0, .12, 0, 2.7, 2.35, 3.5);
}

export function homeBedroll(v: number, _def: unknown, detail = 1) {
  const s = new Shape(9101, detail);
  if (v === 0) { if (s.detail < .75) s.box(0, 0, 0, 1, .12, 2, WALL, { bevel: .04, skin: 'flat' }); else softBox(s, 0, 0, 0, 1, .12, 2, WALL, { skin: 'flat', round: .04 }); s.box(0, .12, .3, 1, .025, .7, P.rust, { skin: 'flat' }); }
  else {
    s.sweep([[-.5, .23, 0], [.5, .23, 0]], [.23, .23], WALL, { sides: 8, steps: 1, skin: 'flat' });
    for (const x of [-.3, .3]) s.tube([[x - .04, .23, 0], [x + .04, .23, 0]], [.24, .24], 8, P.timber, { cap: 'none', skin: 'grain' });
  }
  s.shadowBox(0, 0, 0, 1, .12, v ? .5 : 2); return s.done();
}

export function drawTent(s: Shape, part: 'all' | 'cloth' | 'frame' | 'furniture') {
  const cloth = part === 'all' || part === 'cloth';
  if (cloth)
  tentRoof(s);
  if (part === 'all' || part === 'frame') {
  for (const z of [-1.65, 1.65]) {
    beam(s, [-1.25, .05, z], [.1, 2.55, z]); beam(s, [1.25, .05, z], [-.1, 2.55, z]);
    for (const x of [-1.42, 1.42]) { plank(s, x, 0, z * 1.15, .12, .28, .12); s.tube([[x, .2, z * 1.15], [x * .75, .5, z]], [.018, .018], 5, P.burlap, { cap: 'none' }); }
  }
  s.sweep([[0, 2.20, -1.8], [0, 1.97, 0], [0, 2.20, 1.8]], [.075, .075, .075], WOOD, { sides: 6, steps: 2, cap: 'none', skin: 'grain', lump: .01 });
  for (const z of [-1.66, 1.66]) for (let i = 0; i < 4; i++) {
    s.tube([[-.13, 2.23 + i * .055, z], [.13, 2.23 + i * .055, z]], [.12, .12], 6, P.burlapLight, { cap: 'none' });
  }
  }
  if (cloth) {
  // The back wall has hanging folds too; a single triangle reads as a hard panel.
  for (let i = 0; i < 8; i++) {
    const x0 = -1.2 + i * .3, x1 = x0 + .3;
    const edge = (x: number): Point => [x, .12, -1.7 + .055 * Math.cos(x * Math.PI / .3)];
    s.poly([edge(x0), edge(x1), [0, 2.4, -1.7]], [P.clay, P.peach, P.cream], { two: true });
  }
  // Tied-back flaps preserve the open triangular entrance.
  for (const sign of [-1, 1]) {
    // Gathered canvas at the tie, opening again into a loose hem at the ground.
    const rows = [[1.28, .89, .1], [1.08, .77, .5], [.84, .75, 1.12], [.66, .38, 1.4], [.42, .10, 1.85], [.08, 0, 2.4]];
    const points: number[] = [], hints: number[] = [], tris: number[] = [];
    // Six samples across three half-waves retain the folds. The previous four
    // samples landed exactly on every zero of sin(4*pi*t), flattening the flap.
    const columns = 6;
    for (let j = 0; j < rows.length; j++) for (let i = 0; i <= columns; i++) {
      const [outer, inner, y] = rows[j], t = i / columns;
      points.push(sign * (outer + (inner - outer) * t), y - .14 * Math.sin(t * Math.PI) * Math.sin(y / 2.4 * Math.PI), 1.76 + (.065 + .07 * Math.abs(y - 1.12)) * Math.sin(t * Math.PI * 3));
      hints.push(0, 0, 1);
      if (j < rows.length - 1 && i < columns) { const k = j * (columns + 1) + i; tris.push(k, k + 1, k + columns + 2, k, k + columns + 2, k + columns + 1); }
    }
    s.mesh(points, tris, [P.burlap, P.burlapLight, P.plasterLight], { hints, skin: 'plaster', cavity: .35 });
    s.mesh(points, tris, [P.burlap, P.burlapLight], { hints: hints.map(v => -v), skin: 'plaster' });
    for (const y of [1.08, 1.13]) s.tube([[sign * .64, y, 1.81], [sign * .8, y, 1.81]], [.022, .022], 5, P.burlap, { cap: 'none' });
  }
  }
  if (part === 'all' || part === 'furniture') {
  // A thick mattress and folded quilt sit in the visible left half of the doorway.
  softBox(s, -.38, .02, .54, .94, .22, 2, [P.burlap, P.sand, P.plasterLight], { round: .09, skin: 'plaster' });
  softBox(s, -.38, .24, .35, .95, .10, .85, [P.rust, P.burlap, P.burlapLight], { round: .045, skin: 'plaster' });
  softBox(s, -.38, .24, 1.24, .76, .15, .38, [P.burlapLight, P.sand, P.plasterLight], { round: .07, skin: 'plaster' });
  s.at(-.30, 0, .38, 0, () => {
    softBox(s, .67, .02, 1.05, .65, .48, .65, WOOD, { round: .04, skin: 'grain' });
    s.box(.67, .50, 1.05, .68, .09, .68, WOOD, { bevel: .025, skin: 'grain' });
    for (const x of [.45, .89]) s.box(x, .03, 1.40, .065, .55, .035, P.timber, { skin: 'flat' });
    s.box(.67, .38, 1.42, .10, .15, .04, P.ochre, { skin: 'flat' });
    for (const y of [.18, .34]) s.box(.67, y, 1.382, .59, .012, .008, P.oakDark, { skin: 'grain' });
  });
  // Bring the lantern forward into the opening, clear of the near roof slope.
  s.at(-.25, 0, .14, 0, () => {
  // Amber glass stays below the exposure that washes a tiny pane white.
  s.lathe(.15, 1.39, 1.6, [[.10, 0], [.13, .04], [.13, .27], [.08, .30]], [P.ochre, P.gold, P.lamp], { sides: 6, glow: .36, skin: 'flat' });
  for (const y of [1.35, 1.69]) s.box(.15, y, 1.6, .29, .055, .29, P.timber, { skin: 'grain' });
  for (const x of [.025, .275]) for (const z of [1.475, 1.725])
    s.box(x, 1.39, z, .035, .31, .035, P.timber, { skin: 'grain' });
  s.cone(.15, 1.75, 1.6, .18, .10, 6, P.timber, { skin: 'grain' });
  s.light(.15, 1.55, 1.6);
  beam(s, [.15, 1.85, 1.6], [.25, 2.4, 1.6], .018);
  });
  }
  if (cloth) {
  // Subdivided repairs follow the cloth instead of cutting through it as flat quads.
  for (const [cx, cz, tone] of [[.87, .38, P.burlap], [-.9, -.45, P.rust]]) {
    const points: number[] = [], tris: number[] = [], hints: number[] = [], uv: number[] = [];
    for (let j = 0; j <= 6; j++) for (let i = 0; i <= 4; i++) {
      const x = cx + (i / 4 - .5) * .39 + .035 * Math.sin(j * 1.6), z = cz + (j / 6 - .5) * .48 + .025 * Math.sin(i * 2);
      points.push(x, tentSurface(s, x, z) + .028, z); hints.push(Math.sign(cx), 1, 0); uv.push(x, z);
      if (i < 4 && j < 6) { const k = j * 5 + i; tris.push(k, k + 1, k + 6, k, k + 6, k + 5); }
      if ((i === 0 || i === 4 || j === 0 || j === 6) && (i + j) % 2 === 0) {
        s.tube([[x - .025, tentSurface(s, x - .025, z) + .045, z], [x + .025, tentSurface(s, x + .025, z) + .045, z]], [.009, .009], 3, P.burlap, { cap: 'none' });
      }
    }
    s.mesh(points, tris, [P.burlap, tone, P.burlapLight], { hints, uvs: uv, skin: 'plaster', mottle: .24, cavity: .3 });
  }

  }
}

// A painted lantern bounce uses the existing dusk-driven vertex channel. It is
// baked once, stays inside this prop, and adds neither lights nor frame work.
export function finishTent(s: Shape) {
  const geometry = s.done();
  const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal'), fx = geometry.getAttribute('aFx');
  for (let i = 0; i < p.count; i++) {
    if (fx.getY(i) > 0) continue; // Preserve the glass itself.
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(x) > 1.32 || z < -1.73 || z > 1.8 || y > 2.4) continue;
    // Cloth blocks light from reaching its outward-facing side.
    if (Math.abs(x) > .5 && y > .45 && x * n.getX(i) > 0) continue;
    const dx = -.1 - x, dy = 1.55 - y, dz = 1.74 - z;
    const distance2 = dx * dx + dy * dy + dz * dz;
    const facing = Math.max(0, (dx * n.getX(i) + dy * n.getY(i) + dz * n.getZ(i)) / Math.max(.1, Math.sqrt(distance2)));
    fx.setY(i, .35 * facing / (1 + .16 * distance2));
  }
  return geometry;
}

export function homeTent(_v: number, _def: unknown, detail = 1) {
  const s = new Shape(9110, detail); drawTent(s, 'all'); return finishTent(s);
}

export function homeFire(_v: number, _def: unknown, detail = 1) {
  const s = new Shape(9120, detail);
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; s.rock(Math.cos(a) * 1.18, 0, Math.sin(a) * 1.18, .62, .4, .62, STONE, { level: 2, skin: 'rock' }); }
  for (const turn of [-.6, .7]) s.at(0, 0, 0, turn, () => s.sweep([[-.7, .16, 0], [.7, .16, 0]], [.15, .13], [P.umber, P.bark], { sides: 8, steps: 1, skin: 'bark' }));
  s.lathe(0, .08, 0, [[.5, 0], [.4, .1], [.15, .14]], [P.rust, P.lamp], { sides: 12, glow: 1, skin: 'flat' }); s.light(0, .45, 0);
  return s.done();
}
