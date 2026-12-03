import { Shape } from '../../src/features/props/shape.ts';
import { P, RAMP } from '../../src/features/props/palette.ts';

export function farmModels(detail: number) {
  const make = (seed: number, build: (s: Shape) => void) => {
    const s = new Shape(seed, detail);
    build(s);
    return s.done();
  };
  const wood = (s: Shape, x: number, y: number, z: number, w: number, h: number, d: number) =>
    s.box(x, y, z, w, h, d, RAMP.plank, { bevel: 0.012, skin: 'grain' });
  const supports = make(63, (s) => {
    for (const x of [-0.45, 0.45])
      for (const z of [-0.44, 0.44]) wood(s, x, 0, z, 0.058, 1.17, 0.058);
    for (const z of [-0.44, 0.44]) wood(s, 0, 1.12, z, 0.98, 0.065, 0.075);
  });
  const thatch = make(33, (s) => {
    s.lathe(
      0,
      0,
      0,
      [
        [0.6, 0],
        [0.61, 0.055],
        [0.47, 0.18],
        [0.12, 0.32],
      ],
      RAMP.hay,
      { square: 0.97, sides: 16, skin: 'thatch' },
    );
    for (let j = 0; j < 19; j++) {
      const x = s.rr(-0.46, 0.46),
        z = s.rr(0.33, 0.49);
      s.tube(
        [
          [x, 0.17, z - 0.15],
          [x + 0.014, 0.018, z + 0.03],
        ],
        [0.018, 0.012],
        3,
        RAMP.hay,
        { cap: 'none' },
      );
    }
    wood(s, 0, 0.28, 0, 0.59, 0.05, 0.08);
  });
  const binding = make(64, (s) => {
    // The ridge and the two bound eaves stay readable through the faded bundles.
    for (const z of [-0.48, 0.48])
      s.box(0, 0.045, z, 1.0, 0.046, 0.055, RAMP.hay, { skin: 'thatch' });
    wood(s, 0, 0.28, 0, 0.59, 0.06, 0.09);
    for (const x of [-0.23, 0.23]) s.box(x, 0.29, 0, 0.04, 0.055, 0.105, P.ochre);
  });
  const slats = make(34, (s) => wood(s, 0, 0, 0, 0.95, 0.055, 0.15));
  const gate = make(36, (s) => {
    for (const x of [-0.42, 0.42]) {
      wood(s, x, 0, 0, 0.12, 0.89, 0.15);
      s.box(x, 0.73, 0, 0.15, 0.055, 0.17, P.iron);
    }
    wood(s, 0, 0.81, 0, 0.99, 0.08, 0.18);
  });
  const shutter = make(37, (s) => {
    for (let j = 0; j < 3; j++) wood(s, 0, j * 0.12, 0, 0.75, 0.115, 0.085);
    for (const x of [-0.27, 0.27]) s.box(x, 0, 0.05, 0.056, 0.38, 0.035, P.iron);
  });
  const clock = make(40, (s) => {
    s.rock(0, 0, 0, 0.65, 0.14, 0.59, RAMP.stone, { level: 1 });
    for (const z of [-0.23, 0.23]) wood(s, 0, 0.1, z, 0.095, 0.45, 0.11);
    s.tube(
      [
        [0, 0.54, -0.25],
        [0, 0.54, 0.25],
      ],
      [0.052, 0.052],
      6,
      P.ochre,
    );
    s.cyl(0.31, 0.02, 0.2, 0.115, 0.14, 0.26, 7, RAMP.stone);
  });
  const trough = make(41, (s) => {
    wood(s, 0, 0, 0, 0.92, 0.06, 0.22);
    for (const z of [-0.12, 0.12]) wood(s, 0, 0.04, z, 0.94, 0.14, 0.043);
    wood(s, -0.44, 0.05, 0, 0.04, 0.16, 0.26);
    s.box(-0.32, 0.065, 0, 0.18, 0.07, 0.18, P.pewter);
  });
  const chuteLip = make(42, (s) => {
    for (const x of [-0.41, 0.41]) s.box(x, 0.29, 0.42, 0.16, 0.04, 0.11, P.iron, { skin: 'flat' });
    for (const sign of [-1, 1])
      s.tube(
        [
          [sign * 0.17, 0.068, 0.18],
          [0, 0.068, 0.36],
        ],
        [0.024, 0.024],
        4,
        P.ochre,
      );
  });
  const bridge = make(45, (s) => {
    for (const x of [-0.32, 0.32]) wood(s, x, 0.01, 0, 0.1, 0.1, 1.14);
    for (let j = 0; j < 6; j++)
      wood(s, s.rr(-0.014, 0.014), 0.1, -0.47 + j * 0.19, 0.85, 0.078, 0.18);
    for (const z of [-0.46, 0.46]) wood(s, -0.36, 0.08, z, 0.075, 0.45, 0.075);
    wood(s, -0.36, 0.48, 0, 0.063, 0.06, 1.0);
  });
  const table = make(48, (s) => {
    for (const x of [-0.35, 0.35])
      for (const z of [-0.21, 0.21]) wood(s, x, 0, z, 0.09, 0.45, 0.09);
    for (const z of [-0.23, 0, 0.23]) wood(s, 0, 0.45, z, 0.94, 0.09, 0.22);
    s.box(-0.16, 0.55, 0, 0.26, 0.014, 0.52, P.burlapLight, { skin: 'flat' });
    s.lathe(
      0.23,
      0.54,
      0.05,
      [
        [0.1, 0],
        [0.15, 0.07],
        [0.14, 0.085],
        [0.07, 0.03],
      ],
      RAMP.plank,
      { sides: 10 },
    );
  });
  const jobpost = make(51, (s) => {
    wood(s, 0, 0, 0, 0.14, 0.97, 0.14);
    wood(s, 0, 0.58, 0, 0.57, 0.28, 0.1);
    s.box(0.03, 0.62, 0.055, 0.33, 0.18, 0.02, P.sand, { skin: 'flat' });
    s.box(0.03, 0.73, 0.068, 0.23, 0.028, 0.01, P.timber);
  });
  const den = make(52, (s) => {
    s.sweep(
      [
        [-0.09, 0.25, -0.43],
        [0, 0.28, 0],
        [0.06, 0.25, 0.42],
      ],
      [0.33, 0.36, 0.33],
      RAMP.bark,
      {
        bore: 0.22,
        sides: 12,
        steps: 2,
        gap: 0.56,
        ribs: [8, 0.055],
        moss: 0.44,
        skin: 'bark',
        rimTone: RAMP.plank,
        innerTone: P.umber,
      },
    );
    s.tube(
      [
        [-0.16, 0.43, -0.1],
        [-0.31, 0.63, -0.2],
      ],
      [0.09, 0.045],
      6,
      RAMP.bark,
    );
  });
  const stone = make(55, (s) =>
    s.rock(0, 0, 0, 0.93, 0.245, 0.84, RAMP.stone, {
      level: 2,
      planes: 7,
      reach: 0.68,
      flat: 1,
      skin: 'rock',
      key: 0.6,
    }),
  );
  const moss = make(58, (s) => {
    for (let i = 0; i < 7; i++)
      s.rock(
        s.rr(-0.31, 0.31),
        s.rr(-0.025, 0.005),
        s.rr(-0.15, 0.15),
        s.rr(0.17, 0.28),
        0.07,
        0.24,
        RAMP.grass,
        { level: 1, seat: false },
      );
  });
  const clods = make(59, (s) => {
    for (let j = 0; j < 9; j++)
      s.rock(
        s.rr(-0.4, 0.4),
        0,
        s.rr(-0.4, 0.4),
        s.rr(0.13, 0.24),
        s.rr(0.055, 0.12),
        0.17,
        [P.soil, P.bark, P.wood],
        { level: 1 },
      );
  });
  const stubble = make(60, (s) => {
    for (let j = 0; j < 19; j++) {
      const x = s.rr(-0.39, 0.39),
        z = s.rr(-0.38, 0.38);
      s.tube(
        [
          [x, 0, z],
          [x + 0.025, s.rr(0.1, 0.19), z - 0.01],
        ],
        [0.018, 0.014],
        3,
        RAMP.hay,
        { cap: 'end' },
      );
    }
  });
  const tree = make(62, (s) => {
    s.sweep(
      [
        [0, 0, 0],
        [0.045, 0.7, 0],
        [-0.1, 1.4, 0.06],
      ],
      [0.16, 0.11, 0.08],
      RAMP.bark,
      { sides: 8, steps: 2 },
    );
    for (let j = 0; j < 7; j++) {
      const a = j * 2.4,
        r = j === 0 ? 0.05 : s.rr(0.4, 0.61),
        x = Math.cos(a) * r,
        z = Math.sin(a) * r,
        y = j === 0 ? 1.83 : s.rr(1.13, 1.49);
      s.tube(
        [
          [0.02, 0.61, 0],
          [x * 0.6, 1.08, z * 0.6],
          [x, y + 0.13, z],
        ],
        [0.07, 0.065, 0.025],
        6,
        RAMP.bark,
      );
      s.rock(x, y, z, 0.91, 0.71, 0.9, RAMP.oakLeaf, {
        level: 2,
        planes: 9,
        mottle: 0.46,
        lump: 0.19,
        seat: false,
      });
    }
  });
  return {
    supports,
    thatch,
    binding,
    slats,
    gate,
    shutter,
    clock,
    trough,
    chuteLip,
    bridge,
    table,
    jobpost,
    den,
    stone,
    moss,
    clods,
    stubble,
    tree,
  };
}
