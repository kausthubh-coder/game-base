import { chunkKey, type Chunk } from '../world/chunk.sim.ts';

/** Watch both chunk replacement and edits, including a chunk that arrives after the player stops moving. */
export function watchChunks(chunks: ReadonlyMap<number, Chunk>, x0: number, z0: number, x1: number, z1: number) {
  const cells: { read: () => Chunk | undefined; chunk?: Chunk; revision: number }[] = [];
  for (let x = x0; x <= x1; x++)
    for (let z = z0; z <= z1; z++) cells.push({ read: chunks.get.bind(chunks, chunkKey(x, z)), revision: -1 });
  let revision = 0;
  return () => {
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const chunk = cell.read();
      const rev = chunk?.rev ?? -1;
      if (chunk === cell.chunk && rev === cell.revision) continue;
      cell.chunk = chunk;
      cell.revision = rev;
      revision++;
    }
    return revision;
  };
}
