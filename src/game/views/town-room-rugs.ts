// Dye the centre of the Lodge's woven runner, keeping its hem and fringe.
import type { RoomId } from '../interiors/rooms.sim.ts';

export function dyeRunner(canvas: HTMLCanvasElement, width: number, depth: number, id: Exclude<RoomId, 'lodge'>) {
  const p = canvas.getContext('2d')!;
  const scale = canvas.width / width;
  p.save();
  p.setTransform(scale, 0, 0, scale, 0, 0);
  p.translate(width / 2 - 2.85, depth - 3.37);
  p.beginPath();
  p.rect(0.25, 0.25, 5.2, 1.39);
  p.clip();
  p.fillStyle = { granary: '#764c3a', farmhouse: '#55644a', kennel: '#47566a' }[id];
  p.fillRect(0.25, 0.25, 5.2, 1.39);
  for (let i = 0; i < 7; i++) {
    const x = 0.67 + i * 0.73;
    p.fillStyle = '#ddc091';
    if (id === 'granary') {
      p.fillRect(x - 0.017, 0.58, 0.034, 0.76);
      for (let j = 0; j < 3; j++) for (const side of [-1, 1]) {
        p.beginPath();
        p.ellipse(x + side * 0.065, 0.67 + j * 0.165, 0.044, 0.11, side * 0.59, 0, Math.PI * 2);
        p.fill();
      }
    } else if (id === 'kennel') {
      const y = i % 2 ? 1.12 : 0.81;
      p.beginPath();
      p.ellipse(x, y, 0.153, 0.123, 0, 0, Math.PI * 2);
      p.fill();
      for (let toe = 0; toe < 4; toe++) {
        const a = Math.PI * (1.1 + toe * 0.26);
        p.beginPath();
        p.ellipse(x + Math.cos(a) * 0.2, y + Math.sin(a) * 0.235, 0.047, 0.065, a + Math.PI / 2, 0, Math.PI * 2);
        p.fill();
      }
    } else {
      p.fillRect(x - 0.075, 0.25, 0.15, 1.39);
      p.fillRect(x + 0.16, 0.25, 0.032, 1.39);
    }
  }
  if (id === 'farmhouse') {
    p.fillStyle = '#a64d3c98';
    for (const y of [0.49, 1.18]) p.fillRect(0.25, y, 5.2, 0.17);
  }
  p.fillStyle = '#f7dfb21b';
  for (let y = 0.25; y < 1.65; y += 0.025) p.fillRect(0.25, y, 5.2, 0.011);
  p.restore();
}
