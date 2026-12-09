import * as THREE from 'three';
import { P } from '../../palette.ts';
import { Shape } from '../../shape.ts';
import { lamp } from './lamp.ts';
import { chestBody, CHEST_HINGE, chestLid, chute, filterSign, load, storehouse } from './storage.ts';
import { board, bridge, clockStand, den, EAVES, gateFrame, jobPost, roofPosts, shutter, thatch, trough } from './structures.ts';

/** Hinged pieces are built at their pivots. Both the registry and the live instances use the same poses. */
export const GATE_LIFT = 0.48;
export const moving = {
  thatch, veiledThatch: thatch, shutter, trough,
  water: (s: Shape) => s.poly([[-0.21, 0, -0.098], [0.43, 0, -0.098], [0.43, 0, 0.098], [-0.21, 0, 0.098]], P.ice, { toward: [0, 1, 0], skin: 'flat' }),
  slat: (s: Shape) => board(s, 0, -0.023, 0, 0.95, 0.046, 0.184, P.plankPale),
  lid: chestLid, load,
};
export type Moving = keyof typeof moving;
type Pose = (piece: Moving, x: number, y: number, z: number, rx?: number, rz?: number) => void;

export const bodies = {
  farmRoofPanel: roofPosts, farmPlankBridge: bridge, farmFloodgate: gateFrame,
  farmWaterClock: clockStand, farmHatch: roofPosts, farmSmallChest: chestBody,
  farmBigChest: chestBody, farmChute: chute, farmChuteFilter: filterSign, farmStorehouse: storehouse,
  farmDen: den, farmLamp: lamp, farmJobPost: jobPost,
};
export type FarmPart = keyof typeof bodies;
export const sizeOf = (kind: FarmPart) => kind === 'farmSmallChest' ? 0.72 : 1;

/** Clock state 0..1 fills, 1..2 tips and drains. Chest state is used/capacity. */
export function poseFarmPart(kind: FarmPart, state: number, put: Pose) {
  const fraction = Math.max(0, Math.min(1, state));
  switch (kind) {
    case 'farmRoofPanel':
      put(state ? 'veiledThatch' : 'thatch', 0, EAVES, 0);
      break;
    case 'farmFloodgate':
      put('shutter', 0, GATE_LIFT * fraction, 0);
      break;
    case 'farmHatch':
      // Hinged pairs fold toward their shared rail, leaving strips of sky between pairs.
      for (let k = 0; k < 5; k++) {
        const sign = k % 2 === 0 ? 1 : -1;
        const angle = 1.42 * fraction;
        const half = 0.095;
        const z = (k - 2) * 2 * half + sign * half * (1 - Math.cos(angle));
        put('slat', 0, EAVES + 0.025 + half * Math.sin(angle), z, sign * angle);
      }
      break;
    case 'farmWaterClock': {
      const tip = Math.max(0, Math.min(1, state - 1));
      const angle = 0.17 - 0.30 * fraction - tip * 0.58;
      put('trough', 0, 0.515, 0, 0, angle);
      if (tip < 1) {
        const depth = 0.059 + 0.073 * fraction * (1 - tip);
        put('water', -Math.sin(angle) * depth, 0.515 + Math.cos(angle) * depth, 0, 0, angle);
      }
      break;
    }
    case 'farmBigChest':
    case 'farmSmallChest':
      put('lid', ...CHEST_HINGE, -1.49 * fraction);
      if (fraction > 0) put('load', 0, 0.102 + 0.41 * fraction, 0);
      break;
  }
}

/** RGB for ordinary props. Only occupied canopy vertices opt into the shared material's screen-door fade. */
export function fadeCanopy(g: THREE.BufferGeometry, firstCorner = 0) {
  const color = g.getAttribute('color');
  const rgba = new THREE.Float32BufferAttribute(new Float32Array(color.count * 4), 4);
  for (let i = 0; i < color.count; i++)
    rgba.setXYZW(i, color.getX(i), color.getY(i), color.getZ(i), 1);
  const indices = g.getIndex()!;
  for (let i = firstCorner; i < indices.count; i++) rgba.setW(indices.getX(i), 1 / 3);
  g.setAttribute('color', rgba);
}

const previewState = (kind: FarmPart, variant: number) => {
  if (kind === 'farmSmallChest' || kind === 'farmBigChest') return variant / 2;
  if (kind === 'farmWaterClock') return variant === 0 ? 0.65 : 2;
  return variant;
};

function builder(kind: FarmPart) {
  return (variant: number, _def: unknown, detail: number) => {
    const s = new Shape(330, detail);
    let firstMovingCorner = 0;
    s.at(0, 0, 0, { scale: sizeOf(kind) }, () => {
      bodies[kind](s, variant);
      firstMovingCorner = s.mark();
      poseFarmPart(kind, previewState(kind, variant), (piece, x, y, z, rx = 0, rz = 0) => {
        s.at(x, y, z, { rx, rz }, () => moving[piece](s));
      });
    });
    const geometry = s.done();
    if (kind === 'farmRoofPanel' && variant === 1) fadeCanopy(geometry, firstMovingCorner);
    return geometry;
  };
}

export const FARM_BUILDERS = Object.fromEntries((Object.keys(bodies) as FarmPart[]).map(kind => [kind, builder(kind)]));
