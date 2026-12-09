import { expect, test } from 'bun:test';
import { World } from '../../features/world/world.sim.ts';
import type { GameEvents } from '../api.sim.ts';
import { HOME_RECIPES } from '../content/people.ts';
import { createKernel } from '../kernel.sim.ts';
import { installFakes } from './fakes.ts';
import { install } from './index.sim.ts';

function setup(room = Infinity) {
  const kernel = createKernel(new World(1), 7);
  const fakes = installFakes(kernel, room);
  install(kernel);
  const crafted: GameEvents['item.crafted'][] = [];
  kernel.game.events.on('item.crafted', (made) => crafted.push(made));
  return { game: kernel.game, crafting: kernel.game.systems.crafting, crafted, ...fakes };
}

const WORKBENCH = { x: 3, y: 0, z: 0 };

test('the recipes are the ones in the design', () => {
  const { crafting } = setup();
  const lines = crafting.recipes().map((r) => `${r.station}: ${r.needs.map((n) => `${n.count} ${n.id}`).join(' + ')} -> ${r.makes.count} ${r.makes.id}`);
  expect(lines.slice(0, 8)).toEqual([
    'hand: 1 oak_log -> 4 plank',
    'hand: 4 plank -> 1 workbench',
    'hand: 2 plank -> 1 spade',
    'workbench: 6 plank + 3 fiber -> 1 bed',
    'workbench: 8 plank -> 1 chest',
    'workbench: 1 plank + 1 moss_fiber -> 1 lamp',
    'workbench: 2 plank + 1 fiber -> 4 fence',
    'workbench: 1 plank -> 2 post',
  ]);
  // Each machine part needs one farm good, as chapter 30's table of parts says.
  expect(lines).toContain('workbench: 6 plank + 1 old_brass -> 1 waterwheel');
  expect(lines).toContain('workbench: 1 copper + 1 frog_slick -> 1 sprinkler');
  expect(lines).toContain('workbench: 1 copper + 1 gear_spring -> 1 pusher');
  expect(lines).toContain('workbench: 1 glow_dust + 1 wax -> 1 switch_lamp');
  expect(lines).toContain('workbench: 3 quill + 1 shed_pelt -> 1 quill_strip');
  expect(lines).toContain('workbench: 1 frog_slick + 1 honey -> 1 salve');
});

// The settlement's buildings come last (content/people.ts), and src/game/settlement tests them.
const HOMES = HOME_RECIPES.map((r) => r.id);
const KNOWN = ['plank', 'workbench', 'spade'];
const AT_BENCH = ['bed', 'chest', 'lamp', 'fence', 'post', 'bee_box', 'hatch', 'clapper', 'rope_ladder', 'roof_panel', 'plank_bridge',
  'chute', 'collector_chest', 'pusher', 'quill_strip', 'lamp_post_kit', 'slick_patch', 'clapper_kit', 'pusher_plate', 'salve'];

test('available() lists hand recipes, and station recipes only within 5 blocks of the station', () => {
  const { crafting, placeables, game } = setup();
  expect(crafting.available().map((r) => r.id)).toEqual(KNOWN);
  placeables.stand('workbench', WORKBENCH);
  expect(crafting.available().map((r) => r.id)).toEqual([...KNOWN, ...AT_BENCH, ...HOMES]);
  game.player.pos.x = -2;
  expect(crafting.available().map((r) => r.id)).toEqual([...KNOWN, ...AT_BENCH, ...HOMES]);
  game.player.pos.x = -2.5;
  expect(crafting.available().map((r) => r.id)).toEqual(KNOWN);
});

test('each vault teaches its family of parts, and Hobb the travel meals', () => {
  const { crafting, placeables, game, bag } = setup();
  placeables.stand('workbench', WORKBENCH);
  bag.add('copper', 2);
  bag.add('frog_slick', 1);
  expect(crafting.canMake('sprinkler')).toBe(false);
  expect(crafting.available().some((r) => r.id === 'sprinkler')).toBe(false);
  game.flags.set('quest.pump.done', true);
  expect(crafting.available().filter((r) => ['waterwheel', 'gear_shaft', 'lever', 'sprinkler'].includes(r.id))).toHaveLength(4);
  expect(crafting.make('sprinkler')).toBe(true);
  expect(crafting.available().some((r) => r.id === 'sensor' || r.id === 'harvester_arm' || r.id === 'travel_meal')).toBe(false);
  game.flags.set('quest.gallery.done', true);
  game.flags.set('quest.seeds.done', true);
  game.flags.set('settler.hobb', true);
  expect(crafting.available().filter((r) => ['sensor', 'switch_lamp', 'harvester_arm', 'saw_arm', 'travel_meal'].includes(r.id))).toHaveLength(5);
});

test('the bed recipe needs a workbench nearby', () => {
  const { crafting, bag, placeables, crafted } = setup();
  bag.add('plank', 6);
  bag.add('fiber', 3);
  expect(crafting.canMake('bed')).toBe(false);
  expect(crafting.make('bed')).toBe(false);
  expect([bag.count('plank'), bag.count('fiber'), bag.count('bed')]).toEqual([6, 3, 0]);

  placeables.stand('workbench', WORKBENCH);
  expect(crafting.canMake('bed')).toBe(true);
  expect(crafting.make('bed')).toBe(true);
  expect([bag.count('plank'), bag.count('fiber'), bag.count('bed')]).toEqual([0, 0, 1]);
  expect(crafted).toEqual([{ id: 'bed', count: 1, station: 'workbench' }]);
});

test('make() removes the inputs, adds the output and sends item.crafted', () => {
  const { crafting, bag, crafted } = setup();
  bag.add('oak_log', 3);
  expect(crafting.make('plank')).toBe(true);
  expect([bag.count('oak_log'), bag.count('plank')]).toEqual([2, 4]);
  expect(crafting.make('workbench')).toBe(true);
  expect([bag.count('plank'), bag.count('workbench')]).toEqual([0, 1]);
  expect(crafted).toEqual([
    { id: 'plank', count: 4, station: 'hand' },
    { id: 'workbench', count: 1, station: 'hand' },
  ]);
});

test('make() fails without the inputs and changes nothing', () => {
  const { crafting, bag, placeables, crafted } = setup();
  placeables.stand('workbench', WORKBENCH);
  bag.add('plank', 5);
  bag.add('fiber', 3);
  expect(crafting.canMake('bed')).toBe(false);
  expect(crafting.make('bed')).toBe(false);
  expect(crafting.make('plank')).toBe(false);
  expect(crafting.make('no such recipe')).toBe(false);
  expect([bag.count('plank'), bag.count('fiber'), bag.count('bed'), bag.count('oak_log')]).toEqual([5, 3, 0, 0]);
  expect(crafted).toEqual([]);
});

test('make() fails when the bag has no room for the output, and the inputs stay', () => {
  // Room for 3 items: one log goes out, four planks do not fit.
  const { crafting, bag, crafted, game } = setup(3);
  const toasts: string[] = [];
  game.events.on('toast', (t) => toasts.push(t.text));
  bag.add('oak_log', 2);
  expect(crafting.make('plank')).toBe(false);
  expect([bag.count('oak_log'), bag.count('plank')]).toEqual([2, 0]);
  expect(crafted).toEqual([]);
  expect(toasts).toEqual(['Your bag is full.']);
});

test('the campaign\'s parts cost what farming-campaign.md 3.2 says, and each opens when the design says', () => {
  const { crafting, placeables, game } = setup();
  placeables.stand('workbench', WORKBENCH);
  const line = (id: string) => {
    const r = crafting.recipes().find((recipe) => recipe.id === id)!;
    return `${r.needs.map((n) => `${n.count} ${n.id}`).join(' + ')} -> ${r.makes.count} ${r.makes.id}`;
  };
  expect(['roof_panel', 'plank_bridge', 'water_clock', 'floodgate', 'big_chest', 'job_post', 'storehouse'].map(line)).toEqual([
    '2 plank -> 1 roof_panel',
    '2 plank -> 1 plank_bridge',
    '6 plank + 2 moss_fiber -> 1 water_clock',
    '4 plank + 2 copper -> 1 floodgate',
    '2 collector_chest + 4 moss_fiber -> 1 big_chest',
    '1 plank -> 1 job_post',
    '1 collector_chest + 6 plank -> 1 storehouse',
  ]);
  const open = () => crafting.available().map((r) => r.id).filter((id) => ['water_clock', 'floodgate', 'big_chest', 'job_post', 'storehouse'].includes(id));
  expect(open()).toEqual([]);
  game.flags.set('quest.bench.started', true);
  expect(open()).toEqual(['water_clock', 'big_chest', 'storehouse']);
  game.flags.set('farm.copper.built', true);
  game.flags.set('settler.hobb', true);
  expect(open().sort()).toEqual(['big_chest', 'floodgate', 'job_post', 'storehouse', 'water_clock']);
});

test('the workbench pays from the bag first, then from a storehouse\'s chests, and gives them back when the bag is full', async () => {
  const { makeStage } = await import('../actions/stage.ts');
  const { install: installMachines } = await import('../machines/index.sim.ts');
  const s = makeStage();
  installMachines(s.kernel);
  install(s.kernel);
  const { crafting, placeables, machines, inventory } = s.kernel.game.systems;
  placeables.place('workbench', 6, s.ground, 5, 0);
  placeables.place('storehouse', 8, s.ground, 5, 0);
  const chest = placeables.place('collector_chest', 9, s.ground, 7, 0)!;
  s.kernel.step();
  const store = machines.store!;
  store.put(chest.id, 'plank', 30);
  inventory.add('plank', 1);
  expect(crafting.canMake('chest')).toBe(true);
  expect(crafting.make('chest')).toBe(true);
  expect([inventory.count('plank'), store.count(chest.id, 'plank'), inventory.count('chest')]).toEqual([0, 23, 1]);
  // Fill the bag with things the store does not hold: a make that cannot fit puts everything back where it was.
  for (let i = 0; i < 36; i++) inventory.add(i % 2 ? 'oak_log' : 'fiber', 99);
  const before = [inventory.count('plank'), store.count(chest.id, 'plank')];
  expect(crafting.make('roof_panel')).toBe(false);
  expect([inventory.count('plank'), store.count(chest.id, 'plank')]).toEqual(before);
});
