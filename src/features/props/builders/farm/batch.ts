// One fixed mesh per yard. Each kind of moving piece instances across the whole yard,
// including one shared pair of lid/load batches for both sizes of chest.
import * as THREE from 'three';
import { Shape } from '../../shape.ts';
import { bodies, fadeCanopy, type FarmPart, type Moving, moving, poseFarmPart, sizeOf } from './index.ts';

export interface FarmPartPlacement {
  kind: FarmPart;
  /** Ground centre in metres. */
  x: number;
  y: number;
  z: number;
  /** Yaw in radians. The outlet and sign face +z at zero. */
  turn?: number;
  /** Fixed chute route or filter mode, in prop registry order. */
  variant?: number;
  /** Initial moving state. See README.md. */
  state?: number;
}

/** Build after a layout or quality change. The caller owns the supplied prop material. */
export function createFarmPartBatch(parts: readonly FarmPartPlacement[], detail: number, material: THREE.Material) {
  const group = new THREE.Group();
  group.name = 'farm-parts';
  const fixed = new Shape(330, detail);
  const capacities = new Map<Moving, number>();
  const states = new Float64Array(parts.length);
  const animated: number[] = [];
  const transforms: THREE.Matrix4[] = [];
  const pen = new THREE.Object3D();
  const reserve = (piece: Moving) => capacities.set(piece, (capacities.get(piece) ?? 0) + 1);
  for (const [i, p] of parts.entries()) {
    const scale = sizeOf(p.kind), turn = p.turn ?? 0;
    fixed.at(p.x, p.y, p.z, { ry: turn, scale }, () => bodies[p.kind](fixed, p.variant ?? 0));
    // The two endpoints cover all pieces, including the alternate canopy and the chest contents.
    let hasMotion = false;
    poseFarmPart(p.kind, 0, piece => { hasMotion = true; reserve(piece); });
    poseFarmPart(p.kind, 1, reserve);
    if (hasMotion) {
      animated.push(i);
      pen.position.set(p.x, p.y, p.z);
      pen.rotation.set(0, turn, 0);
      pen.scale.setScalar(scale);
      pen.updateMatrix();
      transforms[i] = pen.matrix.clone();
    }
    states[i] = p.state ?? 0;
  }
  const base = new THREE.Mesh(fixed.done(), material);
  if (parts.length) group.add(base);
  const batches = new Map<Moving, THREE.InstancedMesh>();
  for (const [piece, capacity] of capacities) {
    const s = new Shape(330, detail);
    moving[piece](s);
    const geometry = s.done();
    if (piece === 'veiledThatch') fadeCanopy(geometry);
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Every pivot stays inside its tile, above the fixed mesh, even as a lid or slat tips.
    mesh.boundingSphere = base.geometry.boundingSphere!.clone();
    mesh.boundingSphere.radius += 1.5;
    batches.set(piece, mesh);
    group.add(mesh);
  }
  pen.scale.setScalar(1);
  const world = new THREE.Matrix4();
  let placement = 0;
  const put = (piece: Moving, x: number, y: number, z: number, rx = 0, rz = 0) => {
    const mesh = batches.get(piece)!;
    pen.position.set(x, y, z);
    pen.rotation.set(rx, 0, rz);
    pen.updateMatrix();
    world.multiplyMatrices(transforms[placement]!, pen.matrix);
    mesh.setMatrixAt(mesh.count++, world);
  };
  function drawStates() {
    for (const mesh of batches.values()) mesh.count = 0;
    for (const i of animated) {
      placement = i;
      poseFarmPart(parts[i]!.kind, states[i]!, put);
    }
    for (const mesh of batches.values()) {
      mesh.visible = mesh.count !== 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
  }
  drawStates();
  return {
    group,
    update(stateAt: (placement: number) => number) {
      let changed = false;
      for (const i of animated) {
        const next = stateAt(i);
        if (next === states[i]) continue;
        states[i] = next;
        changed = true;
      }
      if (changed) drawStates();
    },
    dispose() {
      group.removeFromParent();
      base.geometry.dispose();
      for (const mesh of batches.values()) {
        mesh.dispose();
        mesh.geometry.dispose();
      }
      group.clear();
    },
  };
}
