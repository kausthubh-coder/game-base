import { P, RAMP } from '../../features/props/palette.ts';
import type { Shape } from '../../features/props/shape.ts';
import { bench, lantern } from './town-room-furniture.ts';

function sleepingBays(s: Shape, x: number, z: number, width: number) {
  for (let i = 0; i < width / 2; i++) {
    const cx = x + i * 2 + 1;
    s.box(cx, 0, z + 1, 1.93, 0.15, 1.87, P.oakDark, { skin: 'grain', bevel: 0.035 });
    s.box(cx, 0.15, z + 0.19, 1.9, 1.05, 0.14, P.wood, { skin: 'grain' });
    s.blob(cx, 0.21, z + 1.07, 0.83, 0.21, 0.74, RAMP.hay, { sides: 16, rings: 8, jitter: 0.03, floor: 0.15 });
    // Split front rail leaves an opening wide enough for Bramble.
    for (const side of [-1, 1]) {
      for (let row = 0; row < 3; row++)
        s.box(cx + side * 0.9, 0.17 + row * 0.23, z + 0.99, 0.12, 0.16, 1.84, P.plank, { skin: 'grain' });
      s.box(cx + side * 0.9, 0, z + 1.87, 0.17, 0.91, 0.17, P.timber, { bevel: 0.035 });
      s.box(cx + side * 0.72, 0.15, z + 1.85, 0.4, 0.29, 0.12, P.plankLight, { skin: 'grain' });
    }
    for (let j = 0; j < 62; j++) {
      const angle = j * 2.4, radius = 0.15 + (j % 13) * 0.045;
      const sx = cx + Math.cos(angle) * radius, sz = z + 1.07 + Math.sin(angle) * radius;
      const sy = 0.21 + 0.21 * Math.sqrt(1 - (radius / 0.74) ** 2);
      s.tube([[sx - 0.15, sy, sz - 0.08 * Math.sin(angle)], [sx + 0.15, sy + 0.022, sz + 0.08 * Math.sin(angle)]], [0.018, 0.009], 4, j % 3 ? P.butter : P.ochre);
    }
    // Worn blue blankets hang over the back boards.
    s.box(cx + 0.23, 0.73, z + 0.29, 0.79, 0.5, 0.08, P.denim, { bevel: 0.024 });
    s.box(cx + 0.23, 0.8, z + 0.335, 0.79, 0.06, 0.022, P.ice);
  }
}

function leads(s: Shape, x: number, z: number) {
  s.box(x + 1, 1.55, z + 0.22, 1.97, 0.4, 0.18, P.timber, { skin: 'grain', bevel: 0.04 });
  for (const [i, tone] of [P.rust, P.teal, P.burlapLight].entries()) {
    const cx = x + 0.37 + i * 0.61;
    s.box(cx, 1.7, z + 0.41, 0.09, 0.09, 0.36, P.gold);
    const path: [number, number, number][] = [];
    for (let j = 0; j <= 20; j++) {
      const a = j / 20 * Math.PI * 2;
      path.push([cx + Math.sin(a) * 0.18, 1.27 + Math.cos(a) * 0.52, z + 0.51]);
    }
    s.tube(path, path.map(() => 0.045), 6, tone);
    s.box(cx + 0.15, 1.36, z + 0.52, 0.12, 0.1, 0.07, P.ochre, { bevel: 0.015 });
  }
  // A lift-lid tack chest under the hooks.
  s.box(x + 1, 0, z + 0.51, 1.84, 0.56, 0.84, P.oak, { skin: 'grain', bevel: 0.045 });
  s.box(x + 1, 0.55, z + 0.51, 1.91, 0.1, 0.89, P.plankLight, { skin: 'grain', bevel: 0.035 });
  for (const dx of [-0.64, 0.64]) s.box(x + 1 + dx, 0.03, z + 0.937, 0.085, 0.57, 0.025, P.iron);
}

function feedStation(s: Shape, x: number, z: number) {
  bench(s, x + 1, z + 0.6, 1.92, 0.92, 0.77);
  s.lathe(x + 0.65, 0.77, z + 0.62, [[0.24, 0], [0.33, 0.16], [0.3, 0.51], [0.19, 0.55], [0.19, 0.61]],
    P.teal, { sides: 12 });
  lantern(s, x + 1.65, 0.77, z + 0.54);
  for (let i = 0; i < 2; i++) {
    const cx = x + 0.51 + i * 0.94, cz = z + 1.52;
    s.lathe(cx, 0, cz, [[0.25, 0], [0.37, 0.04], [0.43, 0.25], [0.38, 0.28], [0.29, 0.1]], P.pewter, { sides: 14, cap: false });
    if (i === 0) s.cyl(cx, 0.19, cz, 0.35, 0.35, 0.014, 14, P.ice);
    else for (let j = 0; j < 24; j++) {
      const r = Math.sqrt(j / 24) * 0.27;
      s.blob(cx + r * Math.cos(j * 2.4), 0.24 - r * r, cz + r * Math.sin(j * 2.4),
        0.067, 0.046, 0.062, RAMP.burlap, { sides: 7, rings: 4 });
    }
  }
}

function medicineShelf(s: Shape, x: number, z: number) {
  const mid = x + 1;
  for (const dx of [-0.9, 0.9])
    s.box(mid + dx, 0, z + 0.43, 0.12, 1.65, 0.73, P.wood, { skin: 'grain', bevel: 0.025 });
  for (const y of [0.18, 0.87, 1.56])
    s.box(mid, y, z + 0.43, 1.93, 0.1, 0.76, P.plankLight, { skin: 'grain', bevel: 0.022 });
  // Cloth rolls below, stoneware jars and a feeding bottle above.
  for (let i = 0; i < 3; i++) {
    const px = x + 0.44 + i * 0.53;
    s.tube([[px, 0.48, z + 0.23], [px, 0.48, z + 0.69]], [0.19, 0.2], 12, P.bone);
    s.lathe(px, 0.97, z + 0.43, [[0.14, 0], [0.19, 0.07], [0.19, 0.32], [0.12, 0.38]],
      i % 2 ? P.teal : P.clay);
    s.cyl(px, 1.35, z + 0.43, 0.14, 0.14, 0.045, 10, P.wood);
  }
  s.lathe(mid, 1.66, z + 0.43, [[0.12, 0], [0.17, 0.09], [0.17, 0.36], [0.08, 0.43], [0.08, 0.49]], P.bone);
  s.cyl(mid, 2.15, z + 0.43, 0.081, 0.04, 0.12, 8, P.clay);
}

export const kennelFurniture = { b: sleepingBays, r: leads, c: medicineShelf, t: feedStation };
