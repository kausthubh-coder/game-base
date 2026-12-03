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
