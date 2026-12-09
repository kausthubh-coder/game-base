// The machines hand-over (docs/round-nov29/farming-campaign.md 1.3 and 2.4) against a fake land: the east half of the
// stage, x from 8, is on the land; the west half is not. The fake records every call the machines make on it.
import { expect, test } from 'bun:test';
import { blockId } from '../../content/blocks.ts';
import { makeStage } from '../actions/stage.ts';
import type { FarmsApi, Stack } from '../api.sim.ts';
import { FLAG } from '../content/flags.ts';
import { install as installCrops } from '../crops/index.sim.ts';
import { install } from './index.sim.ts';

const WATER = blockId('water');
const GRASS = blockId('grass');
const STONE = blockId('stone');

function fakeLand() {
  const calls: string[] = [];
  const flowing = new Set<string>();
  const wet = new Set<string>();
  const land: FarmsApi = {
    all: () => [],
    get: () => undefined,
    inside: (x) => x >= 8,
    water: (x, z) => wet.has(`${x},${z}`),
    flowing: (x, z) => flowing.has(`${x},${z}`),
    dampen: (id, tiles) => { calls.push(`dampen ${id} ${tiles.length}`); },
    sound: (x, z, r) => { calls.push(`sound ${x},${z} ${r}`); },
    shove: (x, z, way) => { calls.push(`shove ${x},${z} ${way}`); return true; },
    cut: (x, z): readonly Stack[] => { calls.push(`cut ${x},${z}`); return [{ id: 'wheat', count: 2 }]; },
    pull: (x, z) => { calls.push(`pull ${x},${z}`); return true; },
    setBeat: (x, z, s) => { calls.push(`beat ${x},${z} ${s}`); return true; },
  };
  return { land, calls, flowing, wet };
}

function setup() {
  const s = makeStage();
  const floor = s.ground - 1;
  for (let x = 1; x < 15; x++) for (let z = 1; z < 15; z++) s.world.setBlock(x, floor, z, GRASS);
  const fake = fakeLand();
  s.kernel.add('farms', fake.land, {});
  installCrops(s.kernel);
  install(s.kernel);
  s.kernel.step();
  const { machines, placeables, inventory, actions } = s.kernel.game.systems;
  const place = (kind: string, x: number, z: number, turns = 0, y = s.ground) => {
    const placed = placeables.place(kind, x, y, z, turns);
    if (!placed) throw new Error(`${kind} would not stand at ${x}, ${z}`);
    return placed;
  };
  const spade = () => {
    inventory.add('spade', 1);
    inventory.selected = inventory.slots.findIndex((slot) => slot?.id === 'spade');
  };
  const dig = (x: number, y: number, z: number) => actions.use(s.context('secondary', s.hit(x, y, z), inventory.held()));
  const use = (placed: { x: number; y: number; z: number }) => {
    Object.assign(s.kernel.game.player.pos, { x: placed.x + 0.5, z: placed.z + 1.5 });
    return actions.use(s.context('secondary', s.hit(placed.x, placed.y, placed.z, 0, 0, 1), inventory.held()));
  };
  return { ...s, floor, machines, placeables, inventory, place, spade, dig, use, ...fake };
}

test('on the land a dug hole holds no water of its own: the board owns it. Off the land a hole fills as it always has', () => {
  const t = setup();
  t.spade();
  Object.assign(t.kernel.game.player.pos, { x: 7.5, z: 4.5 });
  // Water beside both holes.
  t.world.setBlock(6, t.floor, 3, WATER);
  t.world.setBlock(9, t.floor, 3, WATER);
  expect(t.dig(6, t.floor, 4)).toBe(true);
  expect(t.dig(9, t.floor, 4)).toBe(true);
  t.wait(0.3);
  expect(t.world.getBlock(6, t.floor, 4)).toBe(WATER);
  expect(t.machines.hole(6, t.floor, 4)?.wet).toBe(true);
  expect(t.world.getBlock(9, t.floor, 4)).not.toBe(WATER);
  expect(t.machines.hole(9, t.floor, 4)).toEqual({ x: 9, y: t.floor, z: 4, wet: false });
});

test('with a land, the first day\'s ditch step is the board\'s to count: the machines no longer finish it', () => {
  const t = setup();
  t.kernel.game.flags.set(FLAG.questStep('ground'), 'ditch');
  t.spade();
  Object.assign(t.kernel.game.player.pos, { x: 5.5, z: 3.5 });
  t.world.setBlock(3, t.floor, 3, WATER);
  t.kernel.game.systems.crops.till(5, t.floor, 3);
  t.dig(4, t.floor, 3);
  t.wait(0.5);
  expect(t.world.getBlock(4, t.floor, 3)).toBe(WATER);
  expect(t.kernel.game.flags.is(FLAG.step('ground', 'ditch'))).toBe(false);
});

test('on the land a wheel turns only where the board says the water runs, and a jam does not stop it', () => {
  const t = setup();
  // Still water under the wheel: the world has water, the board says it does not run.
  t.world.setBlock(10, t.floor, 5, WATER);
  const wheel = t.place('waterwheel', 10, 5);
  t.wait(0.5);
  expect(t.machines.part(wheel.id)?.state).toBe('starved');
  t.flowing.add('10,5');
  t.wait(0.5);
  expect(t.machines.part(wheel.id)).toMatchObject({ state: 'working', power: 4 });
  t.machines.jam(wheel.id);
  t.wait(0.5);
  expect(t.machines.jammed(wheel.id)).toBe(false);
  expect(t.machines.part(wheel.id)?.state).toBe('working');
  // Off the land the old rule stands: water under it is enough.
  t.world.setBlock(3, t.floor, 5, WATER);
  const west = t.place('waterwheel', 3, 5);
  t.wait(0.5);
  expect(t.machines.part(west.id)?.state).toBe('working');
});

test('a working sprinkler on the land keeps its eight tiles damp through the board, and lets go when its lever drops', () => {
  const t = setup();
  t.world.setBlock(9, t.floor, 9, WATER);
  t.flowing.add('9,9');
  t.place('waterwheel', 9, 9);
  const lever = t.place('lever', 10, 9);
  const sprinkler = t.place('sprinkler', 11, 9);
  t.wait(0.5);
  expect(t.calls).toContain(`dampen ${sprinkler.id} 8`);
  t.calls.length = 0;
  t.use(lever);
  t.wait(0.5);
  expect(t.calls).toEqual([`dampen ${sprinkler.id} 0`]);
});

test('on the land a pusher shoves, a clapper sounds and an arm cuts through the board', () => {
  const t = setup();
  t.world.setBlock(9, t.floor, 2, WATER);
  t.flowing.add('9,2');
  t.place('waterwheel', 9, 2);
  // Facing east (1): the board's way 0. Then a clapper and an arm facing south (2) on the same shaft.
  t.place('pusher', 10, 2, 1);
  t.place('clapper', 9, 3);
  t.place('harvester_arm', 9, 4, 2);
  t.place('waterwheel', 8, 4);
  t.world.setBlock(8, t.floor, 4, WATER);
  t.flowing.add('8,4');
  t.wait(7);
  expect(t.calls).toContain('shove 11,2 0');
  expect(t.calls).toContain('sound 9,3 4');
  expect(t.calls).toContain('cut 9,5');
  // What the arm cut is the board's: nothing lies loose in the machines' list.
  expect(t.machines.loose()).toEqual([]);
});

test('E on a floodgate or a hatch on the land pulls it; E on a water clock steps its beat through 24, 6 and 12', () => {
  const t = setup();
  const gate = t.place('floodgate', 10, 7);
  const hatch = t.place('hatch', 12, 7);
  const clock = t.place('water_clock', 10, 11);
  t.wait(0.1);
  expect(t.calls).toEqual(['beat 10,11 12']);
  t.calls.length = 0;
  t.use(gate);
  t.use(hatch);
  t.use(clock);
  t.use(clock);
  t.use(clock);
  expect(t.calls).toEqual(['pull 10,7', 'pull 12,7', 'beat 10,11 24', 'beat 10,11 6', 'beat 10,11 12']);
  expect(t.toasts()).toContain('The clock tips every 24 seconds.');
  // A floodgate off the land does nothing, and says why.
  t.use(t.place('floodgate', 3, 7));
  expect(t.toasts()).toContain('A floodgate holds back the water of a ditch on your land.');
});

test('the spade digs the bed of a wet ditch once: a block deeper, and a stone in the bag', () => {
  const t = setup();
  t.spade();
  Object.assign(t.kernel.game.player.pos, { x: 9.5, z: 5.5 });
  t.world.setBlock(9, t.floor - 1, 4, GRASS);
  t.dig(9, t.floor, 4);
  // The board has water in it.
  t.wet.add('9,4');
  t.world.setBlock(9, t.floor, 4, WATER);
  expect(t.dig(9, t.floor, 4)).toBe(true);
  expect(t.machines.hole(9, t.floor - 1, 4)).toMatchObject({ y: t.floor - 1 });
  expect(t.machines.hole(9, t.floor, 4)).toBeUndefined();
  expect(t.world.getBlock(9, t.floor - 1, 4)).toBe(0);
  expect(t.inventory.count('stone')).toBe(1);
  // Once is as deep as it goes.
  t.world.setBlock(9, t.floor - 1, 4, WATER);
  expect(t.dig(9, t.floor - 1, 4)).toBe(true);
  expect(t.inventory.count('stone')).toBe(1);
  expect(t.toasts()).toContain('This ditch is as deep as a spade goes.');
  // Rock under a ditch is not dug.
  t.world.setBlock(9, t.floor - 1, 6, STONE);
  t.dig(9, t.floor, 6);
  t.world.setBlock(9, t.floor, 6, WATER);
  t.wet.add('9,6');
  t.dig(9, t.floor, 6);
  expect(t.toasts()).toContain('The spade hits rock.');
});

test('off the land a deepened ditch fills again from the water above its bed', () => {
  const t = setup();
  t.spade();
  Object.assign(t.kernel.game.player.pos, { x: 4.5, z: 5.5 });
  t.world.setBlock(3, t.floor, 4, WATER);
  t.world.setBlock(4, t.floor - 1, 4, GRASS);
  t.dig(4, t.floor, 4);
  t.wait(0.3);
  expect(t.world.getBlock(4, t.floor, 4)).toBe(WATER);
  expect(t.dig(4, t.floor, 4)).toBe(true);
  t.wait(0.3);
  expect(t.world.getBlock(4, t.floor - 1, 4)).toBe(WATER);
  expect(t.machines.hole(4, t.floor - 1, 4)?.wet).toBe(true);
  expect(t.inventory.count('stone')).toBe(1);
});

test('a chute laid beside a chest faces away from it, one laid at a line\'s end carries it on, and the chute in hand turns one', () => {
  const t = setup();
  // Laid facing north, beside a chest to its west: it turns east, away from the chest.
  t.place('collector_chest', 2, 10);
  const first = t.place('chute', 3, 10, 0);
  expect(t.placeables.at(3, t.ground, 10)?.quarterTurns).toBe(1);
  // Laid facing south at the line's end: it turns east and carries the line on.
  t.place('chute', 4, 10, 2);
  expect(t.placeables.at(4, t.ground, 10)?.quarterTurns).toBe(1);
  t.wait(0.1);
  expect(t.machines.store?.lineOf(first.id)?.tiles.length).toBe(2);
  // With a chute in hand, E on a chute turns it a quarter.
  t.inventory.add('chute', 1);
  t.inventory.selected = t.inventory.slots.findIndex((slot) => slot?.id === 'chute');
  t.use(t.placeables.at(4, t.ground, 10)!);
  expect(t.placeables.at(4, t.ground, 10)?.quarterTurns).toBe(2);
});
