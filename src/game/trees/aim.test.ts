import { expect, test } from 'bun:test';
import { blockId } from '../../content/blocks.ts';
import { FARM_PLAN } from '../content/region.ts';
import { newPlay } from '../play/harness.sim.ts';

test('ground tools aim through the lesson oak in ordinary and build mode', () => {
  const p = newPlay();
  const [x, z] = FARM_PLAN.lesson.dig[1];
  p.teleport({ x: x + 0.5, z: z + 0.5 });
  const ground = { x, y: p.world.heightAt(x, z) - 1, z };
  const down = -Math.PI / 2;
  expect(p.sys.inventory.held()).toBeNull();
  const oak = p.aim(0, down);
  expect(oak).not.toBeNull();
  expect(p.sys.trees.at(oak!.x, oak!.y, oak!.z)?.protected).toBe(true);

  for (const item of ['spade', 'fence', 'wheat_seeds', 'hoe', 'watering_can', 'plank', 'floodgate'] as const) {
    p.sys.inventory.add(item, 1);
    expect(p.take(item)).toBe(true);
    expect(p.aim(0, down), item).toMatchObject(ground);
    expect(p.aim(0, down, true), item).toMatchObject(ground);
  }

  p.sys.inventory.add('axe', 1);
  expect(p.take('axe')).toBe(true);
  expect(p.aim(0, down)).toEqual(oak);
});

test('a spade hold breaks raised dirt inside the canopy and a build stroke stops at the solid trunk', () => {
  const p = newPlay();
  const [sx, z] = FARM_PLAN.lesson.stone;
  const x = sx + 1;
  p.teleport({ x: x + 0.5, z: z + 0.5 });
  const y = p.world.heightAt(x, z);
  const tree = p.sys.trees.at(x, y, z)!;
  expect(tree.protected).toBe(true);
  p.world.setBlock(x, y, z, blockId('dirt'));
  p.teleport({ x: x + 0.5, z: z + 0.5 });
  p.sys.inventory.add('spade', 1);
  p.take('spade');
  const hit = p.aim(0, -Math.PI / 2);
  expect(hit).toMatchObject({ x, y, z });
  p.click('primary', hit);
  for (let i = 0; i < 40 && p.world.getBlock(x, y, z) !== 0; i++) p.hold(hit);
  expect(p.world.getBlock(x, y, z)).toBe(0);
  expect(tree.standing).toBe(true);

  p.sys.inventory.add('fence', 1);
  p.take('fence');
  p.teleport({ x: tree.x + 0.5, z: tree.z + 0.5 });
  expect(p.aim(0, -Math.PI / 2)).toMatchObject({ x: tree.x, z: tree.z, id: blockId('barrier') });
  expect(p.aim(0, -Math.PI / 2, true)).toBeNull();
});
