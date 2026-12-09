import { expect, test } from 'bun:test';
import * as THREE from 'three';
import { QUALITY } from '../../../../content/quality.ts';
import { buildProp } from '../../build.ts';
import { createFarmPartBatch, type FarmPartPlacement } from './batch.ts';
import { EAVES } from './structures.ts';

test('only the occupied thatch fades, including its ridge and fascia', () => {
  const roof = buildProp('farmRoofPanel', 1);
  const color = roof.getAttribute('color'), position = roof.getAttribute('position');
  let solid = 0, faded = 0;
  for (let i = 0; i < color.count; i++) {
    if (color.getW(i) === 1) {
      expect(position.getY(i)).toBeLessThan(EAVES + 0.0001);
      solid++;
    } else {
      expect(position.getY(i)).toBeGreaterThan(EAVES - 0.0001);
      expect(color.getW(i)).toBeCloseTo(1 / 3);
      faded++;
    }
  }
  expect(solid).toBeGreaterThan(0);
  expect(faded).toBeGreaterThan(0);
  roof.dispose();
});

test('every good lifts a hinged lid, and the shared batches scale and rotate each chest in its own tile', () => {
  const parts: FarmPartPlacement[] = [
    { kind: 'farmSmallChest', x: 11, y: 2, z: 5, turn: Math.PI / 2 },
    { kind: 'farmBigChest', x: -4, y: 1, z: 6 },
  ];
  const mat = new THREE.MeshBasicMaterial();
  const batch = createFarmPartBatch(parts, QUALITY.low.propDetail, mat);
  const lid = batch.group.children.find(m => m instanceof THREE.InstancedMesh && m.visible) as THREE.InstancedMesh;
  const matrix = new THREE.Matrix4();
  function edgeY(index: number) {
    lid.getMatrixAt(index, matrix);
    return new THREE.Vector3(0, 0, 0.785).applyMatrix4(matrix).y;
  }
  const emptySmall = edgeY(0), emptyBig = edgeY(1);
  batch.update(i => i === 0 ? 1 / 40 : 1 / 400);
  expect(edgeY(0)).toBeGreaterThan(emptySmall);
  expect(edgeY(1)).toBeGreaterThan(emptyBig);
  batch.update(() => 1);
  expect(edgeY(0) - emptySmall).toBeCloseTo((edgeY(1) - emptyBig) * 0.72);
  lid.getMatrixAt(0, matrix);
  const hinge = new THREE.Vector3().setFromMatrixPosition(matrix);
  expect(hinge.x).toBeCloseTo(11 - 0.388 * 0.72);
  expect(hinge.z).toBeCloseTo(5);
  batch.update(() => 0);
  expect(edgeY(0)).toBeCloseTo(emptySmall);
  batch.dispose();
  mat.dispose();
});

test('a mixed yard leaves four of the ten low draws for ground, lamp pools, marks and bubbles', () => {
  const states: Pick<FarmPartPlacement, 'x' | 'kind' | 'state'>[] = [
    { kind: 'farmRoofPanel', x: 0, state: 0 }, { kind: 'farmRoofPanel', x: 2, state: 1 },
    { kind: 'farmFloodgate', x: 4, state: 0 }, { kind: 'farmFloodgate', x: 6, state: 1 },
    { kind: 'farmWaterClock', x: 8, state: .6 }, { kind: 'farmHatch', x: 10, state: 1 },
    { kind: 'farmBigChest', x: 12, state: .5 },
  ];
  const parts = states.map(p => ({ ...p, y: 3, z: 1 }));
  const mat = new THREE.MeshBasicMaterial();
  const batch = createFarmPartBatch(parts, QUALITY.low.propDetail, mat);
  expect(batch.group.children.filter(m => m.visible).length).toBeLessThanOrEqual(6);
  batch.update(i => i < 4 ? 1 - parts[i].state! : parts[i].state!);
  expect(batch.group.children.filter(m => m.visible).length).toBeLessThanOrEqual(6);
  batch.dispose();
  mat.dispose();
});

test('the occupied canopy and rising shutter change independently and return to their original poses', () => {
  const material = new THREE.MeshBasicMaterial();
  const batch = createFarmPartBatch([
    { kind: 'farmRoofPanel', x: 0, y: 0, z: 0 },
    { kind: 'farmFloodgate', x: 3, y: 0, z: 0, turn: Math.PI / 2 },
  ], QUALITY.high.propDetail, material);
  const mesh = batch.group.children[0] as THREE.Mesh<THREE.BufferGeometry>;
  const pos = mesh.geometry.getAttribute('position'), color = mesh.geometry.getAttribute('color');
  const rest = pos.array.slice();
  batch.update(i => i === 0 ? 1 : .5);
  let lifted = 0, faded = 0;
  for (let i = 0; i < pos.count; i++) {
    const rise = pos.getY(i) - rest[i * 3 + 1];
    if (rise > .001) {
      expect(pos.getX(i)).toBeGreaterThan(2);
      expect(rise).toBeCloseTo(.24);
      lifted++;
    }
    if (color.getW(i) < 1) {
      expect(pos.getX(i)).toBeLessThan(1);
      expect(pos.getY(i)).toBeGreaterThanOrEqual(EAVES - .0001);
      faded++;
    }
  }
  expect(lifted).toBeGreaterThan(0);
  expect(faded).toBeGreaterThan(0);
  batch.update(() => 0);
  expect(pos.array).toEqual(rest);
  for (let i = 0; i < pos.count; i++) expect(color.getW(i)).toBe(1);
  batch.dispose();
  material.dispose();
});
