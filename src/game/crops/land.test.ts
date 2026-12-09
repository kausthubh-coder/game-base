// Crops on the land (docs/round-nov29/farming-campaign.md 5.4, S5), on the homestead of the real seed: the board
// grows them by the lab's rules on the day clock, a hand harvest and a flush both leave stubble, and everything the
// game reads of crops (`at`, `all`, `soil`, the never-stuck rule) sees the board's plants.
import { describe, expect, test } from 'bun:test';
import { blockId } from '../../content/blocks.ts';
import { WHEAT_SHORT } from '../content/quests.ts';
import { landOf } from '../farms/index.sim.ts';
import type { Board } from '../farms/land.sim.ts';
import { darkAt } from '../farming-lab/numbers.sim.ts';
import { facingOf } from '../move.sim.ts';
import { newPlay, type Play } from '../play/harness.sim.ts';
import { holds } from '../quests/rules.sim.ts';
import type { ItemId } from '../api.sim.ts';

/** The grant's ground: a block on it is at y 21, and things stand at y 22. */
const G = 21;
const PLANK = blockId('oak_plank');
const TILLED = blockId('tilled_soil');
/** The day-one trench, as the replay digs it: x 8 to 17 along z -229, from the pond to the arrival field. */
const TRENCH_Z = -229;
/** The game's dawn: the first light of the day clock. */
const DAWN = 0.23;

const boardOf = (p: Play): Board => {
  const board = landOf(p.game)?.board();
  if (!board) throw new Error('no board');
  return board;
};
const tileAt = (p: Play, x: number, z: number) => {
  const b = boardOf(p);
  return b.run.s.tiles[b.index(x, z)];
};

function homestead(give: Partial<Record<ItemId, number>> = {}): Play {
  const p = newPlay({ remember: 400 });
  p.sys.time.setTimeOfDay(0.3);
  // Clear sky all day, so no rain wets what a test keeps dry.
  p.sys.time.setWeather('clear', true);
  away(p);
  for (const [item, n] of Object.entries({ spade: 1, hoe: 1, wheat_seeds: 10, ...give })) p.sys.inventory.add(item as ItemId, n);
  p.advance(0.5);
  return p;
}
/** Out of reach of every good on the land, so nothing is picked up by accident. */
const away = (p: Play) => p.teleport({ x: 14.5, z: -222.5 });

/** Turns to face the column, as the hero does to click it. */
function face(p: Play, x: number, z: number) {
  const at = p.game.player.pos;
  p.game.player.facing = facingOf(x + 0.5 - at.x, z + 0.5 - at.z);
}
function click(p: Play, item: ItemId, x: number, y: number, z: number, from = { x, z: z + 2 }) {
  p.teleport({ x: from.x + 0.5, z: from.z + 0.5 });
  face(p, x, z);
  expect(p.take(item)).toBe(true);
  expect(p.use(x, y, z)).toBe(true);
}
const dig = (p: Play, x: number, z: number) => click(p, 'spade', x, G, z);
const till = (p: Play, x: number, y: number, z: number) => {
  click(p, 'hoe', x, y, z);
  expect(p.world.getBlock(x, y, z)).toBe(TILLED);
};
const sow = (p: Play, x: number, y: number, z: number) => {
  click(p, 'wheat_seeds', x, y, z);
  expect(p.sys.crops.at(x, y, z)).toMatchObject({ crop: 'wheat', stage: 0 });
};
function trench(p: Play, x1 = 17) {
  for (let x = 8; x <= x1; x++) dig(p, x, TRENCH_Z);
  away(p);
  p.advance(1);
}
/** A block set by hand where a click could not reach: a roof high over a column. */
function put(p: Play, x: number, y: number, z: number, block: number) {
  p.world.setBlock(x, y, z, block);
  p.game.events.emit('block.placed', { x, y, z, id: block, by: 'player' });
}

describe('wheat on the day clock', () => {
  test('sown at dawn on damp, sunlit soil it is ripe by dusk and gives 2; under a roof it does not grow', () => {
    const p = homestead();
    trench(p);
    // Beside the trench's end: the arrival field's soil at 18, and a strip tilled beside the trench at 17, -228.
    till(p, 17, G, -228);
    away(p);
    p.advance(1);
    expect(p.sys.farms.tile?.(17, -228)).toMatchObject({ surface: 'soil', water: 'damp', light: 'sun' });
    expect(p.sys.farms.tile?.(18, TRENCH_Z)).toMatchObject({ surface: 'soil', water: 'damp' });
    // A plank roof high over the field's first column.
    put(p, 18, G + 3, TRENCH_Z, PLANK);
    p.sys.time.setTimeOfDay(DAWN);
    sow(p, 17, G, -228);
    sow(p, 18, G, TRENCH_Z);
    away(p);
    p.advance(0.1);
    expect(p.sys.farms.tile?.(18, TRENCH_Z)).toMatchObject({ light: 'none', plant: 'wheat' });

    // Ten minutes of damp sun: three steps of 200 s.
    expect(p.until(() => p.sys.crops.at(17, G, -228)?.ripe === true, 700)).toBe(true);
    expect(darkAt(p.game.clock.timeOfDay)).toBe(false);
    expect(p.sys.crops.at(18, G, TRENCH_Z)).toMatchObject({ stage: 0, ripe: false });

    const wheat = p.count('wheat');
    p.teleport({ x: 17.5, z: -226.5 });
    p.take('hoe');
    expect(p.hit(17, G, -228)).toBe(true);
    expect(p.count('wheat') - wheat).toBe(2);
    // It leaves stubble: wheat that grows back unsown.
    expect(tileAt(p, 17, -228)).toMatchObject({ plant: 'wheat', sown: false, stage: 0, soil: 'stubble' });
    expect(p.sys.crops.at(17, G, -228)).toMatchObject({ crop: 'wheat', stage: 0, ripe: false });
    expect(Number(p.game.flags.get('harvested.wheat'))).toBe(2);
    // Made and got by hand on the board: the field's flags count it, as the untouched land grew no wheat there.
    p.advance(0.1);
    expect(Number(p.game.flags.get('farm.field.got'))).toBe(2);

    // The roofed wheat has not grown by dusk.
    away(p);
    expect(p.until(() => darkAt(p.game.clock.timeOfDay), 400)).toBe(true);
    expect(p.sys.crops.at(18, G, TRENCH_Z)).toMatchObject({ stage: 0, ripe: false });
  }, 60_000);

  test('night stops it, and so does dry soil; the can keeps soil damp for 180 s', () => {
    const p = homestead({ watering_can: 1 });
    till(p, 12, G, -226);
    till(p, 14, G, -226);
    p.sys.time.setTimeOfDay(0.8);
    sow(p, 12, G, -226);
    sow(p, 14, G, -226);
    click(p, 'watering_can', 12, G, -226);
    away(p);
    p.advance(1);
    expect(p.sys.farms.tile?.(12, -226)).toMatchObject({ water: 'damp', light: 'none' });
    expect(p.sys.crops.at(12, G, -226)!.wet).toBeGreaterThan(170);
    // A night: nothing grows in the dark.
    p.advance(200);
    expect(tileAt(p, 12, -226).grow).toBe(0);
    // The can's water has gone after 180 s.
    expect(p.sys.crops.at(12, G, -226)!.wet).toBe(0);
    expect(p.sys.farms.tile?.(12, -226)).toMatchObject({ water: 'dry' });
    // By day: the watered soil grows for as long as its water lasts, the dry soil not at all.
    p.sys.time.setTimeOfDay(0.3);
    click(p, 'watering_can', 12, G, -226);
    away(p);
    p.advance(250);
    expect(tileAt(p, 12, -226).grow).toBeGreaterThan(3000);
    expect(tileAt(p, 12, -226).grow).toBeLessThan(3700);
    expect(tileAt(p, 14, -226).grow).toBe(0);
  }, 60_000);
});

describe('stubble and the flush', () => {
  test('stubble gives 1, and churned soil 1 more', () => {
    const p = homestead();
    trench(p);
    away(p);
    const t = tileAt(p, 18, TRENCH_Z);
    // Ripe stubble, as a cut field grows back, and the same on churned soil.
    Object.assign(t, { plant: 'wheat', sown: false, stage: 3, grow: 0, soil: 'stubble' });
    boardOf(p).run.dirty = true;
    p.advance(0.1);
    p.teleport({ x: 18.5, z: -227.5 });
    let wheat = p.count('wheat');
    expect(p.hit(18, G, TRENCH_Z)).toBe(true);
    expect(p.count('wheat') - wheat).toBe(1);
    Object.assign(t, { plant: 'wheat', sown: false, stage: 3, grow: 0, soil: 'churned' });
    p.advance(0.1);
    wheat = p.count('wheat');
    expect(p.hit(18, G, TRENCH_Z)).toBe(true);
    expect(p.count('wheat') - wheat).toBe(2);
    expect(t).toMatchObject({ plant: 'wheat', sown: false, soil: 'stubble' });
  });

  /**
   * The flushed furrow, on the real homestead. The trench runs from the pond along z -229 to x 14. One row south,
   * a ditch a block deeper runs from 14 to 18 into a chest standing level with it at 19. The trench goes on past
   * a floodgate at 15 as a furrow at 16 and 17: dry while the gate is shut, damp from the deep ditch beside it.
   * Wheat is sown in the furrow's tilled bed.
   */
  function furrow(): Play {
    const p = homestead({ floodgate: 1, collector_chest: 1 });
    trench(p, 14);
    // The chest stands in a hole two deep, level with the deep ditch, its mouth on the ditch's last tile.
    dig(p, 19, -230);
    click(p, 'spade', 19, G - 1, -230);
    click(p, 'collector_chest', 19, G - 2, -230, { x: 18, z: -230 });
    // The deep ditch: its first tile, beside the trench's end, is deepened while the water there has nowhere to go
    // (on the land only a ditch's end deepens). Each next tile is dry when dug, so the spade digs it twice.
    dig(p, 14, -230);
    away(p);
    p.advance(1);
    click(p, 'spade', 14, G - 1, -230);
    for (let x = 15; x <= 18; x++) {
      dig(p, x, -230);
      click(p, 'spade', x, G - 1, -230);
    }
    // The trench on past the gate's place: the furrow.
    for (const x of [15, 16, 17]) dig(p, x, TRENCH_Z);
    away(p);
    p.advance(1);
    for (let x = 14; x <= 18; x++) expect(p.sys.farms.tile?.(x, -230)).toMatchObject({ surface: 'ditch', h: G - 1, water: 'wet' });
    expect(p.sys.farms.tile?.(19, -230)).toMatchObject({ part: 'chest', h: G - 1 });
    // The floodgate on the trench's water, between the pond and the furrow.
    click(p, 'floodgate', 15, G, TRENCH_Z);
    expect(p.sys.placeables.at(15, G + 1, TRENCH_Z)?.kind).toBe('floodgate');
    away(p);
    p.advance(1);
    // The shut gate holds no water.
    expect(p.sys.farms.tile?.(15, TRENCH_Z)).toMatchObject({ part: 'gate' });
    expect(p.sys.farms.water?.(15, TRENCH_Z)).toBe(false);
    for (const x of [16, 17]) {
      expect(p.sys.farms.tile?.(x, TRENCH_Z)).toMatchObject({ surface: 'ditch', water: 'damp', light: 'sun' });
      till(p, x, G - 1, TRENCH_Z);
      sow(p, x, G - 1, TRENCH_Z);
    }
    away(p);
    return p;
  }
  const inChest = (p: Play) => p.sys.farms.store?.(19, -230)?.find((s) => s.id === 'wheat')?.count ?? 0;

  test('a gate pulled on ripe wheat sends it to the chest, and leaves stubble', () => {
    const p = furrow();
    expect(p.until(() => p.sys.crops.at(17, G - 1, TRENCH_Z)?.ripe === true && p.sys.crops.at(16, G - 1, TRENCH_Z)?.ripe === true, 700)).toBe(true);
    expect(inChest(p)).toBe(0);
    expect(p.sys.farms.pull?.(15, TRENCH_Z)).toBe(true);
    p.advance(15);
    // Two sown tiles, two wheat each.
    expect(inChest(p)).toBe(4);
    for (const x of [16, 17]) expect(tileAt(p, x, TRENCH_Z)).toMatchObject({ plant: 'wheat', sown: false, soil: 'stubble' });
    expect(p.sys.crops.all().filter((c) => c.z === TRENCH_Z && c.state.crop === 'wheat')).toHaveLength(2);
    // The board got it into the chest with no hand: the field's flags count it.
    expect(Number(p.game.flags.get('farm.field.got'))).toBe(4);
  }, 60_000);

  test('a gate pulled on growing wheat sends none, and the wheat stays', () => {
    const p = furrow();
    expect(p.until(() => (p.sys.crops.at(17, G - 1, TRENCH_Z)?.stage ?? 0) >= 1, 300)).toBe(true);
    expect(p.sys.farms.pull?.(15, TRENCH_Z)).toBe(true);
    p.advance(15);
    expect(inChest(p)).toBe(0);
    for (const x of [16, 17]) expect(tileAt(p, x, TRENCH_Z)).toMatchObject({ plant: 'wheat', sown: true });
  }, 60_000);
});

describe('the rest of the game sees the board', () => {
  test('all, at and soil list the land\'s crops; the never-stuck rule counts them', () => {
    const p = homestead();
    for (let x = 8; x <= 17; x++) till(p, x, G, -226);
    p.sys.inventory.remove('wheat_seeds', p.count('wheat_seeds'));
    p.sys.inventory.add('wheat_seeds', 9);
    for (let x = 8; x <= 16; x++) sow(p, x, G, -226);
    away(p);
    p.advance(0.5);
    expect(p.sys.crops.all().filter((c) => c.z === -226)).toHaveLength(9);
    expect(p.sys.crops.soil?.().filter((s) => s.z === -226)).toHaveLength(9);
    // Nine sown: 18 wheat to come, short of 20 with no seed in the bag.
    expect(p.count('wheat_seeds')).toBe(0);
    expect(holds(p.game, WHEAT_SHORT)).toBe(true);
    p.sys.inventory.add('wheat_seeds', 1);
    sow(p, 17, G, -226);
    expect(holds(p.game, WHEAT_SHORT)).toBe(false);
    // Pulled, the seed comes back and the board's tile is bare.
    expect(p.sys.crops.pull?.(17, G, -226)).toBe(true);
    expect(p.count('wheat_seeds')).toBe(1);
    expect(tileAt(p, 17, -226).plant).toBe('none');
    // Breaking the soil uproots the crop and gives its seed back.
    p.world.setBlock(16, G, -226, 0);
    p.game.events.emit('block.broken', { x: 16, y: G, z: -226, id: TILLED, by: 'player' });
    expect(tileAt(p, 16, -226).plant).toBe('none');
    expect(p.count('wheat_seeds')).toBe(2);
  });

  test('a seed sown before the board is there goes onto it, and a save keeps the land\'s crops and the can\'s water', () => {
    const p = newPlay({ remember: 50 });
    p.sys.time.setTimeOfDay(0.3);
    expect(landOf(p.game)?.board()).toBeNull();
    // Before any step: the old rules take it.
    p.world.setBlock(12, G, -226, TILLED);
    expect(p.sys.crops.plant(12, G, -226, 'wheat_seeds')).toBe(true);
    p.advance(0.5);
    expect(tileAt(p, 12, -226)).toMatchObject({ plant: 'wheat', sown: true });
    expect(p.sys.crops.all().filter((c) => c.z === -226)).toHaveLength(1);
    expect(p.sys.crops.wet?.(12, G, -226)).toBe(true);
    expect(p.sys.crops.plant(12, G, -226, 'wheat_seeds')).toBe(false);
    p.advance(1);
    const q = p.reload();
    q.advance(0.5);
    expect(tileAt(q, 12, -226)).toMatchObject({ plant: 'wheat', sown: true });
    expect(q.sys.crops.at(12, G, -226)!.wet).toBeGreaterThan(170);
    expect(q.sys.crops.all().filter((c) => c.z === -226)).toHaveLength(1);
  });

  test('a carrot, a sunroot and a berry hedge go onto the board as its root crop and hedge', () => {
    const p = homestead({ carrot_seeds: 1, sunroot_seeds: 1, berry: 1 });
    trench(p);
    for (const [x, z] of [[17, -228], [16, -228], [15, -228]]) till(p, x, G, z);
    click(p, 'carrot_seeds', 17, G, -228);
    click(p, 'sunroot_seeds', 16, G, -228);
    click(p, 'berry', 15, G, -228);
    away(p);
    expect(tileAt(p, 17, -228)).toMatchObject({ plant: 'carrot', stage: 0 });
    expect(tileAt(p, 16, -228)).toMatchObject({ plant: 'carrot', stage: 0 });
    expect(tileAt(p, 15, -228)).toMatchObject({ plant: 'hedge', stage: 0 });
    expect(p.sys.crops.at(16, G, -228)).toMatchObject({ crop: 'sunroot', stage: 0 });
    // The hedge fruits after 10 s of damp sun (the lab's number); a pick gives its berries and it fruits again.
    p.advance(11);
    expect(p.sys.crops.at(15, G, -228)).toMatchObject({ crop: 'berry_bush', ripe: true });
    p.teleport({ x: 15.5, z: -226.5 });
    const berries = p.count('berry');
    expect(p.hit(15, G, -228)).toBe(true);
    expect(p.count('berry') - berries).toBe(3);
    expect(tileAt(p, 15, -228)).toMatchObject({ plant: 'hedge', stage: 0 });
    // A root grown on the board (after 1,200 s of damp sun) comes up whole: 2 sunroot.
    Object.assign(tileAt(p, 16, -228), { stage: 1, grow: 0 });
    expect(p.sys.crops.at(16, G, -228)).toMatchObject({ crop: 'sunroot', stage: 4, ripe: true });
    p.teleport({ x: 16.5, z: -226.5 });
    const roots = p.count('sunroot');
    expect(p.hit(16, G, -228)).toBe(true);
    expect(p.count('sunroot') - roots).toBe(2);
    expect(tileAt(p, 16, -228).plant).toBe('none');
  }, 60_000);

  // The accepted first half's replay (tools/play-gold-arches.mjs, 'grow-wheat') sows the queen's twelve seeds by the
  // camp, waters two cells with the can, waits 150 s, and does it again until all is ripe, at most nine times. The
  // same field's shape and the same rounds here, on open grass south of the trench (a new game still has a plank
  // shed on part of the replay's field).
  test.each([0.3, 0.65])('the queen\'s seed sown at %s grows by the can alone within the replay\'s nine waterings', (time) => {
    const p = homestead({ watering_can: 1 });
    p.sys.inventory.remove('wheat_seeds', p.count('wheat_seeds'));
    p.sys.inventory.add('wheat_seeds', 12);
    p.sys.time.setTimeOfDay(time);
    const cells: [number, number, number][] = [];
    const [x0, z0] = [8, -227];
    for (const [x, z] of [...Array.from({ length: 5 }, (_, k) => [[x0 + k, z0], [x0 + k, z0 + 1]]).flat(), [x0, z0 + 2], [x0 + 1, z0 + 2]]) cells.push([x, p.world.heightAt(x, z) - 1, z]);
    for (const [x, y, z] of cells) {
      till(p, x, y, z);
      sow(p, x, y, z);
    }
    expect(p.sys.crops.all().filter((c) => c.state.crop === 'wheat')).toHaveLength(12);
    let cycles = 0;
    for (; cycles < 9; cycles++) {
      for (const [x, y, z] of cells.filter(([x, , z]) => (x === x0 + 1 || x === x0 + 4) && z === z0 + 1)) click(p, 'watering_can', x, y, z);
      if (p.sys.crops.all().filter((c) => (c as unknown as { def: { id: string } }).def.id === 'wheat').every((c) => c.state.ripe)) break;
      away(p);
      p.advance(150);
    }
    expect(cycles).toBeLessThan(9);
    for (const [x, y, z] of cells) {
      p.teleport({ x: x + 0.5, z: z + 2.5 });
      expect(p.hit(x, y, z)).toBe(true);
    }
    expect(Number(p.game.flags.get('harvested.wheat'))).toBeGreaterThanOrEqual(24);
    expect(p.count('wheat')).toBeGreaterThanOrEqual(24);
  }, 60_000);
});
