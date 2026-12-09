// Grid-aligned cutaway for the room camera. North is -z, and the floor is at y = 0.
import * as THREE from 'three';
import {
  lodgeBunks,
  lodgeCounter,
  lodgeDesk,
  lodgeHearth,
  lodgeRack,
  lodgeWallShelf,
  lodgeHops,
  lodgePennon,
} from '../../features/props/builders/lodge-furniture.ts';
import { lodgeFloor } from '../../features/props/builders/lodge-floor.ts';
import { P } from '../../features/props/palette.ts';
import { Shape } from '../../features/props/shape.ts';
import { sizeOf, type RoomDef, type RoomId } from '../interiors/rooms.sim.ts';

import { granaryFurniture } from './granary-furniture.ts';
import { farmhouseFurniture } from './farmhouse-furniture.ts';
import { kennelFurniture } from './kennel-furniture.ts';
import { dyeRunner } from './town-room-rugs.ts';

type Furniture = (s: Shape, x: number, z: number, width: number) => void;
const WORK_ROOMS: Record<Exclude<RoomId, 'lodge'>, Partial<Record<string, Furniture>>> = {
  granary: granaryFurniture, farmhouse: farmhouseFurniture, kennel: kennelFurniture,
};

export const WALL = 2.8;
export const FRONT_WALL = 0.5;

export interface Room3d {
  readonly group: THREE.Group;
  update(time: number): void;
  dispose(): void;
}

function windowBay(s: Shape, glass: Shape, x: number) {
  const y = 1.2,
    z = 0.74,
    radius = 0.6;
  s.box(x, y, z, 1.42, 0.9, 0.15, P.wood, { skin: 'grain', bevel: 0.035 });
  glass.box(x, y + 0.07, z + 0.075, 1.15, 0.8, 0.02, P.lampHot);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 12,
      b = ((i + 1) * Math.PI) / 12;
    const edge = (angle: number, r: number): [number, number, number] => [
      x + Math.cos(angle) * r,
      y + 0.89 + Math.sin(angle) * r,
      z + 0.085,
    ];
    glass.poly([[x, y + 0.88, z + 0.085], edge(a, radius), edge(b, radius)], P.lampHot, {
      toward: [0, 0, 1],
    });
    s.poly(
      [edge(a, radius), edge(a, radius + 0.11), edge(b, radius + 0.11), edge(b, radius)],
      P.plankLight,
      { toward: [0, 0, 1] },
    );
  }
  for (const dx of [-0.29, 0, 0.29]) {
    const h = 0.87 + Math.sqrt(radius ** 2 - dx ** 2);
    s.box(x + dx, y + 0.07, z + 0.1, 0.046, h - 0.07, 0.048, P.ochre);
  }
  for (const dy of [0.47, 0.87])
    s.box(x, y + dy, z + 0.1, 1.2, 0.05, 0.05, P.plank, { skin: 'grain' });
  s.box(x, y - 0.07, z + 0.06, 1.54, 0.13, 0.31, P.plankLight, { skin: 'grain', bevel: 0.025 });
}

function shell(s: Shape, glass: Shape, room: RoomDef) {
  const { w, d } = sizeOf(room);
  s.box(w / 2, -0.24, d / 2, w, 0.23, d, P.timber, { skin: 'grain', bevel: 0.045 });
  s.box(w / 2, 0, 0.43, w - 0.42, WALL, 0.41, P.plaster, { bevel: 0.025 });
  for (const y of [0.1, 0.84, WALL - 0.15])
    s.box(w / 2, y, 0.47, w - 0.34, 0.175, 0.53, P.wood, { skin: 'grain', bevel: 0.025 });
  for (const x of [0.55, 3.78, 6.5, 9.22, w - 0.55]) {
    s.box(x, 0, 0.5, 0.22, WALL, 0.5, P.timber, { skin: 'grain', bevel: 0.025 });
    for (const side of [-1, 1]) {
      if (x + side < 0 || x + side > w) continue;
      s.poly(
        [
          [x, 1.98, 0.73],
          [x + side * 0.72, 2.68, 0.73],
          [x + side * 0.5, 2.68, 0.73],
          [x, 2.23, 0.73],
        ],
        P.plank,
        { two: true },
      );
    }
  }
  if (room.id === 'lodge') lodgePennon(s, 7.92, 2.64, 0.77, 1.24);
  if (room.id === 'lodge' || room.id === 'farmhouse') {
    lodgeHops(s, 3.91, 0.77, 1.94);
    lodgeHops(s, 9.43, 0.77, 2.64);
  }
  windowBay(s, glass, 5.1);
  windowBay(s, glass, 10.86);
  for (const x of [0.52, w - 0.52]) {
    s.box(x, 0, d / 2, 0.34, WALL, d - 1, P.plaster);
    for (const y of [0.12, 0.81, WALL - 0.13])
      s.box(x, y, d / 2, 0.43, 0.15, d - 1, P.wood, { skin: 'grain', bevel: 0.02 });
    for (const z of [0.55, 3.3, 6.1, d - 1.13])
      s.box(x, 0, z, 0.52, WALL, 0.22, P.timber, { skin: 'grain', bevel: 0.025 });
    // The cutaway ends in a short newel before the entrance.
    s.box(x, 0, d - 0.64, 0.58, FRONT_WALL, 0.6, P.plankLight, { skin: 'grain', bevel: 0.035 });
  }
  lodgeWallShelf(s, 0.81, 4.48);
  lodgeWallShelf(s, w - 0.81, 7.33);
  const door = room.grid[d - 1].indexOf('D');
  for (const [a, b] of [
    [0.5, door],
    [door + 1, w - 0.5],
  ]) {
    const x = (a + b) / 2;
    s.box(x, 0, d - 0.48, b - a, 0.42, 0.42, P.sandDark);
    s.box(x, 0.39, d - 0.48, b - a, 0.11, 0.5, P.plankLight, { skin: 'grain', bevel: 0.025 });
    for (const xx of [a + 0.12, b - 0.12])
      s.box(xx, 0, d - 0.48, 0.24, FRONT_WALL, 0.52, P.wood, { skin: 'grain', bevel: 0.02 });
  }
  s.box(door + 0.5, 0, d - 0.48, 0.98, 0.038, 0.83, P.burlapLight);
  for (let i = 0; i < 7; i++)
    s.box(door + 0.5, 0.038, d - 0.81 + i * 0.11, 0.94, 0.012, 0.024, P.plank, { skin: 'grain' });
}

export function buildRoom3d(room: RoomDef): Room3d {
  const { w, d } = sizeOf(room);
  const s = new Shape(352),
    glass = new Shape(353);
  shell(s, glass, room);
  // The west shelf carries a lamp. A working hearth supplies the warm light in rooms that have one.
  let hx = 0.81,
    hz = 4.67,
    cx = 0,
    cz = 0;
  const shade: Array<[number, number, number, number]> = [];
  for (let z = 0; z < d; z++)
    for (let x = 0; x < w; x++) {
      const ch = room.grid[z][x];
      if (room.grid[z][x - 1] === ch || room.grid[z - 1]?.[x] === ch) continue;
      if (room.id !== 'lodge') {
        const build = WORK_ROOMS[room.id][ch];
        if (!build) continue;
        let width = 1, depth = 1;
        while (room.grid[z][x + width] === ch) width++;
        while (room.grid[z + depth]?.[x] === ch) depth++;
        build(s, x, z, width);
        shade.push([x + width / 2, z + depth / 2, width / 2 + 0.28, depth / 2 + 0.24]);
        if (ch === 'h') { hx = x + 1.5; hz = z + 0.74; }
        if (ch === 't') {
          cx = x + (room.id === 'granary' ? 0.3 : 1.65);
          cz = z + 0.55;
        }
        continue;
      }
      switch (ch) {
        case 'h':
          lodgeHearth(s, x, z);
          hx = x + 1.5;
          hz = z + 0.74;
          shade.push([hx, z + 0.63, 1.75, 0.97]);
          break;
        case 'c':
          lodgeCounter(s, x, z);
          cx = x + 0.4;
          cz = z + 0.47;
          shade.push([x + 2, z + 0.58, 2.55, 0.8]);
          break;
        case 't':
          lodgeDesk(s, x, z);
          shade.push([x + 1, z + 0.91, 1.4, 1.28]);
          break;
        case 'r':
          lodgeRack(s, x, z);
          shade.push([x + 1, z + 0.45, 1.19, 0.62]);
          break;
        case 'b':
          lodgeBunks(s, x, z);
          shade.push([x + 1, z + 1.02, 1.29, 1.39]);
          break;
      }
    }
  const group = new THREE.Group();
  group.name = 'interior-3d';
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false });
  paint.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
      attribute vec4 aSkin;
      varying vec4 vLodgeSkin;
      varying vec3 vLodgePos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vLodgeSkin = aSkin;
      vLodgePos = position;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec4 vLodgeSkin;
      varying vec3 vLodgePos;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec3 p = vLodgePos;
      float brush = sin(p.x*19. + sin(p.y*33.) + p.z*12.) * sin(p.y*15. + p.z*18.);
      diffuseColor.rgb *= 1. + .035*brush;
      if (vLodgeSkin.x > 32.) {
        vec2 uv = vLodgeSkin.zw;
        float band = uv.x*48. + 1.8*sin(uv.y*2.8 + uv.x*9.) + .8*sin(uv.y*5.);
        diffuseColor.rgb *= 1. + .10*sin(band) - .12*pow(.5+.5*sin(band*2.), 6.);
      }`,
      );
  };
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const floorMap = lodgeFloor(w, d, shade);
  if (room.id !== 'lodge') dyeRunner(floorMap.image, w, d, room.id);
  const boards = new THREE.MeshLambertMaterial({ map: floorMap, fog: false });
  const wood = new THREE.Mesh(s.done(), paint),
    windows = new THREE.Mesh(glass.done(), lit);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), boards);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(w / 2, -0.001, d / 2);
  const fill = new THREE.HemisphereLight(0xfff0dc, 0xc5a8a3, 1.53);
  const key = new THREE.DirectionalLight(0xffebc8, 1.5);
  key.position.set(-4, 8, 5);
  const hearth = new THREE.PointLight(0xff963e, 6, 5, 1.65);
  hearth.position.set(hx, 0.66, hz + 0.27);
  const lamp = new THREE.PointLight(0xffcc79, 2.4, 4, 1.7);
  lamp.position.set(cx, 1.59, cz);
  group.add(wood, windows, floor, fill, key, key.target, hearth, lamp);
  return {
    group,
    update(time) {
      hearth.intensity = 6 + 0.55 * Math.sin(time * 7.3) + 0.31 * Math.sin(time * 17.9);
    },
    dispose() {
      for (const mesh of [wood, windows, floor]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      floorMap.dispose();
      group.removeFromParent();
    },
  };
}
