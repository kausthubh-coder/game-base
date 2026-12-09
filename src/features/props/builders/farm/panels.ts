// These two panels stay in the yard mesh. A roof changes only its alpha and a gate
// moves straight up. Neither needs a separate draw for each pose.
import * as THREE from 'three';
import type { Shape } from '../../shape.ts';
import { GATE_LIFT, moving, poseFarmPart } from './index.ts';

export type PanelKind = 'farmRoofPanel' | 'farmFloodgate';
export interface PanelCorners { placement: number; kind: PanelKind; start: number; end: number }

/** Called inside the same placement transform as the posts. The initial gate is always shut. */
export function addPanel(shape: Shape, kind: PanelKind, placement: number): PanelCorners {
  const start = shape.mark();
  poseFarmPart(kind, 0, (piece, x, y, z) => {
    shape.at(x, y, z, {}, () => moving[piece](shape));
  });
  return { kind, placement, start, end: shape.mark() };
}

export function bindPanels(geometry: THREE.BufferGeometry, corners: readonly PanelCorners[], states: Float64Array) {
  const indices = geometry.getIndex()!;
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  if (corners.some(p => p.kind === 'farmRoofPanel')) {
    const rgb = geometry.getAttribute('color');
    const rgba = new THREE.Float32BufferAttribute(new Float32Array(rgb.count * 4), 4);
    for (let i = 0; i < rgb.count; i++) rgba.setXYZW(i, rgb.getX(i), rgb.getY(i), rgb.getZ(i), 1);
    geometry.setAttribute('color', rgba.setUsage(THREE.DynamicDrawUsage));
  }
  const color = geometry.getAttribute('color') as THREE.BufferAttribute;
  if (corners.some(p => p.kind === 'farmFloodgate')) {
    position.setUsage(THREE.DynamicDrawUsage);
    // Include a raised shutter even when the layout was built with every gate down.
    geometry.boundingSphere!.radius += GATE_LIFT;
    geometry.boundingBox!.max.y += GATE_LIFT;
  }
  return corners.map(({ placement, kind, start, end }) => {
    const vertices = [...new Set(indices.array.subarray(start, end))];
    const roof = kind === 'farmRoofPanel';
    const attribute = roof ? color : position;
    const original = roof ? null : vertices.map(i => position.getY(i));
    const first = Math.min(...vertices), last = Math.max(...vertices);
    const count = (last - first + 1) * attribute.itemSize;
    const range = { start: first * attribute.itemSize, count };
    function apply(state: number) {
      if (original) {
        const lift = GATE_LIFT * Math.max(0, Math.min(1, state));
        for (let k = 0; k < vertices.length; k++) position.setY(vertices[k], original[k] + lift);
      } else {
        const alpha = state ? 1 / 3 : 1;
        for (const i of vertices) color.setW(i, alpha);
      }
      if (!attribute.updateRanges.includes(range)) {
        range.count = count; // Three merges adjacent upload ranges in place.
        attribute.updateRanges.push(range);
      }
      attribute.needsUpdate = true;
    }
    apply(states[placement]);
    return { placement, apply };
  });
}
