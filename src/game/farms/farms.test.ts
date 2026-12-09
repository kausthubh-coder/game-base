// The old reader's views on a small stage: the Build tab's farms built out of blocks, parts and crops, read off the
// ground and scored, with the rate, tag and symptom the farm panel shows. The goods these rules dropped and the
// built flags they set went with the land (docs/round-nov29/farming-campaign.md 2.4); the land's checks are in
// land.test.ts. These go with legacy.sim.ts once nothing reads a FarmView's old fields.
import { expect, test } from 'bun:test';
import { blockId } from '../../content/blocks.ts';
import { makeStage } from '../actions/stage.ts';
import { install as installAlmanac } from '../almanac/index.sim.ts';
import { install as installCrops } from '../crops/index.sim.ts';
import { install as installMachines } from '../machines/index.sim.ts';
import { install } from './index.sim.ts';

const WATER = blockId('water');
const GRASS = blockId('grass');

function setup() {
  const s = makeStage();
  const floor = s.ground - 1;
  for (let x = 1; x < 15; x++) for (let z = 1; z < 15; z++) s.world.setBlock(x, floor, z, GRASS);
  installCrops(s.kernel);
  installAlmanac(s.kernel);
  installMachines(s.kernel);
  install(s.kernel);
  const game = s.kernel.game;
  game.flags.set('has.almanac', true);
  game.clock.timeOfDay = 0.4;
  s.kernel.step();
  const { machines, placeables, crops, farms } = game.systems;
  const place = (kind: string, x: number, z: number, turns = 0) => {
    const placed = placeables.place(kind, x, s.ground, z, turns);
    if (!placed) throw new Error(`${kind} would not stand at ${x}, ${z}`);
    return placed;
  };
  /** A hole the spade would dig, in the floor. */
  const pit = (x: number, z: number) => {
    const bag = game.systems.inventory;
    if (bag.count('spade') === 0) bag.add('spade', 1);
    bag.selected = bag.slots.findIndex((slot) => slot?.id === 'spade');
    Object.assign(game.player.pos, { x: x + 0.5, z: z + 2.5 });
    s.kernel.game.systems.actions.use(s.context('secondary', s.hit(x, floor, z), bag.held()));
  };
  const loose = (item: string) => machines.loose().filter((g) => g.item === item).reduce((n, g) => n + g.count, 0);
  /** The hero stands out of the way, where they pick nothing up. */
  const away = () => Object.assign(game.player.pos, { x: 40.5, z: 40.5 });
  return { ...s, floor, game, machines, placeables, crops, farms, place, pit, loose, away };
}

/** The Build tab's "With a pusher": a wheel in the stream, fences to x = 5, a pit at 4, 5 and a pusher beside it. */
function gearlingPit(t: ReturnType<typeof setup>) {
  for (let z = 1; z < 15; z++) t.world.setBlock(1, t.floor, z, WATER);
  const wheel = t.place('waterwheel', 1, 5);
  for (const z of [2, 3, 4, 6, 7]) t.place('fence', 5, z);
  // The pusher's shaft runs from the wheel along the bank, in row 4, where no gearling walks.
  t.place('gear_shaft', 1, 6);
  t.place('gear_shaft', 2, 6);
  t.place('gear_shaft', 3, 6);
  t.place('pusher', 4, 6, 0);
  t.pit(4, 5);
  return wheel;
}

test('a pit with no pusher fills, and the tag says why; the fix is one line further', () => {
  const t = setup();
  for (let z = 1; z < 15; z++) t.world.setBlock(1, t.floor, z, WATER);
  t.place('waterwheel', 1, 5);
  for (const z of [2, 3, 4, 6, 7]) t.place('fence', 5, z);
  t.pit(4, 5);
  t.away();
  t.wait(2.5);
  expect(t.farms.get('spring')).toMatchObject({ rate: 1, symptom: 'The pit is full. 5 gearlings are waiting behind the one in it.' });
  expect(t.farms.get('spring')?.fix).toBe('A stopped gearling stays in the pit. A pusher right beside the pit, in line with it, shoves it on so the next one can come.');
});

test('a lamp whose light reaches the pit lets a gearling walk on into the wheel, and the wheel jams', () => {
  const t = setup();
  const wheel = gearlingPit(t);
  t.world.setBlock(3, t.ground, 4, blockId('lamp'));
  t.away();
  t.wait(2.5);
  expect(t.farms.get('spring')?.symptom).toBe('A gearling walked straight across the pit and into the wheel. The wheel has stopped.');
  t.wait(40);
  expect(t.machines.jammed(wheel.id)).toBe(true);
  expect(t.machines.part(wheel.id)?.state).toBe('backed up');
});

test('the terrace: wheat beside a ditch gives 2 a block, and sprinklers on a short shaft give less', () => {
  const t = setup();
  for (let z = 1; z < 15; z++) t.world.setBlock(1, t.floor, z, WATER);
  // Five fields beside the stream, five more round a sprinkler joined to the wheel.
  for (let z = 2; z <= 6; z++) {
    t.crops.till(2, t.floor, z);
    t.crops.plant(2, t.floor, z, 'wheat_seeds');
  }
  t.place('waterwheel', 1, 9);
  t.place('gear_shaft', 2, 9);
  t.place('gear_shaft', 3, 9);
  t.place('sprinkler', 4, 9);
  for (const [x, z] of [[4, 8], [5, 8], [5, 9], [5, 10], [4, 10]]) {
    t.crops.till(x, t.floor, z);
    t.crops.plant(x, t.floor, z, 'wheat_seeds');
  }
  t.away();
  t.wait(2.5);
  expect(t.farms.get('field')).toMatchObject({ rate: 20, tag: '20 wheat a day', living: true });
  expect(t.farms.get('field')?.symptom).toBe('Every field is wet and every sprinkler turns.');
  // Five more sprinklers on the same wheel: 4 made, 6 asked for.
  for (const z of [11, 12, 13]) t.place('sprinkler', 3, z);
  t.place('gear_shaft', 3, 10);
  t.place('sprinkler', 4, 12);
  t.place('sprinkler', 4, 13);
  t.wait(2.5);
  expect(t.farms.get('field')?.symptom).toBe('Short of power: 4 made, 6 asked for. Everything runs at 67%.');
  expect(t.farms.get('field')?.rate).toBe(Math.round(10 + 10 * (4 / 6)));
});

// ---------------------------------------------------------------------------------------- the jobs on the farms

/** Someone who lives on the land at a job, as src/game/settlement sets it. */
const atWork = (t: ReturnType<typeof setup>, who: string, job: string) => {
  t.game.flags.set(`settler.${who}`, true);
  t.game.flags.set(`job.${who}`, job);
};
const read = (t: ReturnType<typeof setup>) => t.wait(2.5);

test('Tansy at the hives: bees give half again', () => {
  const t = setup();
  for (const x of [6, 7, 8]) t.place('bee_box', x, 7);
  read(t);
  expect(t.farms.get('bee')).toMatchObject({ living: true, rate: 12 });
  atWork(t, 'tansy', 'bees');
  read(t);
  expect(t.farms.get('bee')).toMatchObject({ living: true, rate: 18 });
  expect(t.farms.get('bee')!.sub).toContain('Tansy keeps them');
});

test('Gus on his own field rests one row in four, so the bees stay by a field planted wall to wall', () => {
  const t = setup();
  t.place('bee_box', 7, 7);
  for (let x = 1; x < 15; x++) for (let z = 1; z < 15; z++) if (x !== 7 || z !== 7) t.crops.till(x, t.floor, z);
  read(t);
  expect(t.farms.get('bee')).toMatchObject({ living: false, symptom: 'The field is planted wall to wall. There are no flowers for them.' });
  atWork(t, 'gus', 'field');
  // Grass between his rows is flowers to a bee: twenty of them in reach.
  for (let x = 1; x < 15; x += 4) for (let z = 1; z < 15; z++) t.world.setBlock(x, t.floor, z, GRASS);
  read(t);
  expect(t.farms.get('bee')!.living).toBe(true);
});

test('Wren at the beast yard: a second thistlehog shares the strip, for twice the quills', () => {
  const t = setup();
  t.game.flags.set('fight.2.won', true);
  for (const x of [3, 5, 7, 9, 11, 13]) t.place('post', x, 4);
  read(t);
  expect(t.farms.get('quill')!.rate).toBe(6);
  atWork(t, 'wren', 'beasts');
  read(t);
  expect(t.farms.get('quill')).toMatchObject({ rate: 12, sub: 'At a walk, two of them' });
  // Both walk it.
  expect([...t.game.actors.values()].filter((a) => a.id.startsWith('farm:quill:') && a.visible)).toHaveLength(2);
});

test('Holt at the lamps: a switchable lamp nothing switches lights itself at dusk and goes out at dawn', () => {
  const t = setup();
  t.place('switch_lamp', 7, 7);
  read(t);
  const lamp = () => t.machines.parts().find((p) => p.kind === 'switch_lamp')!.state;
  expect(lamp()).toBe('working');
  atWork(t, 'holt', 'lamps');
  read(t);
  expect(lamp()).toBe('off');
  t.game.clock.timeOfDay = 0.8;
  read(t);
  expect(lamp()).toBe('working');
});

test('a player on the ground can open the gearling pit panel below its floating rate label', () => {
  const t = setup();
  gearlingPit(t);
  t.wait(2.5);
  const farm = t.farms.get('spring')!;
  Object.assign(t.game.player.pos, { x: farm.at!.x, y: t.ground, z: farm.at!.z });
  expect(t.game.systems.interact.nearest()?.id).toBe('farm:spring');
  const opened: unknown[] = [];
  t.game.events.on('ui.open', (data) => opened.push(data));
  expect(t.game.systems.interact.act()).toBe(true);
  expect(opened).toEqual([{ panel: 'farm', detail: 'spring' }]);
});
