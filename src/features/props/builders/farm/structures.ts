// The lab's one-tile carpentry, with headroom for the campaign's two-block hero.
import { P, RAMP } from '../../palette.ts';
import type { Shape, Tone } from '../../shape.ts';

export function board(s: Shape, x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone = RAMP.plank) {
  s.box(x, y, z, w, h, d, tone, { skin: 'grain' });
}

export const EAVES = 2.08;
export function roofPosts(s: Shape) {
  for (const x of [-0.445, 0.445]) {
    for (const z of [-0.435, 0.435]) board(s, x, 0, z, 0.075, EAVES, 0.075, P.timber);
    board(s, x, EAVES - 0.09, 0, 0.09, 0.09, 0.98);
  }
}

// Ridged straw bundles, with uneven toes at the drip edge and binding at the crest.
export function thatch(s: Shape) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 0.174;
      const toe = 0.52 + [0, 0.014, -0.008, 0.019, 0.002, -0.012][i]!;
      const straw = [P.ochre, P.gold, P.butter, P.gold, P.ochre, P.gold][i]!;
      s.poly([[x - 0.089, 0.34, 0], [x + 0.089, 0.34, 0], [x + 0.087, 0.068, side * toe], [x - 0.087, 0.055, side * toe]],
        straw, { toward: [0, 1, side], skin: 'thatch' });
      s.poly([[x - 0.087, 0.055, side * toe], [x + 0.087, 0.068, side * toe], [x + 0.08, 0, side * toe], [x - 0.083, 0.009, side * toe]],
        P.ochre, { toward: [0, 0, side], skin: 'thatch' });
    }
    s.poly([[-0.52, 0, side * 0.52], [0.52, 0, side * 0.52], [0.52, 0.27, 0], [-0.52, 0.27, 0]], P.ochre, { toward: [0, -1, -side], skin: 'thatch' });
    s.poly([[side * 0.519, 0.01, -0.52], [side * 0.519, 0.33, 0], [side * 0.519, 0.01, 0.52]], P.ochre, { toward: [side, 0, 0], skin: 'thatch' });
  }
  board(s, 0, 0.306, 0, 1.07, 0.052, 0.085, P.plankDark);
  for (const x of [-0.32, 0.32]) s.box(x, 0.31, 0, 0.055, 0.055, 0.102, P.burlapLight);
}

export function bridge(s: Shape) {
  for (const x of [-0.31, 0.31]) board(s, x, 0, 0, 0.105, 0.105, 1, P.timber);
  for (let i = 0; i < 6; i++)
    board(s, s.rr(-0.012, 0.012), 0.105, (i - 2.5) / 6, 0.88, 0.072, 0.158, [P.plank, P.plankLight, P.plankPale][i % 3]!);
  for (const z of [-0.41, 0.41]) board(s, -0.395, 0.13, z, 0.075, 0.51, 0.075, P.timber);
  board(s, -0.395, 0.60, 0, 0.085, 0.065, 0.97);
}

export function gateFrame(s: Shape) {
  for (const x of [-0.425, 0.425]) {
    board(s, x, 0, 0, 0.135, 1.0, 0.18, P.timber);
    s.box(x, 0.80, 0, 0.15, 0.07, 0.19, P.iron);
  }
  board(s, 0, 0.93, 0, 0.995, 0.085, 0.19);
}

export function shutter(s: Shape) {
  for (let i = 0; i < 3; i++) board(s, 0, i * 0.144, 0, 0.76, 0.142, 0.09, i === 1 ? P.plankLight : P.plank);
  for (const x of [-0.25, 0.25]) s.box(x, 0.013, 0.055, 0.063, 0.42, 0.025, P.iron);
  s.box(0, 0.432, 0, 0.08, 0.14, 0.065, P.timber);
}

export function clockStand(s: Shape) {
  if (s.detail < 1) s.cyl(0, 0, 0, 0.31, 0.26, 0.14, 6, RAMP.stone, { skin: 'rock' });
  else s.rock(0, 0, 0, 0.60, 0.15, 0.62, RAMP.stone, { level: 1, skin: 'rock', shadow: false });
  for (const z of [-0.205, 0.205]) board(s, 0, 0.085, z, 0.10, 0.48, 0.085, P.timber);
  s.tube([[0, 0.515, -0.26], [0, 0.515, 0.26]], [0.052, 0.052], 6, P.gold);
  s.cyl(0.365, 0, 0, 0.115, 0.102, 0.21, 6, RAMP.stone);
}

export function trough(s: Shape) {
  board(s, 0, 0, 0, 0.92, 0.052, 0.23);
  for (const z of [-0.12, 0.12]) board(s, 0, 0.045, z, 0.93, 0.135, 0.04, P.plankLight);
  board(s, -0.44, 0.042, 0, 0.04, 0.15, 0.25, P.timber);
  s.box(-0.31, 0.052, 0, 0.17, 0.098, 0.18, P.pewter);
}

export function den(s: Shape) {
  // Each section is a half oval open to the ground. The bank folds back inside
  // its lip, then narrows to a dark end so daylight never shows through.
  const sections = [
    // centre x, half-width, crown height, z at the ground, z at the crown
    [-0.04, 0.02, 0.018, -0.49, -0.49],
    [-0.09, 0.465, 0.38, -0.34, -0.24],
    [-0.03, 0.58, 0.64, -0.05, 0.025],
    [0.005, 0.56, 0.54, 0.22, 0.25],
    [0.04, 0.32, 0.42, 0.48, 0.32],
    [0.035, 0.27, 0.34, 0.36, 0.25],
    [-0.025, 0.18, 0.24, 0.04, 0.02],
    [-0.05, 0, 0, -0.12, -0.12],
  ] as const;
  const sides = s.detail < 1 ? 7 : 12;
  const rings: number[][] = [];
  for (const [cx, width, height, toe, crown] of sections) {
    const ring: number[] = [];
    for (let i = 0; i <= sides; i++) {
      const angle = Math.PI * i / sides, rise = Math.sin(angle);
      ring.push(cx + width * Math.cos(angle), height * rise * (1 + 0.07 * Math.cos(angle)) - 0.012,
        toe + (crown - toe) * rise + 0.035 * Math.sin(2 * angle));
    }
    rings.push(ring);
  }
  function shell(first: number, last: number, tone: Tone, moss: number) {
    const points = rings.slice(first, last + 1).flat(), triangles: number[] = [];
    for (let row = 0; row < last - first; row++) {
      for (let i = 0; i < sides; i++) {
        const a = row * (sides + 1) + i, b = a + sides + 1;
        triangles.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    s.mesh(points, triangles, tone, { skin: 'mud', moss, mossTone: RAMP.grass, key: 0.32, mottle: 0.30 });
  }
  shell(0, 3, [P.soil, P.timberLight, P.wood, P.tan], 0.52);
  shell(3, 4, [P.soil, P.wood, P.tan, P.clay], 0.18);
  shell(4, 5, [P.soil, P.bark, P.wood], 0.04);
  shell(5, 7, [P.ink, P.umber], 0);
  // The rising tunnel floor shadows the threshold, above the meadow's grass.
  s.poly([[-0.23, 0.015, 0.395], [0.30, 0.015, 0.395], [0.22, 0.27, 0.19],
    [-0.15, 0.27, 0.19]], P.ink, { toward: [0, 1, 1], skin: 'mud' });
  s.poly([[-0.24, 0.008, 0.36], [-0.16, 0.008, 0], [0.14, 0.008, -0.02], [0.30, 0.008, 0.35],
    [0.17, 0.008, 0.48], [-0.10, 0.008, 0.50]], P.soil, { toward: [0, 1, 0], skin: 'mud' });
  // An exposed fork crosses the shoulder, then divides around the entrance.
  const root = { sides: 5, steps: 1, skin: 'barkOld', cap: 'none' } as const;
  s.sweep([[-0.46, 0.10, -0.27], [-0.27, 0.47, -0.16], [-0.10, 0.63, 0.02],
    [0.13, 0.56, 0.16], [0.32, 0.32, 0.32], [0.49, 0.01, 0.34]],
    [0.108, 0.088, 0.084, 0.07, 0.041, 0.012], RAMP.bark, root);
  s.sweep([[0.15, 0.55, 0.17], [0.29, 0.47, 0.12], [0.46, 0.28, 0.07], [0.54, 0.012, 0.12]],
    [0.054, 0.047, 0.033, 0.012], RAMP.bark, root);
  s.blob(-0.36, 0.035, 0.36, 0.11, 0.08, 0.09, RAMP.mossStone, { sides: 6, rings: 2, floor: 0, skin: 'rock' });
}

export function jobPost(s: Shape) {
  board(s, 0, 0, 0, 0.14, 1.23, 0.13, P.timber);
  for (let i = 0; i < 2; i++) board(s, 0, 0.80 + i * 0.196, 0.015, 0.67, 0.19, 0.11, i ? P.plankLight : P.plank);
  s.box(0.04, 0.845, 0.08, 0.39, 0.28, 0.022, P.sand);
  for (let i = 0; i < 2; i++) s.box(0.01, 0.935 + i * 0.065, 0.095, 0.18 + i * 0.06, 0.022, 0.008, P.timber);
  s.cyl(0.04, 1.09, 0.097, 0.024, 0.024, 0.021, 5, P.gold);
}
