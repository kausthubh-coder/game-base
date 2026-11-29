// Velocities in blocks per second, sampled when a painted water tile is rebuilt.
interface Point { x: number; z: number }
interface WetCell extends Point { y: number; wet: boolean }
const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const key = (x: number, y: number, z: number) => x + ',' + y + ',' + z;

export function createCurrent(river: readonly Point[], widths: readonly number[],
  holes: () => readonly WetCell[], waterAt: (x: number, y: number, z: number) => boolean,
  riverBasins: readonly { x0: number; z0: number; x1: number; z1: number }[] = []) {
  const segments = river.slice(1).map((b, i) => {
    const a = river[i]!, dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    return { x: a.x, z: a.z, dx: dx / length, dz: dz / length, length, width: Math.max(widths[i]!, widths[i + 1]!) + 3 };
  });
  const wet = new Map<string, WetCell>(), downstream = new Map<string, Point>();
  return {
    prepare() {
      wet.clear(); downstream.clear();
      const queue: WetCell[] = [];
      for (const cell of holes()) if (cell.wet) wet.set(key(cell.x, cell.y, cell.z), cell);
      // A source is neighbouring water outside the dig. Follow connected cells
      // outward, including a drop of one block, as the irrigation rules do.
      for (const [id, c] of wet) {
        for (const [dx, dz] of directions) {
          const x = c.x + dx, z = c.z + dz;
          if (![c.y, c.y + 1].some(y => !wet.has(key(x, y, z)) && waterAt(x, y, z))) continue;
          downstream.set(id, { x: -dx, z: -dz }); queue.push(c); break;
        }
      }
      for (let i = 0; i < queue.length; i++) {
        const c = queue[i]!;
        for (const [dx, dz] of directions) for (const y of [c.y, c.y - 1]) {
          const id = key(c.x + dx, y, c.z + dz), next = wet.get(id);
          if (!next || downstream.has(id)) continue;
          downstream.set(id, { x: dx, z: dz }); queue.push(next);
        }
      }
    },
    at(x: number, y: number, z: number, out: Point) {
      out.x = out.z = 0;
      if (downstream.size) {
        let count = 0;
        for (let i = -1; i <= 0; i++) for (let j = -1; j <= 0; j++) {
          const flow = downstream.get(key(x + i, Math.floor(y), z + j));
          if (flow) { out.x += flow.x; out.z += flow.z; count++; }
        }
        if (count) { out.x /= count; out.z /= count; return; }
      }
      // The town has widened the Mere for its quay and mill race.
      const dredged = riverBasins.some(b => x >= b.x0 - 1 && x <= b.x1 + 1 && z >= b.z0 - 1 && z <= b.z1 + 1);
      let best = Infinity;
      for (const s of segments) {
        const dx = x - s.x, dz = z - s.z;
        const t = Math.max(0, Math.min(s.length, dx * s.dx + dz * s.dz));
        const d2 = (dx - t * s.dx) ** 2 + (dz - t * s.dz) ** 2;
        if (d2 >= best || (!dredged && d2 > s.width * s.width)) continue;
        best = d2; out.x = s.dx; out.z = s.dz;
      }
    },
  };
}
