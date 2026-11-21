import { AIR, blockId } from '../../content/blocks.ts';
import type { Game } from '../api.sim.ts';

const WATER = blockId('water');
const STONES = new Set([blockId('mossy_stone'), blockId('stone'), blockId('cobble'), blockId('stone_brick')]);
export const MOSS_STONE_REACH = 3;

/** 0 when covered or missing, 1 for exposed stone, and 2 when damp and shaded. */
export function mossStone(world: Game['world'], x: number, y: number, z: number): 0 | 1 | 2 {
  if (!STONES.has(world.getBlock(x, y, z)) || world.getBlock(x, y + 1, z) !== AIR) return 0;
  if (world.skyLightAt(x, y + 1, z) > 14 && world.openSky(x, y + 1, z)) return 1;
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (world.getBlock(x + dx, y + dy, z + dz) === WATER) return 2;
      }
    }
  }
  return 1;
}

/** Whether a fence here leaves at least one usable stone exposed. */
export function hasMossStone(world: Game['world'], x: number, y: number, z: number): boolean {
  for (let dx = -MOSS_STONE_REACH; dx <= MOSS_STONE_REACH; dx++) {
    for (let dz = -MOSS_STONE_REACH; dz <= MOSS_STONE_REACH; dz++) {
      for (let dy = -2; dy <= 1; dy++) {
        if (dx === 0 && dz === 0 && dy === -1) continue;
        if (mossStone(world, x + dx, y + dy, z + dz) === 2) return true;
      }
    }
  }
  return false;
}
