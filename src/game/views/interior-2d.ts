// The 2D look of a room behind a door (`?interiors=2d`): one painted picture of the whole room, seen from above and
// a little to the south, laid flat on the room's floor. The characters stand on it as sprites, as in the world.
//
// The north wall's face fills the top row. The painted furniture sits over the solid cells in rooms.sim.ts.
import * as THREE from 'three';
import { sizeOf, type RoomDef, type RoomId } from '../interiors/rooms.sim.ts';

/** Pixels a block in a room's picture. */
export const ROOM_PIXELS = 80;

/** The painted pictures, by room. An unpainted room uses the placeholder. */
export const ART: Partial<Record<RoomId, string>> = {
  lodge: '/assets/interiors/lodge-2d.png',
};

export interface Room2d {
  readonly group: THREE.Group;
  dispose(): void;
}

async function artUrl(id: RoomId, source: string, signal: AbortSignal): Promise<string> {
  const base = `${import.meta.env.BASE_URL}assets/`;
  // The production build replaces the source file with the fingerprinted path in the manifest.
  const response = await fetch(`${base}manifest.json`, { signal });
  if (!response.ok) return source;
  const manifest = await response.json() as { interiors?: { textures?: Partial<Record<RoomId, string>> } };
  const path = manifest.interiors?.textures?.[id];
  return path ? base + path : source;
}

export function buildRoom2d(room: RoomDef): Room2d {
  const { w, d } = sizeOf(room);
  const group = new THREE.Group();
  group.name = 'interior-2d';
  const pending = new AbortController();
  const texture = new THREE.Texture<HTMLCanvasElement | HTMLImageElement>(placeholder(room));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  const source = ART[room.id];
  if (source) {
    void artUrl(room.id, source, pending.signal)
      .then((url) => pending.signal.aborted ? null : new THREE.ImageLoader().loadAsync(url))
      .then((picture) => {
        if (!picture || pending.signal.aborted) return;
        texture.image = picture;
        texture.needsUpdate = true;
      })
      .catch(() => { /* Keep the placeholder if the painting is unavailable. */ });
  }
  const material = new THREE.MeshBasicMaterial({ map: texture, fog: false });
  const geometry = new THREE.PlaneGeometry(w, d);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(w / 2, 0, d / 2);
  const plane = new THREE.Mesh(geometry, material);
  plane.name = 'interior-picture';
  group.add(plane);
  return {
    group,
    dispose() {
      pending.abort();
      texture.dispose();
      material.dispose();
      geometry.dispose();
      group.removeFromParent();
    },
  };
}

/** A painted-looking stand-in: boards, the back wall standing up, and each piece of furniture from above. */
function placeholder(room: RoomDef): HTMLCanvasElement {
  const P = ROOM_PIXELS;
  const { w, d } = sizeOf(room);
  const canvas = document.createElement('canvas');
  canvas.width = w * P;
  canvas.height = d * P;
  const g = canvas.getContext('2d')!;
  // Boards, running east to west, with a little grain.
  g.fillStyle = '#a77d4c';
  g.fillRect(0, 0, w * P, d * P);
  for (let row = 0; row < d * 4; row++) {
    g.fillStyle = row % 2 ? '#9c7244' : '#ab8250';
    g.fillRect(0, row * P / 4, w * P, P / 4 - 2);
    g.fillStyle = '#7d5a35';
    for (let x = (row * 37) % 160; x < w * P; x += 160) g.fillRect(x, row * P / 4, 2, P / 4);
  }
  // A rug in front of the counter.
  g.fillStyle = '#6f7f5c';
  g.fillRect(3 * P, 6.5 * P, 6 * P, 2 * P);
  g.strokeStyle = '#c9b27a';
  g.lineWidth = 6;
  g.strokeRect(3.15 * P, 6.65 * P, 5.7 * P, 1.7 * P);

  const cell = (x: number, z: number, fill: string, inset = 0): void => {
    g.fillStyle = fill;
    g.fillRect(x * P + inset, z * P + inset, P - 2 * inset, P - 2 * inset);
  };
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const ch = room.grid[z][x];
    if (ch === '#') {
      // The north wall shows its face, plaster over a timber base; the others are seen from above as their top.
      if (z === 0) {
        g.fillStyle = '#e2d3b2'; g.fillRect(x * P, 0, P, P);
        g.fillStyle = '#6b4a2f'; g.fillRect(x * P, P * 0.78, P, P * 0.22); g.fillRect(x * P, 0, P, P * 0.1);
      } else cell(x, z, '#5b4330');
    } else if (ch === 'h') {
      cell(x, z, '#8a8378', 2);
      g.fillStyle = '#2a1a12'; g.fillRect(x * P + 14, z * P + 30, P - 28, P - 34);
      g.fillStyle = '#ff9a3c'; g.fillRect(x * P + 26, z * P + 50, P - 52, 18);
    } else if (ch === 'r') {
      cell(x, z, '#6b4a2f', 18);
      g.fillStyle = '#55565c'; g.fillRect(x * P + 24, z * P + 22, 26, 14);
    } else if (ch === 'b') {
      cell(x, z, '#6b4a2f', 4);
      cell(x, z, '#e6dcc4', 10);
      g.fillStyle = '#7d8f6a'; g.fillRect(x * P + 10, z * P + 34, P - 20, P - 44);
    } else if (ch === 't') {
      cell(x, z, '#8f6238', 3);
    } else if (ch === 'c') {
      cell(x, z, '#8f6238', 1);
      g.fillStyle = '#6b4a2f'; g.fillRect(x * P, z * P + P - 14, P, 14);
    } else if (ch === 'D') {
      g.fillStyle = '#5b4330'; g.fillRect(x * P - 6, z * P, 12, P); g.fillRect((x + 1) * P - 6, z * P, 12, P);
      g.fillStyle = '#7d8f6a'; g.fillRect(x * P + 10, z * P + 6, P - 20, P - 24);
    }
  }
  // A soft shadow under the north wall, so the room reads as standing up.
  const shade = g.createLinearGradient(0, P, 0, P * 1.6);
  shade.addColorStop(0, 'rgba(40,25,15,0.45)');
  shade.addColorStop(1, 'rgba(40,25,15,0)');
  g.fillStyle = shade;
  g.fillRect(P, P, (w - 2) * P, P * 0.6);
  return canvas;
}
