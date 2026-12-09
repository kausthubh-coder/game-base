// Farm lamps occupy real block cells. Replace them only in the mesher's padded
// copy, including its neighbour rim, so nearby surfaces keep their visible faces.
import { blockId } from '../../../../content/blocks.ts';
import { CHUNK, HEIGHT, PAD, chunkKey, type Chunk } from '../../../world/chunk.sim.ts';
import type { World } from '../../../world/world.sim.ts';
import type { FarmPartPlacement } from './batch.ts';

const LAMP = blockId('lamp'), BARRIER = blockId('barrier');
type Bounds = { x0: number; z0: number; x1: number; z1: number };

export function createFarmLampBlocks(world: World, area: Bounds) {
  const cached = new WeakMap<Chunk, { rev: number; cells: number[] }>();
  // Bind each key once. A chunk key exceeds V8's small-integer range, so reading it from a double
  // array and passing it to Map.get would box it again on every scan.
  const chunks: (() => Chunk | undefined)[] = [];
  for (let cx = area.x0 >> 4; cx <= area.x1 >> 4; cx++)
    for (let cz = area.z0 >> 4; cz <= area.z1 >> 4; cz++) chunks.push(world.chunks.get.bind(world.chunks, chunkKey(cx, cz)));
  const positions: number[] = [];
  const inside = (x: number, z: number) => x >= area.x0 && z >= area.z0 && x <= area.x1 && z <= area.z1;
  let n = 0, dirty = false;
  function record(value: number) {
    if (positions[n] !== value) { positions[n] = value; dirty = true; }
    n++;
  }
  return {
    inside,
    maskSnapshot(cx: number, cz: number, blocks: Uint8Array) {
      const x0 = cx * CHUNK - 1, z0 = cz * CHUNK - 1;
      if (x0 + PAD <= area.x0 || z0 + PAD <= area.z0 || x0 > area.x1 || z0 > area.z1) return;
      for (let i = blocks.indexOf(LAMP); i >= 0; i = blocks.indexOf(LAMP, i + 1)) {
        const col = Math.floor(i / HEIGHT), x = x0 + Math.floor(col / PAD), z = z0 + col % PAD;
        if (inside(x, z)) blocks[i] = BARRIER;
      }
    },
    changed(machines?: readonly { kind: string; x: number; y: number; z: number; quarterTurns: number; state: string }[]) {
      n = 0;
      dirty = false;
      for (let k = 0; k < chunks.length; k++) {
        const chunk = chunks[k]();
        if (!chunk) continue;
        let entry = cached.get(chunk);
        if (!entry) cached.set(chunk, entry = { rev: -1, cells: [] });
        if (entry.rev !== chunk.rev) {
          entry.rev = chunk.rev;
          entry.cells.length = 0;
          for (let i = chunk.blocks.indexOf(LAMP); i >= 0; i = chunk.blocks.indexOf(LAMP, i + 1)) {
            const col = Math.floor(i / HEIGHT), x = chunk.cx * CHUNK + Math.floor(col / CHUNK), z = chunk.cz * CHUNK + col % CHUNK;
            if (inside(x, z)) entry.cells.push(x, i % HEIGHT, z, 0, 0);
          }
        }
        for (let k = 0; k < entry.cells.length; k++) record(entry.cells[k]);
      }
      if (machines) for (let k = 0; k < machines.length; k++) {
        const p = machines[k];
        if (p.kind !== 'switch_lamp' || !inside(p.x, p.z)) continue;
        record(p.x); record(p.y); record(p.z);
        record(Math.PI - p.quarterTurns * Math.PI / 2);
        record(p.state === 'working' ? 0 : 1);
      }
      if (positions.length !== n) { positions.length = n; dirty = true; }
      return dirty;
    },
    appendTo(parts: FarmPartPlacement[]) {
      // Plain lamp blocks always supply light. The common material dims their glass in daylight.
      for (let i = 0; i < positions.length; i += 5) {
        parts.push({ kind: 'farmLamp', x: positions[i] + 0.5, y: positions[i + 1], z: positions[i + 2] + 0.5, turn: positions[i + 3], variant: positions[i + 4] });
      }
    },
  };
}
