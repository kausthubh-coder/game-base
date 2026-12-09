import { P, RAMP } from '../../palette.ts';
import type { Shape } from '../../shape.ts';

/** A brass-capped lantern on a braced oak arm. Only the exposed glass takes night glow. */
export function lamp(s: Shape, variant: number) {
  const post = -0.26, glass = 0.20;
  s.lathe(post, 0, 0, [[0.21, 0], [0.20, 0.17], [0.14, 0.23]], RAMP.stone,
    { sides: 6, square: 0.4, skin: 'rock', lump: 0.05 });
  s.box(post, 0.15, 0, 0.18, 1.52, 0.18, RAMP.plank, { skin: 'grain' });
  s.box(-0.015, 1.49, 0, 0.78, 0.13, 0.16, RAMP.plank, { skin: 'grain' });
  s.tube([[post, 1.13, 0], [0.05, 1.50, 0]], [0.06, 0.055], 4, P.timber, { flat: true, skin: 'grain' });
  s.cyl(glass, 1.32, 0, 0.033, 0.033, 0.18, 5, P.umber);
  const metal = [P.umber, P.oakDark, P.ochre, P.gold];
  s.lathe(glass, 0, 0, [[0.225, 1.21], [0.235, 1.24], [0.095, 1.34], [0.042, 1.37]], metal,
    { sides: 8, square: 0.25, crease: 0.55, key: 0.4 });
  s.lathe(glass, 0, 0, [[0.105, 0.77], [0.178, 0.81], [0.188, 0.856]], metal, { sides: 8 });
  const lit = variant === 0;
  s.lathe(glass, 0, 0, [[0.147, 0.85], [0.181, 1.045], [0.165, 1.215]],
    lit ? [P.gold, P.lamp, P.cream] : [P.slate, P.iron, P.pewter],
    { sides: 8, cap: false, glow: lit ? 1 : 0, key: 0.18 });
  for (let k = 0; k < 4; k++) {
    const angle = Math.PI * (k * 0.5 + 0.25), x = Math.cos(angle), z = Math.sin(angle);
    s.tube([[glass + x * 0.18, 0.85, z * 0.18], [glass + x * 0.175, 1.22, z * 0.175]], [0.023, 0.021], 4, P.oakDark, { cap: 'none' });
  }
  if (lit) s.light(glass, 1.04, 0);
  else {
    for (const y of [0.96, 1.10]) s.cyl(glass, y, 0, 0.19, 0.18, 0.038, 6, P.timber, { cap: 'none' });
  }
}
