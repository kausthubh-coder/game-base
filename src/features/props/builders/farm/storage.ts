import { P, RAMP } from '../../palette.ts';
import type { Shape } from '../../shape.ts';
import { board, thatch } from './structures.ts';

export function chestBody(s: Shape) {
  board(s, 0, 0, 0, 0.94, 0.10, 0.77, P.plankDark);
  for (const side of [-1, 1]) {
    board(s, side * 0.43, 0.09, 0, 0.08, 0.50, 0.77);
    for (let i = 0; i < 3; i++)
      board(s, 0, 0.09 + i * 0.166, side * 0.345, 0.79, 0.163, 0.08, [P.plank, P.plankPale, P.plankLight][i]!);
    for (const x of [-0.32, 0.32]) s.box(x, 0.058, side * 0.39, 0.072, 0.54, 0.018, P.iron);
  }
  s.box(0, 0.394, 0.397, 0.129, 0.13, 0.022, P.ochre);
}

export const CHEST_HINGE = [0, 0.603, -0.388] as const;
export function chestLid(s: Shape) {
  for (let i = 0; i < 3; i++) board(s, 0, 0, (i + 0.5) * 0.263, 0.975, 0.083, 0.258, i === 1 ? P.plankPale : P.plankLight);
  for (const x of [-0.32, 0.32]) s.box(x, 0.08, 0.394, 0.073, 0.019, 0.79, P.pewter);
  s.box(0, -0.087, 0.785, 0.077, 0.15, 0.03, P.gold);
}

export function load(s: Shape) {
  // Tied bundles crowd the mouth. Loose goods outside it are drawn by the farm view.
  for (const [x, z, h, tone] of [[-0.16, 0.09, 0.22, P.burlapLight], [0.15, -0.08, 0.25, P.ochre], [0.16, 0.16, 0.17, P.burlap]] as const) {
    s.tube([[x, 0, z], [x, h * 0.48, z], [x + 0.015, h, z]], [0.10, 0.175, 0.048], 4, tone, { skin: 'flat' });
    s.poly([[x - 0.038, h, z], [x - 0.060, h + 0.046, z], [x + 0.064, h + 0.038, z], [x + 0.047, h, z]], P.burlapLight, { toward: [0, 0, 1] });
  }
}

export function storehouse(s: Shape) {
  board(s, 0, 0, 0, 0.88, 0.16, 0.8, P.timber);
  board(s, 0, 0.16, -0.34, 0.84, 1.10, 0.095, P.timber);
  for (const x of [-0.395, 0.395]) {
    board(s, x, 0.16, 0, 0.09, 1.10, 0.77);
    board(s, x, 0.10, 0.345, 0.095, 1.19, 0.08, P.plankLight);
  }
  for (const y of [0.56, 0.98]) board(s, 0, y, 0, 0.80, 0.065, 0.74, P.plankLight);
  for (const x of [-0.19, 0.19]) {
    board(s, x, 0.165, 0.14, 0.32, 0.27, 0.37);
    s.box(x, 0.27, 0.335, 0.12, 0.057, 0.015, P.sand, { skip: '-x+x-y+y-z' });
    s.tube([[x, 0.63, 0.07], [x, 0.70, 0.07], [x, 0.84, 0.07]], [0.09, 0.135, 0.05], 5, RAMP.burlap, { skin: 'flat' });
  }
  board(s, 0, 1.055, 0.34, 0.53, 0.17, 0.07, P.tealDark);
  for (let i = 0; i < 3; i++) s.box((i - 1) * 0.10, 1.096, 0.382, 0.052, 0.087, 0.01, P.sand, { skip: '-x+x-y+y-z' });
  s.at(0, 1.26, 0, 0, () => thatch(s));
}

// All outlets face +z. A bend takes its inlet from -x or +x.
export function chute(s: Shape, inlet: number) {
  const wall = (x: number, z: number, w: number, d: number) => board(s, x, 0.079, z, w, 0.15, d, P.plankLight);
  if (inlet === 0) {
    board(s, 0, 0, 0, 0.56, 0.08, 1, P.plankDark);
    for (const x of [-0.252, 0.252]) wall(x, 0, 0.056, 1);
  } else {
    const side = inlet === 1 ? -1 : 1;
    board(s, 0, 0, 0.11, 0.56, 0.08, 0.78, P.plankDark);
    board(s, side * 0.39, 0, 0, 0.22, 0.08, 0.56, P.plankDark);
    wall(-side * 0.252, 0.11, 0.056, 0.78);
    wall(side * 0.11, -0.252, 0.78, 0.056);
    wall(side * 0.252, 0.39, 0.056, 0.22);
    wall(side * 0.39, 0.252, 0.22, 0.056);
  }
  for (const x of [-0.252, 0.252]) s.box(x, 0.222, 0.425, 0.067, 0.023, 0.105, P.pewter);
  s.poly([[-0.12, 0.083, 0.17], [0, 0.083, 0.24], [0.12, 0.083, 0.17], [0, 0.083, 0.35]], P.gold, { toward: [0, 1, 0] });
}

export function filterSign(s: Shape, mode: number) {
  board(s, 0.355, 0, 0.33, 0.06, 0.40, 0.065, P.timber);
  s.at(0.355, 0.34, 0.33, { rx: -0.46 }, () => {
    board(s, 0, 0, 0, 0.26, 0.195, 0.042, [P.denim, P.moss, P.rust][mode]!);
    const mark = (x: number, y: number, w: number, h: number, angle: number) =>
      s.at(x, y, 0.024, { rz: angle }, () => s.box(0, -h / 2, 0, w, h, 0.008, P.ivory));
    if (mode === 0) {
      for (const x of [-0.071, 0, 0.071]) mark(x, 0.096, 0.037, 0.038, 0);
    } else if (mode === 1) {
      mark(-0.039, 0.083, 0.082, 0.034, -0.70);
      mark(0.035, 0.102, 0.133, 0.034, 0.87);
    } else {
      mark(0.018, 0.102, 0.14, 0.032, 0);
      mark(-0.05, 0.124, 0.080, 0.03, 0.60);
      mark(-0.05, 0.080, 0.080, 0.03, -0.60);
    }
  });
}
