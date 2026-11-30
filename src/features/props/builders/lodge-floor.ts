// The board grain, contact shade and woven entrance runner share a single floor painting.
import * as THREE from 'three';

export function lodgeFloor(
  width: number,
  depth: number,
  shade: readonly (readonly [number, number, number, number])[],
) {
  const canvas = document.createElement('canvas');
  const density = 80;
  canvas.width = width * density;
  canvas.height = depth * density;
  const p = canvas.getContext('2d')!;
  p.scale(density, density);
  let seed = 163;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  p.fillStyle = '#6a4a36';
  p.fillRect(0, 0, width, depth);
  for (let row = 0; row < depth * 3; row++) {
    for (let x = -rand() * 3; x < width; ) {
      const z = row / 3,
        w = 2 + rand() * 1.8;
      const grain = p.createLinearGradient(0, z, 0, z + 1 / 3);
      const hue = 26 + rand() * 6,
        light = 49 + rand() * 7;
      grain.addColorStop(0, `hsl(${hue} 39% ${light + 6}%)`);
      grain.addColorStop(0.18, `hsl(${hue} 38% ${light}%)`);
      grain.addColorStop(1, `hsl(${hue} 37% ${light - 3}%)`);
      p.fillStyle = grain;
      p.fillRect(x + 0.008, z + 0.014, w - 0.018, 0.319);
      for (let j = 0; j < 8; j++) {
        const a = x + 0.03 + rand() * (w - 0.8),
          b = z + 0.04 + rand() * 0.24;
        p.beginPath();
        p.moveTo(a, b);
        p.bezierCurveTo(a + 0.23, b - 0.038, a + 0.45, b + 0.023, a + 0.65, b - 0.008);
        p.lineWidth = 0.015;
        p.strokeStyle = j % 2 ? '#704e3447' : '#f4c78e5a';
        p.stroke();
      }
      x += w;
    }
  }
  // Raking light through the two north windows falls across the grain.
  for (const x of [5.1, 10.86]) {
    p.save();
    p.translate(x - 0.38, 1.23);
    p.transform(1, 0, 0.38, 1.16, 0, 0);
    const sunlight = p.createLinearGradient(0, 0, 0, 1.85);
    sunlight.addColorStop(0, '#ffda8e0e');
    sunlight.addColorStop(0.29, '#ffe0a45c');
    sunlight.addColorStop(1, '#ffe5b02a');
    p.fillStyle = sunlight;
    for (let col = 0; col < 4; col++)
      for (let row = 0; row < 3; row++) {
        const rise = row === 0 && (col === 0 || col === 3) ? 0.16 : 0;
        p.fillRect(col * 0.29, row * 0.58 + rise, 0.263, 0.54 - rise);
      }
    p.restore();
  }
  for (const [x, z, w, d] of shade) {
    p.save();
    p.translate(x, z);
    p.scale(w, d);
    const g = p.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, '#442b24ab');
    g.addColorStop(0.63, '#49312372');
    g.addColorStop(1, '#4b362a00');
    p.fillStyle = g;
    p.fillRect(-1, -1, 2, 2);
    p.restore();
  }
  const rugX = width / 2 - 2.85,
    rugZ = depth - 3.37;
  p.translate(rugX, rugZ);
  const rw = 5.7,
    rh = 1.89;
  for (let i = 0; i < 30; i++) {
    p.fillStyle = i % 3 ? '#ddc28a' : '#b89e71';
    for (const x of [-0.13, rw - 0.02])
      p.fillRect(x, 0.04 + i * 0.062, 0.15 + rand() * 0.05, 0.029);
  }
  p.fillStyle = '#743d38';
  p.fillRect(0, 0, rw, rh);
  for (const [inset, color] of [
    [0.06, '#d7aa65'],
    [0.12, '#875147'],
    [0.22, '#deb777'],
    [0.25, '#385e59'],
  ] as const) {
    p.fillStyle = color;
    p.fillRect(inset, inset, rw - inset * 2, rh - inset * 2);
  }
  function diamond(x: number, y: number, w: number, h: number, color: string) {
    p.beginPath();
    p.moveTo(x - w, y);
    p.lineTo(x, y - h);
    p.lineTo(x + w, y);
    p.lineTo(x, y + h);
    p.closePath();
    p.fillStyle = color;
    p.fill();
  }
  for (let i = 0; i < 23; i++)
    for (const y of [0.17, rh - 0.17]) diamond(0.21 + i * 0.24, y, 0.07, 0.035, '#e1b97b');
  for (let i = 0; i < 5; i++) {
    const cx = 0.84 + i * 1.005,
      cy = rh / 2;
    diamond(cx, cy, 0.5, 0.57, '#ddbb78');
    diamond(cx, cy, 0.445, 0.5, '#925546');
    diamond(cx, cy, 0.38, 0.42, '#47706a');
    p.fillStyle = '#edcc8d';
    p.fillRect(cx - 0.018, cy, 0.036, 0.29);
    for (let j = 0; j < 3; j++) {
      const h = cy - 0.33 + j * 0.13,
        w = 0.082 + j * 0.05;
      p.beginPath();
      p.moveTo(cx, h);
      p.lineTo(cx + w, h + 0.2);
      p.lineTo(cx - w, h + 0.2);
      p.closePath();
      p.fill();
    }
  }
  for (let y = 0.012; y < rh; y += 0.024) {
    p.fillStyle = '#f7dfb215';
    p.fillRect(0, y, rw, 0.01);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
