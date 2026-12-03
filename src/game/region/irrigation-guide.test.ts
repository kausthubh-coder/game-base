import { expect, test } from 'bun:test';
import { blockId } from '../../content/blocks.ts';
import { newPlay } from '../play/harness.sim.ts';
import { ARRIVAL_IRRIGATION } from '../content/region.ts';
import { irrigationGuide } from './irrigation-guide.sim.ts';

function ditchPlay() {
  const p = newPlay();
  p.sys.quests.skipTo('ground');
  p.game.flags.set('scene.7', true);
  p.advance(0.1);
  return p;
}

test('the ditch waypoint points into the actual dry tilled field, not the plot centre', () => {
  const p = ditchPlay();
  const ditch = p.sys.quests.all().find(q => q.id === 'ground')!.steps.find(s => s.id === 'ditch')!;
  expect(ditch.at).toEqual({ x: 20, y: 22, z: -227.5 });
  expect(p.world.getBlock(Math.floor(ditch.at!.x), 21, Math.floor(ditch.at!.z))).toBe(blockId('tilled_soil'));
});

test('the temporary guide names real source water and the complete authored dry field', () => {
  const p = ditchPlay(), guide = irrigationGuide(p.game.flags)!;
  expect(guide.fieldTarget).toEqual({ x: 20, y: 22, z: -227.5 });
  expect(p.world.getBlock(Math.floor(guide.source.x), guide.source.y - 1, Math.floor(guide.source.z))).toBe(blockId('water'));
  let tiles = 0;
  for (let x = guide.field.x0; x <= guide.field.x1; x++)
    for (let z = guide.field.z0; z <= guide.field.z1; z++) {
      expect(p.world.getBlock(x, guide.field.soilY, z)).toBe(blockId('tilled_soil'));
      tiles++;
    }
  expect(tiles).toBe(12);
  const ditch = p.sys.quests.all().find(q => q.id === 'ground')!.steps.find(s => s.id === 'ditch')!;
  expect(ditch.text).toContain('one block deep');
  expect(ditch.hint).toContain('Leave the tilled soil in place.');
});

test('the trench to the dry field finishes the step when the land counts earned damp soil, and stays finished after Continue', () => {
  const p = ditchPlay();
  if (!p.count('spade')) p.sys.inventory.add('spade', 1);
  p.sys.inventory.selected = p.sys.inventory.slots.findIndex(s => s?.id === 'spade');
  const tools = p.count('spade');
  // The guide stays while the trench is being dug.
  for (let x = 8; x <= 16; x++) {
    p.teleport({ x: x + .5, z: -227 });
    expect(p.use(x, 21, -229)).toBe(true);
  }
  p.advance(1);
  expect(p.game.flags.get('quest.ground.step')).toBe('ditch');
  expect(irrigationGuide(p.game.flags)).not.toBeNull();
  // The last tile reaches the field: the farms system counts earned damp soil on the land (`farm.soil.earned`), and
  // that alone finishes the step (farming-campaign.md 5.4).
  p.teleport({ x: 17.5, z: -227 });
  expect(p.use(17, 21, -229)).toBe(true);
  p.advance(1.5);
  expect(Number(p.game.flags.get('farm.soil.earned') ?? 0)).toBeGreaterThan(0);
  expect(p.game.flags.get('quest.ground.step')).not.toBe('ditch');
  expect(irrigationGuide(p.game.flags)).toBeNull();
  expect(p.count('spade')).toBe(tools);
  for (let x = ARRIVAL_IRRIGATION.field.x0; x <= ARRIVAL_IRRIGATION.field.x1; x++)
    for (let z = ARRIVAL_IRRIGATION.field.z0; z <= ARRIVAL_IRRIGATION.field.z1; z++)
      expect(p.world.getBlock(x, 21, z)).toBe(blockId('tilled_soil'));
  expect(p.world.getBlock(18,22,-229)).toBe(0);
  expect(p.world.getBlock(17,22,-229)).toBe(0);
  const finished = p.reload(); finished.advance(.1);
  expect(irrigationGuide(finished.game.flags)).toBeNull();
  expect(finished.game.flags.get('quest.ground.step')).not.toBe('ditch');
});

test('no irrigation marks appear before the task or during later ground steps', () => {
  const p = newPlay();
  expect(irrigationGuide(p.game.flags)).toBeNull();
  p.sys.quests.skipTo('ground'); p.game.flags.set('scene.7', true); p.advance(.1);
  expect(irrigationGuide(p.game.flags)).not.toBeNull();
  p.game.flags.set('quest.ground.step', 'camp');
  expect(irrigationGuide(p.game.flags)).toBeNull();
  p.game.flags.set('quest.ground.step', 'ditch'); p.game.flags.set('quest.ground.done', true);
  expect(irrigationGuide(p.game.flags)).toBeNull();
});
