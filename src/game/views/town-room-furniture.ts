// Joinery and oil lamps shared by the working rooms. Shape merges these parts into the room mesh on entry.
import { P } from '../../features/props/palette.ts';
import type { Shape } from '../../features/props/shape.ts';

export function bench(s: Shape, x: number, z: number, width: number, depth: number, height: number) {
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
    s.box(x + dx * (width / 2 - 0.13), 0, z + dz * (depth / 2 - 0.13),
      0.16, height, 0.16, P.timber, { skin: 'grain', bevel: 0.022 });
  }
  for (const dz of [-1, 1])
    s.box(x, height - 0.19, z + dz * (depth / 2 - 0.12), width - 0.16, 0.17, 0.09, P.oakDark, { skin: 'grain' });
  for (let i = 0; i < 4; i++)
    s.box(x, height - 0.08, z + (i - 1.5) * depth / 4, width, 0.08, depth / 4 - 0.012,
      i % 2 ? P.plankLight : P.plankPale, { skin: 'grain', bevel: 0.016 });
}

export function lantern(s: Shape, x: number, y: number, z: number) {
  s.lathe(x, y, z, [[0.18, 0], [0.2, 0.05], [0.13, 0.13]], P.ochre, { sides: 8 });
  s.lathe(x, y, z, [[0.12, 0.12], [0.17, 0.22], [0.12, 0.44]], [P.gold, P.lampHot, P.ivory], { sides: 8 });
  s.lathe(x, y, z, [[0.19, 0.43], [0.17, 0.47], [0.06, 0.54]], P.umber, { sides: 8 });
  for (const dx of [-0.13, 0.13])
    s.tube([[x + dx, y + 0.1, z], [x + dx, y + 0.44, z]], [0.016, 0.016], 5, P.oakDark);
}
