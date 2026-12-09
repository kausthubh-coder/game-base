import { lodgeHearth } from '../../features/props/builders/lodge-furniture.ts';
import { P, RAMP } from '../../features/props/palette.ts';
import type { Shape } from '../../features/props/shape.ts';
import { bench, lantern } from './town-room-furniture.ts';

function seedDrawers(s: Shape, x: number, z: number) {
  s.box(x + 1, 0, z + 0.47, 1.94, 1.42, 0.83, P.timber, { skin: 'grain', bevel: 0.05 });
  for (let col = 0; col < 3; col++) for (let row = 0; row < 3; row++) {
    const cx = x + 0.38 + col * 0.62, y = 0.13 + row * 0.42;
    s.box(cx, y, z + 0.87, 0.58, 0.37, 0.08, P.tealDark, { bevel: 0.025 });
    s.box(cx, y + 0.19, z + 0.919, 0.25, 0.095, 0.03, P.sand);
    s.blob(cx, y + 0.095, z + 0.934, 0.05, 0.035, 0.046, P.ochre);
  }
  s.box(x + 1, 1.42, z + 0.46, 1.99, 0.1, 0.9, P.plankLight, { skin: 'grain', bevel: 0.025 });
  for (let i = 0; i < 3; i++)
    s.lathe(x + 0.4 + i * 0.53, 1.52, z + 0.48, [[0.12, 0], [0.19, 0.11], [0.17, 0.28], [0.1, 0.34], [0.12, 0.38]], i % 2 ? P.teal : P.clay);
}

function quiltBed(s: Shape, x: number, z: number) {
  bench(s, x + 1, z + 1, 1.64, 1.96, 0.38);
  s.box(x + 1, 0.38, z + 1, 1.57, 0.21, 1.91, P.burlapLight, { bevel: 0.08 });
  s.box(x + 1, 0.54, z + 0.39, 1.28, 0.19, 0.44, P.ivory, { bevel: 0.08 });
  s.box(x + 1, 0.54, z + 1.26, 1.65, 0.13, 1.37, P.pine, { bevel: 0.04 });
  for (let col = 0; col < 4; col++) for (let row = 0; row < 3; row++) {
    const cx = x + 0.4 + col * 0.4, cz = z + 0.85 + row * 0.41;
    const tone = (col + row) % 2 ? P.moss : P.burlapLight;
    s.poly([[cx, 0.675, cz - 0.17], [cx + 0.18, 0.675, cz], [cx, 0.675, cz + 0.17], [cx - 0.18, 0.675, cz]], tone, { toward: [0, 1, 0] });
  }
}

function pottingTable(s: Shape, x: number, z: number) {
  bench(s, x + 1, z + 1, 1.92, 1.66, 0.85);
  for (let i = 0; i < 4; i++) {
    const px = x + 0.55 + (i % 2) * 0.56, pz = z + 0.7 + Math.floor(i / 2) * 0.6;
    s.lathe(px, 0.85, pz, [[0.13, 0], [0.2, 0.29], [0.22, 0.29], [0.22, 0.35]], P.rust, { cap: false });
    s.cyl(px, 1.15, pz, 0.19, 0.19, 0.025, 12, P.soil);
    for (let j = 0; j < 5; j++) {
      const ry = j * 2.4 + i;
      s.at(px, 1.17, pz, ry, () => {
        s.poly([[0, 0, 0], [-0.08, 0.16, 0.12], [0, 0.29, 0.26]], P.leaf, { two: true });
        s.poly([[0, 0, 0], [0, 0.29, 0.26], [0.071, 0.11, 0.16]], RAMP.oakLeaf[3], { two: true });
      });
    }
  }
  lantern(s, x + 1.69, 0.85, z + 0.62);
}

export const farmhouseFurniture = { h: lodgeHearth, r: seedDrawers, b: quiltBed, t: pottingTable };
