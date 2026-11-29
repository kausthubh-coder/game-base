// The 3D look of a room behind a door (`?interiors=3d`): built in the engine from the room's grid, roofless, with
// the dark outside round it. This is the one file for the room's pieces. It is grey box now: each kind of cell is a
// box or two in a flat colour. To dress a room, change what `piece` puts for a cell, or swap a cell's boxes for a
// model of the props feature, and keep the footprint: the rules walk the grid (src/game/interiors/rooms.sim.ts).
//
// Space: the room's north-west corner is at the group's origin, x east and z south, one block a unit, the floor at y 0.
// Every mesh of one material is merged into one, so a room costs a draw call a material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sizeOf, type RoomDef } from '../interiors/rooms.sim.ts';

/** How tall the walls stand. The south wall, between the camera and the room, is low, like a doll's house. */
export const WALL = 2.8;
export const FRONT_WALL = 0.5;

export interface Room3d {
  readonly group: THREE.Group;
  /** Where the hearth's light is, for the flicker. */
  update(time: number): void;
  dispose(): void;
}

type Paint = 'plaster' | 'timber' | 'stone' | 'wood' | 'cloth' | 'floor' | 'ember' | 'iron' | 'dark';

const COLORS: Record<Paint, number> = {
  plaster: 0xd9c9a8,
  timber: 0x6b4a2f,
  stone: 0x8a8378,
  wood: 0x9a6b40,
  cloth: 0x7d8f6a,
  floor: 0xa8804f,
  ember: 0xff9a3c,
  iron: 0x55565c,
  dark: 0x1a1410,
};

/** One box: its corner in the room's blocks and its size. */
type Box = [x: number, y: number, z: number, w: number, h: number, d: number, paint: Paint];

/** The boxes of one cell, by its character in the grid. `front` is true on the south wall's row. */
function piece(ch: string, x: number, z: number, front: boolean, room: RoomDef): Box[] {
  const { w } = sizeOf(room);
  switch (ch) {
    case '#': {
      const h = front ? FRONT_WALL : WALL;
      const boxes: Box[] = [[x, 0, z, 1, h, 1, 'plaster'], [x, 0, z, 1, Math.min(h, 0.35), 1, 'stone']];
      // A beam along the top of the tall walls, and posts at the corners.
      if (!front) boxes.push([x, h - 0.2, z, 1, 0.2, 1, 'timber']);
      if ((x === 0 || x === w - 1) && (z === 0 || front)) boxes.push([x - 0.05, 0, z - 0.05, 1.1, front ? FRONT_WALL + 0.3 : WALL + 0.1, 1.1, 'timber']);
      return boxes;
    }
    case 'D':
      // The doorway in the low south wall: two posts a little over the wall, and a mat. No lintel: it would hide the hero.
      return [[x - 0.1, 0, z + 0.3, 0.2, FRONT_WALL + 0.5, 0.4, 'timber'], [x + 0.9, 0, z + 0.3, 0.2, FRONT_WALL + 0.5, 0.4, 'timber'], [x + 0.1, 0, z, 0.8, 0.03, 0.9, 'cloth']];
    case 'h':
      // A stone hearth against the north wall with a fire in its mouth.
      return [[x, 0, z, 1, 1.4, 1, 'stone'], [x + 0.15, 0.1, z + 0.55, 0.7, 0.6, 0.46, 'dark'], [x + 0.3, 0.12, z + 0.6, 0.4, 0.25, 0.3, 'ember'], [x - 0.02, 1.4, z, 1.04, 0.15, 1.04, 'timber']];
    case 'r':
      // A board on the wall with pegs, and an axe on them.
      return [[x, 1.0, z, 1, 0.8, 0.12, 'timber'], [x + 0.2, 1.1, z + 0.1, 0.08, 0.6, 0.08, 'wood'], [x + 0.12, 1.55, z + 0.1, 0.26, 0.18, 0.05, 'iron']];
    case 'b':
      // A bunk: a frame, a mattress, a blanket.
      return [[x + 0.05, 0, z + 0.05, 0.9, 0.45, 0.9, 'timber'], [x + 0.1, 0.45, z + 0.1, 0.8, 0.15, 0.8, 'plaster'], [x + 0.1, 0.6, z + 0.35, 0.8, 0.05, 0.55, 'cloth']];
    case 't':
      return [[x + 0.05, 0.7, z + 0.05, 0.9, 0.1, 0.9, 'wood'], [x + 0.4, 0, z + 0.4, 0.2, 0.7, 0.2, 'timber']];
    case 'c':
      return [[x, 0, z + 0.1, 1, 1.0, 0.8, 'wood'], [x - 0.02, 1.0, z + 0.05, 1.04, 0.08, 0.9, 'timber']];
    default:
      return [];
  }
}

function boxGeometry([x, y, z, w, h, d]: Box): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x + w / 2, y + h / 2, z + d / 2);
  return g;
}

export function buildRoom3d(room: RoomDef): Room3d {
  const group = new THREE.Group();
  group.name = 'interior-3d';
  const { w, d } = sizeOf(room);
  const byPaint = new Map<Paint, THREE.BufferGeometry[]>();
  const add = (box: Box): void => {
    const list = byPaint.get(box[6]) ?? [];
    list.push(boxGeometry(box));
    byPaint.set(box[6], list);
  };
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) for (const box of piece(room.grid[z][x], x, z, z === d - 1, room)) add(box);
  // The floor under everything, and a rug in the middle.
  add([0, -0.1, 0, w, 0.1, d, 'floor']);
  add([3, 0, 6.5, 6, 0.02, 2, 'cloth']);

  const materials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  for (const [paint, list] of byPaint) {
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) continue;
    const material = paint === 'ember'
      ? new THREE.MeshBasicMaterial({ color: COLORS.ember, fog: false })
      : new THREE.MeshLambertMaterial({ color: COLORS[paint], fog: false });
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = `interior-${paint}`;
    group.add(mesh);
    materials.push(material);
    geometries.push(merged);
  }

  // Light: a warm room light, the hearth's flicker and a lamp over the counter.
  const fill = new THREE.HemisphereLight(0xfff0d8, 0x40302a, 1.3);
  const hearthAt = firstCell(room, 'h');
  const hearth = new THREE.PointLight(0xff9a50, 14, 9, 1.6);
  hearth.position.set(hearthAt.x + 1, 1.0, hearthAt.z + 1.2);
  const lampAt = firstCell(room, 'c');
  const lamp = new THREE.PointLight(0xffd6a0, 10, 10, 1.6);
  lamp.position.set(lampAt.x + 1.5, 2.4, lampAt.z + 0.5);
  group.add(fill, hearth, lamp);

  return {
    group,
    update(time) {
      hearth.intensity = 14 * (0.85 + 0.1 * Math.sin(time * 7.3) + 0.05 * Math.sin(time * 17.9));
    },
    dispose() {
      for (const m of materials) m.dispose();
      for (const g of geometries) g.dispose();
      group.removeFromParent();
    },
  };
}

function firstCell(room: RoomDef, ch: string): { x: number; z: number } {
  for (let z = 0; z < room.grid.length; z++) {
    const x = room.grid[z].indexOf(ch);
    if (x >= 0) return { x, z };
  }
  return { x: 1, z: 1 };
}
