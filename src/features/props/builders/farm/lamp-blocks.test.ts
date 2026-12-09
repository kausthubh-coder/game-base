import { expect, test } from 'bun:test';
import { blockId } from '../../../../content/blocks.ts';
import { CELLS, CHUNK, PAD_CELLS, padIndex } from '../../../world/chunk.sim.ts';
import { World } from '../../../world/world.sim.ts';
import type { FarmPartPlacement } from './batch.ts';
import { createFarmLampBlocks } from './lamp-blocks.ts';

test('meshing at a farm edge hides just its lamps, including the neighbour rim', () => {
  const source = new Uint8Array(PAD_CELLS);
  const lamp = blockId('lamp');
  const inside = padIndex(-1, 19, 3), outside = padIndex(0, 19, 3);
  source[inside] = source[outside] = lamp;
  const draw = source.slice();
  createFarmLampBlocks(new World(1), { x0: -16, x1: -1, z0: 0, z1: 15 }).maskSnapshot(0, 0, draw);
  expect(draw[inside]).toBe(blockId('barrier'));
  expect(draw[outside]).toBe(lamp);
  expect(source[inside]).toBe(lamp);
});

test('farm lights follow stacked blocks, loaded chunks and the switch, rebuilding only when the visible layout changes', () => {
  const world = new World(1);
  const lamps = createFarmLampBlocks(world, { x0: 0, x1: 1, z0: 0, z1: 1 });
  const blank = () => ({ blocks: new Uint8Array(CELLS), light: new Uint8Array(CELLS), heights: new Uint8Array(CHUNK ** 2) });
  world.adopt(0, 0, blank());
  world.setBlock(1, 9, 1, blockId('lamp'));
  world.setBlock(1, 10, 1, blockId('lamp'));
  world.setBlock(2, 9, 1, blockId('lamp'));
  const parts = [{ kind: 'switch_lamp', x: 0, y: 5, z: 1, quarterTurns: 2, state: 'working' }];
  const placements: FarmPartPlacement[] = [];
  expect(lamps.changed(parts)).toBe(true);
  lamps.appendTo(placements);
  expect(placements.map(p => [p.x, p.y, p.z, p.variant])).toEqual([[1.5, 9, 1.5, 0], [1.5, 10, 1.5, 0], [0.5, 5, 1.5, 0]]);
  world.setBlock(0, 3, 0, blockId('stone'));
  expect(lamps.changed(parts)).toBe(false);
  parts[0].state = 'off';
  expect(lamps.changed(parts)).toBe(true);
  placements.length = 0;
  lamps.appendTo(placements);
  expect(placements[2].variant).toBe(1);
  world.unload(0, 0);
  expect(lamps.changed()).toBe(true);
  world.adopt(0, 0, blank());
  expect(lamps.changed()).toBe(false);
});
