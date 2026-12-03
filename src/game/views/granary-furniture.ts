import { P, RAMP } from '../../features/props/palette.ts';
import type { Shape } from '../../features/props/shape.ts';
import { bench, lantern } from './town-room-furniture.ts';

function sack(s: Shape, x: number, y: number, z: number) {
  s.lathe(x, y, z, [[0.26, 0], [0.4, 0.12], [0.43, 0.38], [0.35, 0.59], [0.095, 0.72],
    [0.09, 0.77], [0.19, 0.83], [0.14, 0.87]], RAMP.burlap, { sides: 12 });
  s.cyl(x, y + 0.715, z, 0.105, 0.105, 0.05, 8, P.oakDark);
  for (const dx of [-0.035, 0.035])
    s.tube([[x + dx, y + 0.16, z + 0.405], [x + dx, y + 0.39, z + 0.426], [x + dx, y + 0.57, z + 0.36]],
      [0.015, 0.015, 0.012], 4, P.brick);
}

function sacks(s: Shape, x: number, z: number, width: number) {
  bench(s, x + width / 2, z + 1, width - 0.06, 1.92, 0.22);
  for (let i = 0; i < width; i++) {
    sack(s, x + i + 0.49, 0.22, z + 0.48);
    sack(s, x + i + 0.49, 0.22, z + 1.38);
    if (i < width - 1) sack(s, x + i + 0.96, 0.84, z + 0.87);
  }
}

function bins(s: Shape, x: number, z: number, width: number) {
  for (let i = 0; i < width; i++) {
    const cx = x + i + 0.5;
    s.box(cx, 0, z + 0.49, 0.98, 1.13, 0.88, P.oak, { skin: 'grain', bevel: 0.03 });
    s.blob(cx, 1.11, z + 0.48, 0.45, 0.18, 0.39, RAMP.hay, { jitter: 0.07 });
    for (const side of [-1, 1]) {
      s.box(cx + side * 0.47, 0.03, z + 0.5, 0.085, 1.26, 0.95, P.plankLight, { skin: 'grain' });
      s.box(cx, 0.96, z + 0.5 + side * 0.43, 0.98, 0.23, 0.09, P.plankLight, { skin: 'grain' });
    }
    s.box(cx, 0.5, z + 0.944, 0.48, 0.29, 0.035, P.sand);
    for (let j = 0; j <= i; j++) s.box(cx - i * 0.034 + j * 0.068, 0.56, z + 0.97, 0.023, 0.16, 0.018, P.umber);
  }
}

function scales(s: Shape, x: number, z: number) {
  const cx = x + 1, cz = z + 0.88;
  bench(s, cx, z + 1, 1.94, 1.72, 0.83);
  s.lathe(cx, 0.83, cz, [[0.3, 0], [0.27, 0.07], [0.09, 0.17], [0.06, 0.73]], P.ochre, { sides: 10 });
  s.tube([[cx - 0.6, 1.62, cz], [cx, 1.67, cz], [cx + 0.6, 1.69, cz]], [0.032, 0.056, 0.032], 7, P.gold);
  for (const side of [-1, 1]) {
    const bx = cx + side * 0.57, y = 1.14 + side * 0.032;
    s.lathe(bx, y, cz, [[0.06, 0], [0.21, 0.06], [0.24, 0.13]], P.gold, { sides: 12, cap: false });
    for (let i = 0; i < 3; i++) {
      const angle = i * Math.PI * 2 / 3;
      s.tube([[bx, 1.65 + side * 0.032, cz], [bx + Math.cos(angle) * 0.23, y + 0.13, cz + Math.sin(angle) * 0.23]], [0.012, 0.012], 4, P.iron);
    }
  }
  lantern(s, x + 0.3, 0.83, z + 0.45);
  s.box(cx + 0.29, 0.83, z + 1.61, 0.57, 0.04, 0.34, P.cream);
  for (let i = 0; i < 4; i++) s.box(cx + 0.26, 0.872, z + 1.52 + i * 0.051, 0.34, 0.012, 0.012, P.wood);
}

export const granaryFurniture = { r: bins, b: sacks, t: scales };
