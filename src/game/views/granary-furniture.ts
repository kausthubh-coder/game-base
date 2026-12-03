import { P, RAMP } from '../../features/props/palette.ts';
import type { Shape } from '../../features/props/shape.ts';
import { bench, lantern } from './town-room-furniture.ts';

function sack(s: Shape, x: number, y: number, z: number) {
  // The cloth bulges low and gathers in folds above the cord.
  s.lathe(x, y, z, [[0.29, 0], [0.405, 0.09], [0.425, 0.36], [0.34, 0.58], [0.082, 0.73]],
    RAMP.burlap, { sides: 14, square: 0.43, lump: 0.16 });
  s.cyl(x, y + 0.695, z, 0.113, 0.095, 0.064, 9, P.oakDark);
  s.sweep([[x, y + 0.744, z], [x + 0.032, y + 0.83, z], [x + 0.082, y + 0.91, z]],
    [0.078, 0.125, 0.153], RAMP.burlap, { sides: 14, ribs: [6, 0.48], bore: [0.033, 0.051, 0.071], innerTone: P.wood });
  s.tube([[x + 0.07, y + 0.73, z + 0.06], [x + 0.22, y + 0.66, z + 0.15], [x + 0.21, y + 0.56, z + 0.29]],
    [0.018, 0.018, 0.012], 5, P.oakDark);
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
    s.blob(cx, 1.105, z + 0.48, 0.45, 0.13, 0.39, RAMP.hay, { sides: 14, rings: 7, jitter: 0.03 });
    for (let j = 0; j < 38; j++) {
      const a = j * 2.4, radius = Math.sqrt((j + 0.5) / 38);
      const px = cx + Math.cos(a) * radius * 0.42, pz = z + 0.48 + Math.sin(a) * radius * 0.37;
      s.blob(px, 1.11 + 0.13 * Math.sqrt(1 - radius * radius), pz, 0.034, 0.014, 0.019,
        j % 3 ? P.butter : P.ochre, { sides: 5, rings: 3 });
    }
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
