// Furniture for the Lodge cutaway. Coordinates start at the north-west corner of each footprint.
import { P } from '../palette.ts';
import type { Shape } from '../shape.ts';

function oilLamp(s: Shape, x: number, y: number, z: number) {
  s.lathe(
    x,
    y,
    z,
    [
      [0.16, 0],
      [0.17, 0.04],
      [0.09, 0.09],
      [0.13, 0.12],
      [0.12, 0.16],
    ],
    P.ochre,
    { sides: 8 },
  );
  s.lathe(
    x,
    y + 0.16,
    z,
    [
      [0.1, 0],
      [0.14, 0.12],
      [0.09, 0.25],
    ],
    [P.gold, P.lemon, P.ivory],
    { sides: 8 },
  );
  s.lathe(
    x,
    y + 0.41,
    z,
    [
      [0.14, 0],
      [0.11, 0.04],
      [0.05, 0.1],
      [0.04, 0.14],
    ],
    P.timber,
    { sides: 8 },
  );
  for (const dx of [-0.11, 0.11])
    s.tube(
      [
        [x + dx, y + 0.14, z],
        [x + dx, y + 0.41, z],
      ],
      [0.014, 0.014],
      5,
      P.ochre,
    );
}

function earthenware(s: Shape, x: number, y: number, z: number, radius: number, tone: number) {
  s.lathe(
    x,
    y,
    z,
    [
      [0.65, 0],
      [1, 0.65],
      [0.9, 1.3],
      [0.6, 1.55],
      [0.65, 1.7],
      [0.44, 1.7],
      [0.42, 1.45],
    ].map(([r, h]) => [r * radius, h * radius] as const),
    tone,
    { sides: 10, cap: false },
  );
}

export function lodgeHearth(s: Shape, x: number, z: number) {
  const mid = x + 1.5;
  s.box(mid, 0, z + 0.5, 2.96, 0.17, 0.98, P.pewter, { bevel: 0.05 });
  s.box(mid, 0.17, z + 0.19, 2.5, 1.36, 0.35, P.umber);
  // The flue tapers into the chimney above the stone arch.
  s.poly(
    [
      [mid - 1.22, 1.32, z + 0.66],
      [mid + 1.22, 1.32, z + 0.66],
      [mid + 0.5, 2.33, z + 0.34],
      [mid - 0.5, 2.33, z + 0.34],
    ],
    P.sand,
    { toward: [0, 0, 1], grade: 0.26 },
  );
  for (const side of [-1, 1]) {
    s.poly(
      [
        [mid + side * 1.22, 1.32, z + 0.66],
        [mid + side * 0.5, 2.33, z + 0.34],
        [mid + side * 0.5, 2.33, z + 0.03],
        [mid + side * 1.22, 1.32, z + 0.03],
      ],
      P.sandDark,
      { two: true },
    );
    for (let row = 0; row < 3; row++)
      s.box(
        mid + side * 0.96,
        0.17 + row * 0.24,
        z + 0.46,
        0.5,
        0.235,
        0.74,
        [P.burlap, P.sandDark, P.sand][row],
        { bevel: 0.035 },
      );
  }
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI) / 9 + 0.012,
      b = ((i + 1) * Math.PI) / 9 - 0.012;
    const edge = (angle: number, r: number, depth: number): [number, number, number] => [
      mid + Math.cos(angle) * r,
      0.69 + Math.sin(angle) * r * 0.77,
      z + depth,
    ];
    const stone = [P.sandDark, P.burlapLight, P.sand][i % 3];
    s.poly(
      [edge(a, 0.7, 0.81), edge(a, 1.13, 0.81), edge(b, 1.13, 0.81), edge(b, 0.7, 0.81)],
      stone,
      { toward: [0, 0, 1] },
    );
    s.poly(
      [edge(a, 1.13, 0.81), edge(a, 1.13, 0.46), edge(b, 1.13, 0.46), edge(b, 1.13, 0.81)],
      stone,
      { two: true },
    );
    s.poly(
      [edge(a, 0.7, 0.81), edge(b, 0.7, 0.81), edge(b, 0.7, 0.38), edge(a, 0.7, 0.38)],
      P.bark,
      { two: true },
    );
  }
  // A few exposed courses interrupt the limewash on the sloping hood.
  for (const [dx, y, width] of [
    [-0.66, 1.63, 0.31],
    [-0.39, 1.63, 0.18],
    [-0.58, 1.74, 0.24],
    [0.35, 1.96, 0.27],
    [0.51, 2.07, 0.16],
    [-0.21, 2.21, 0.2],
  ]) {
    const depth = z + 0.67 - (y - 1.32) * 0.32;
    s.poly(
      [
        [mid + dx - width / 2, y, depth],
        [mid + dx + width / 2, y + 0.01, depth],
        [mid + dx + width / 2 - 0.018, y + 0.098, depth - 0.03],
        [mid + dx - width / 2 + 0.02, y + 0.104, depth - 0.03],
      ],
      P.burlapLight,
      { toward: [0, 0, 1] },
    );
  }
  s.box(mid, 2.32, z + 0.21, 1.01, 0.63, 0.4, P.burlapLight, { bevel: 0.025 });
  s.box(mid, 2.87, z + 0.24, 1.12, 0.14, 0.45, P.pewter, { bevel: 0.03 });
  for (let i = 0; i < 5; i++) {
    const xx = mid + (i - 2) * 0.19;
    s.tube(
      [
        [xx - 0.1, 0.25, z + 0.36],
        [xx + 0.06, 0.25, z + 0.82],
      ],
      [0.09, 0.11],
      8,
      P.bark,
      { cap: 'both', capTone: P.clay },
    );
    s.cone(xx, 0.27, z + 0.57, 0.16, 0.34 + s.r() * 0.33, 7, [P.coral, P.gold, P.lemon]);
    s.cone(xx - 0.01, 0.26, z + 0.7, 0.09, 0.26 + s.r() * 0.14, 7, P.lemon);
  }
  s.tube(
    [
      [mid - 0.6, 1.09, z + 0.72],
      [mid + 0.6, 1.09, z + 0.72],
    ],
    [0.026, 0.026],
    6,
    P.iron,
  );
  s.tube(
    [
      [mid + 0.28, 1.09, z + 0.72],
      [mid + 0.28, 0.89, z + 0.72],
    ],
    [0.018, 0.018],
    5,
    P.slate,
  );
  s.lathe(
    mid + 0.28,
    0.61,
    z + 0.72,
    [
      [0.09, 0],
      [0.16, 0.06],
      [0.16, 0.15],
      [0.1, 0.22],
      [0.13, 0.23],
      [0.05, 0.26],
    ],
    P.slate,
    { sides: 10 },
  );
}

export function lodgeRack(s: Shape, x: number, z: number) {
  for (const dx of [0.16, 1.84]) {
    s.box(x + dx, 0, z + 0.46, 0.19, 0.13, 0.82, P.wood, { skin: 'grain', bevel: 0.025 });
    s.box(x + dx, 0.12, z + 0.36, 0.13, 1.23, 0.16, P.plankLight, { skin: 'grain', bevel: 0.02 });
  }
  for (const y of [0.28, 1.02])
    s.box(x + 1, y, z + 0.34, 1.87, 0.13, 0.14, P.timber, { skin: 'grain' });
  for (const [dx, h] of [
    [0.42, 1.17],
    [0.93, 1.55],
    [1.44, 1.28],
  ]) {
    const xx = x + dx;
    s.tube(
      [
        [xx - 0.13, 0.09, z + 0.67],
        [xx + 0.04, h, z + 0.45],
      ],
      [0.049, 0.039],
      8,
      P.plankLight,
    );
    s.poly(
      [
        [xx - 0.22, h + 0.09, z + 0.46],
        [xx + 0.14, h + 0.08, z + 0.46],
        [xx + 0.14, h - 0.03, z + 0.46],
        [xx - 0.12, h - 0.18, z + 0.46],
        [xx - 0.23, h - 0.08, z + 0.46],
      ],
      P.iron,
      { two: true },
    );
    s.poly(
      [
        [xx - 0.22, h + 0.09, z + 0.47],
        [xx - 0.15, h + 0.07, z + 0.47],
        [xx - 0.09, h - 0.14, z + 0.47],
        [xx - 0.12, h - 0.18, z + 0.47],
        [xx - 0.23, h - 0.08, z + 0.47],
      ],
      P.pearl,
      { two: true },
    );
  }
}

export function lodgeBunks(s: Shape, x: number, z: number) {
  for (const dx of [0.51, 1.49]) {
    const cx = x + dx;
    for (const dz of [0.14, 1.85]) {
      s.box(cx, 0, z + dz, 0.88, 0.58, 0.105, P.wood, { skin: 'grain', bevel: 0.03 });
      for (const side of [-0.42, 0.42])
        s.box(cx + side, 0, z + dz, 0.095, dz < 1 ? 0.85 : 0.65, 0.13, P.plankLight, {
          skin: 'grain',
          bevel: 0.022,
        });
    }
    s.box(cx, 0.22, z + 0.99, 0.91, 0.19, 1.74, P.timber, { skin: 'grain' });
    s.box(cx, 0.4, z + 0.99, 0.86, 0.16, 1.68, P.cream, { bevel: 0.07 });
    s.box(cx, 0.47, z + 1.31, 0.89, 0.14, 1.11, dx < 1 ? P.teal : P.tealDark, { bevel: 0.055 });
    for (const dz of [0.88, 0.95, 1.68])
      s.box(cx, 0.607, z + dz, 0.82, 0.008, 0.036, P.burlapLight);
    s.blob(cx, 0.58, z + 0.47, 0.34, 0.115, 0.2, P.bone, { sides: 10, rings: 4, jitter: 0.035 });
  }
}

function ledger(s: Shape, x: number, y: number, z: number) {
  s.box(x, y, z, 0.79, 0.06, 0.55, P.wine, { bevel: 0.02 });
  for (const side of [-1, 1]) {
    s.box(x + side * 0.19, y + 0.06, z, 0.35, 0.042, 0.5, P.ivory, { bevel: 0.015 });
    for (let i = 0; i < 4; i++)
      s.box(
        x + side * 0.19,
        y + 0.105,
        z - 0.13 + i * 0.075,
        0.19 + 0.04 * Math.sin(i),
        0.003,
        0.013,
        P.tan,
      );
  }
  s.box(x + 0.038, y + 0.106, z + 0.13, 0.028, 0.003, 0.32, P.rust);
}

export function lodgeDesk(s: Shape, x: number, z: number) {
  for (const dx of [0.24, 1.76])
    for (const dz of [0.3, 1.22])
      s.box(x + dx, 0, z + dz, 0.16, 0.79, 0.16, P.timber, { skin: 'grain', bevel: 0.02 });
  s.box(x + 1, 0.57, z + 0.76, 1.69, 0.21, 1.05, P.wood, { skin: 'grain' });
  for (let i = 0; i < 4; i++)
    s.box(x + 1, 0.78, z + 0.28 + i * 0.32, 1.96, 0.13, 0.316, i % 2 ? P.plankLight : P.plankPale, {
      skin: 'grain',
      bevel: 0.016,
    });
  ledger(s, x + 1.12, 0.91, z + 0.95);
  oilLamp(s, x + 0.32, 0.91, z + 0.36);
  earthenware(s, x + 1.67, 0.91, z + 0.48, 0.11, P.teal);
  for (let i = 0; i < 2; i++)
    s.tube(
      [
        [x + 1.66, 0.99, z + 0.47],
        [x + 1.59 + i * 0.16, 1.28, z + 0.48],
      ],
      [0.013, 0.01],
      5,
      P.cream,
    );
  s.box(x + 1, 0.31, z + 1.78, 1.26, 0.13, 0.38, P.plank, { skin: 'grain', bevel: 0.035 });
  for (const dx of [0.5, 1.5])
    s.box(x + dx, 0, z + 1.78, 0.12, 0.31, 0.3, P.timber, { skin: 'grain' });
}

export function lodgeCounter(s: Shape, x: number, z: number) {
  s.box(x + 2, 0, z + 0.5, 3.86, 0.88, 0.81, P.timber, { skin: 'grain', bevel: 0.03 });
  for (let i = 0; i < 12; i++)
    s.box(
      x + 0.22 + i * 0.322,
      0.12,
      z + 0.89,
      0.305,
      0.63,
      0.035,
      i % 3 === 0 ? P.plank : P.wood,
      { skin: 'grain', bevel: 0.01 },
    );
  for (const y of [0.1, 0.74])
    s.box(x + 2, y, z + 0.9, 3.9, 0.08, 0.065, P.plankLight, { skin: 'grain' });
  for (let i = 0; i < 3; i++)
    s.box(
      x + 2,
      0.87,
      z + 0.18 + i * 0.316,
      3.98,
      0.13,
      0.31,
      i === 1 ? P.plankLight : P.plankPale,
      { skin: 'grain', bevel: 0.025 },
    );
  s.box(x + 1.26, 1, z + 0.53, 0.78, 0.012, 0.88, P.teal);
  lodgePennon(s, x + 1.26, 1.012, z + 0.975, 0.78);
  oilLamp(s, x + 0.4, 1, z + 0.47);
  earthenware(s, x + 3.62, 1, z + 0.39, 0.21, P.teal);
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4,
      r = 0.2 + s.r() * 0.075,
      h = 0.2 + s.r() * 0.34;
    const cx = x + 3.62,
      cz = z + 0.39;
    s.poly(
      [
        [cx, 1.32, cz],
        [cx + Math.cos(a) * r * 0.7 + 0.065, 1.34 + h * 0.58, cz + Math.sin(a) * r * 0.7],
        [cx + Math.cos(a) * r, 1.34 + h, cz + Math.sin(a) * r],
        [cx + Math.cos(a) * r * 0.7 - 0.065, 1.34 + h * 0.54, cz + Math.sin(a) * r * 0.7],
      ],
      i % 2 ? P.moss : P.lime,
      { two: true },
    );
  }
  for (let i = 0; i < 3; i++)
    s.box(
      x + 2.85 + i * 0.025,
      1 + i * 0.075,
      z + 0.56,
      0.43,
      0.074,
      0.31,
      [P.brick, P.sand, P.tealDark][i],
      { bevel: 0.008 },
    );
}

// The brass lamp on the lodge pennon is repeated at the check-in counter.
export function lodgePennon(s: Shape, x: number, top: number, z: number, scale: number) {
  s.at(x, top, z, { scale }, () => {
    const face = (points: number[][], color: number, depth: number) => {
      s.poly(
        points.map(([x, y]) => [x, y, depth] as const),
        color,
        { toward: [0, 0, 1] },
      );
    };
    face(
      [
        [-0.46, 0],
        [0.46, 0],
        [0.46, -0.76],
        [0, -1.08],
        [-0.46, -0.76],
      ],
      P.gold,
      0,
    );
    face(
      [
        [-0.425, -0.025],
        [0.425, -0.025],
        [0.425, -0.74],
        [0, -1.035],
        [-0.425, -0.74],
      ],
      P.tealDark,
      0.005,
    );
    face(
      [
        [-0.36, -0.06],
        [0.36, -0.06],
        [0.36, -0.71],
        [0, -0.96],
        [-0.36, -0.71],
      ],
      P.teal,
      0.01,
    );
    const motif = (points: number[][]) => face(points, P.lemon, 0.02);
    motif([
      [-0.19, -0.41],
      [0, -0.27],
      [0.19, -0.41],
    ]);
    motif([
      [-0.14, -0.45],
      [0.14, -0.45],
      [0.1, -0.66],
      [-0.1, -0.66],
    ]);
    motif([
      [-0.16, -0.72],
      [0.16, -0.72],
      [0, -0.79],
    ]);
    for (const side of [-1, 1]) {
      motif([
        [side * 0.21, -0.5],
        [side * 0.32, -0.46],
        [side * 0.27, -0.52],
      ]);
      motif([
        [side * 0.18, -0.28],
        [side * 0.24, -0.22],
        [side * 0.23, -0.31],
      ]);
    }
    s.tube(
      [
        [-0.53, 0.02, 0.01],
        [0.53, 0.02, 0.01],
      ],
      [0.033, 0.033],
      7,
      P.ochre,
      { cap: 'both' },
    );
  });
}

// Hops drying along the wall plate, above the beds and tool pegs.
export function lodgeHops(s: Shape, x: number, z: number, length: number) {
  for (let i = 0; i < 16; i++) {
    const xx = x + (length * i) / 16,
      yy = 2.77 - 0.23 * Math.sin((i * Math.PI) / 16);
    const end = yy - s.rr(0.07, 0.42);
    s.tube(
      [
        [xx, yy, z],
        [xx + 0.06, end, z + 0.05],
      ],
      [0.017, 0.009],
      5,
      P.wood,
    );
    for (let j = 0; j < 4; j++) {
      const side = j % 2 ? 1 : -1,
        y = end + j * 0.074;
      s.poly(
        [
          [xx + 0.06, y + 0.04, z + 0.06],
          [xx + side * 0.1, y + 0.09, z + 0.1],
          [xx + side * 0.17, y + 0.01, z + 0.07],
          [xx + side * 0.09, y - 0.035, z + 0.12],
        ],
        j % 3 ? P.leaf : P.lime,
        { two: true },
      );
    }
    if (i % 3 === 0)
      s.blob(xx + 0.05, end - 0.05, z + 0.06, 0.065, 0.12, 0.065, P.hay, { sides: 6, rings: 3 });
  }
}

export function lodgeWallShelf(s: Shape, x: number, z: number) {
  s.box(x, 0.98, z, 0.32, 0.09, 1.58, P.plankLight, { skin: 'grain', bevel: 0.02 });
  for (const dz of [-0.54, 0.53])
    s.box(x - 0.05, 0.74, z + dz, 0.16, 0.24, 0.13, P.timber, { bevel: 0.025 });
  earthenware(s, x, 1.07, z - 0.52, 0.128, P.clay);
  earthenware(s, x, 1.07, z - 0.19, 0.14, P.tealDark);
  oilLamp(s, x, 1.07, z + 0.46);
}
