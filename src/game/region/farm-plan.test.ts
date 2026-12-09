// The farms' plan (FARM_PLAN in content/region.ts) against the real land of seed 1, as an untouched world: what
// the farms system will read there (docs/round-nov29/farming-campaign.md 1.2, 1.9 and 2.3).
//
// Damp is the lab's rule: a neighbour on the four sides holds water and the heights differ by at most 1. Shade is
// the world's canopy and roofs. The farms system's sampler may read a column at its corner or at its middle, so
// shade is asked at both.
import { describe, expect, test } from 'bun:test';
import { blockId } from '../../content/blocks.ts';
import { World } from '../../features/world/world.sim.ts';
import { createKernel } from '../kernel.sim.ts';
import { FARM_PLAN, REGION, type Tile } from '../content/region.ts';
import { install as installItems } from '../items/index.sim.ts';
import { install as installInventory } from '../inventory/index.sim.ts';
import { install as installRegion } from './index.sim.ts';
import { standable } from '../move.sim.ts';
import { BURROWER } from '../farming-lab/numbers.sim.ts';

const WATER = blockId('water'), TILLED = blockId('tilled_soil'), GRASS = blockId('grass'), DIRT = blockId('dirt');
const STONES = new Set(['stone', 'cobble', 'stone_brick', 'mossy_stone'].map(blockId));
/** The land's bounds as the campaign design proposes them (content/farmland.ts, slice S2). */
const LAND = { x0: -96, x1: 31, z0: -256, z1: -209 };

const world = new World(1);
for (let cx = (LAND.x0 >> 4) - 1; cx <= (LAND.x1 >> 4) + 1; cx++) for (let cz = (LAND.z0 >> 4) - 1; cz <= (LAND.z1 >> 4) + 1; cz++) world.load(cx, cz);
const kernel = createKernel(world, 7);
installItems(kernel);
installInventory(kernel);
installRegion(kernel);
const region = kernel.game.systems.region;

/** The y of a column's top solid block: where water stands in a pool, the top of the stone in a rock. */
const top = (x: number, z: number): number => world.heightAt(x, z) - 1;
const block = (x: number, z: number): number => world.getBlock(x, top(x, z), z);
const water = (x: number, z: number): boolean => block(x, z) === WATER || world.getBlock(x, top(x, z) + 1, z) === WATER;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const damp = (x: number, z: number): boolean => SIDES.some(([dx, dz]) => water(x + dx, z + dz) && Math.abs(top(x + dx, z + dz) - top(x, z)) <= 1);
const shaded = (x: number, z: number): boolean => {
  const y = top(x, z) + 1;
  return !world.openSky(x, y, z) && !world.openSky(x + 0.5, y, z + 0.5);
};
const sunny = (x: number, z: number): boolean => {
  const y = top(x, z) + 1;
  return world.openSky(x, y, z) && world.openSky(x + 0.5, y, z + 0.5);
};
const onLand = ([x, z]: Tile): boolean => x >= LAND.x0 && x <= LAND.x1 && z >= LAND.z0 && z <= LAND.z1;
const near = (a: Tile, b: Tile, by: number): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) <= by;

describe('the farms\' plan on the untouched land', () => {
  test('every tile of the plan is on the land', () => {
    const p = FARM_PLAN;
    const all: Tile[] = [p.lesson.stone, ...p.lesson.dig, ...p.wildStones, ...p.thistles.west, ...p.thistles.east, p.den.at, p.den.mouth,
      ...p.reeds, ...p.rootsnare.bed, p.comeFrom.mossling, p.comeFrom.burrower, p.comeFrom.gearling];
    for (const tile of all) expect(onLand(tile), tile.join(', ')).toBe(true);
  });

  test('two wild stones by the pond are damp and shaded, so a Mossling sheds there from the first day', () => {
    expect(FARM_PLAN.wildStones.length).toBeGreaterThanOrEqual(2);
    for (const [x, z] of FARM_PLAN.wildStones) {
      expect(STONES.has(block(x, z)), `${x}, ${z} is stone`).toBe(true);
      expect(damp(x, z), `${x}, ${z} is damp`).toBe(true);
      expect(shaded(x, z), `${x}, ${z} is shaded`).toBe(true);
    }
  });

  test('the lesson stone is shaded and dry, and two digs from the day-one trench make it damp', () => {
    const [sx, sz] = FARM_PLAN.lesson.stone;
    expect(STONES.has(block(sx, sz))).toBe(true);
    expect(shaded(sx, sz)).toBe(true);
    expect(damp(sx, sz)).toBe(false);
    const [first, second] = FARM_PLAN.lesson.dig;
    // The day-one trench runs along z -229 from the pond's east edge (region/irrigation-guide.test.ts digs it).
    expect(first[1]).toBe(-230);
    expect(Math.abs(first[0] - second[0]) + Math.abs(first[1] - second[1])).toBe(1);
    expect(Math.abs(second[0] - sx) + Math.abs(second[1] - sz)).toBe(1);
    for (const [x, z] of FARM_PLAN.lesson.dig) {
      expect([GRASS, DIRT]).toContain(block(x, z));
      expect(top(x, z)).toBe(top(sx, sz));
      expect(region.isProtected(x, top(x, z), z)).toBe(false);
    }
    // The other stones by the pond that are already damp are the wild ones, and none of them is the lesson.
    expect(FARM_PLAN.wildStones.some(([x, z]) => x === sx && z === sz)).toBe(false);
  });

  test('reeds stand on the pond\'s bank', () => {
    for (const [x, z] of FARM_PLAN.reeds) {
      expect(water(x, z)).toBe(false);
      expect(damp(x, z), `${x}, ${z}`).toBe(true);
    }
  });

  test('the fox\'s den is in the dead garden, beside soil the spring keeps damp in the sun', () => {
    const garden = region.place('dead.garden').at;
    expect(near(FARM_PLAN.den.at, [garden.x, garden.z], 10)).toBe(true);
    const [mx, mz] = FARM_PLAN.den.mouth;
    expect(standable(world, mx + 0.5, top(mx, mz) + 1, mz + 0.5)).toBe(true);
    // A hedge needs damp soil in sun within eight of the den, and before the hoe the only soil is the garden's beds.
    let beds = 0;
    for (let x = mx - 8; x <= mx + 8; x++) for (let z = mz - 8; z <= mz + 8; z++) {
      if (!near([x, z], FARM_PLAN.den.at, 8) || block(x, z) !== TILLED) continue;
      if (damp(x, z) && sunny(x, z)) beds++;
    }
    expect(beds).toBeGreaterThanOrEqual(2);
  });

  test('the thistle run is two patches on open ground with the path between them', () => {
    const { west, east } = FARM_PLAN.thistles;
    for (const [x, z] of [...west, ...east]) {
      expect(water(x, z)).toBe(false);
      expect(standable(world, x + 0.5, top(x, z) + 1, z + 0.5), `${x}, ${z}`).toBe(true);
    }
    // Far enough apart for a path with posts beside it, near enough that the hog grazes from one to the other (8).
    const gap = Math.min(...west.flatMap((a) => east.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1]))));
    expect(gap).toBeGreaterThanOrEqual(4);
    expect(gap).toBeLessThanOrEqual(8);
  });

  test('the Rootsnare\'s bed is dry soil under a roof, off the grant', () => {
    const g = REGION.grant, roof = FARM_PLAN.rootsnare.roof;
    // The roof is the column's top, so the bed's soil is read from where the feet stand under it.
    const feet = region.place('rootsnare.bed').at.y;
    for (const [x, z] of FARM_PLAN.rootsnare.bed) {
      expect(world.getBlock(x, feet - 1, z)).toBe(TILLED);
      expect(world.getBlock(x, feet, z)).toBe(0);
      expect(world.getBlock(x, feet + 1, z)).toBe(0);
      expect(x >= roof.x0 && x <= roof.x1 && z >= roof.z0 && z <= roof.z1).toBe(true);
      expect(world.getBlock(x, roof.y, z)).not.toBe(0);
      expect(world.openSky(x, feet, z) || world.openSky(x + 0.5, feet, z + 0.5)).toBe(false);
      expect(SIDES.some(([dx, dz]) => world.getBlock(x + dx, feet - 1, z + dz) === WATER)).toBe(false);
      expect(x >= g.x && x < g.x + g.width && z >= g.z && z < g.z + g.depth).toBe(false);
    }
  });

  test('wild creatures walk in from ground somebody can stand on', () => {
    for (const [name, [x, z]] of Object.entries(FARM_PLAN.comeFrom)) {
      expect(water(x, z), name).toBe(false);
      expect(standable(world, x + 0.5, top(x, z) + 1, z + 0.5), name).toBe(true);
    }
    // A Mossling comes from the pond's edge.
    expect(near(FARM_PLAN.comeFrom.mossling, FARM_PLAN.wildStones[0], 3)).toBe(true);
  });

  test('a Burrower smells a carrot in both west beds of the dead garden, the only soil a carrot goes on before the hoe (quest 8)', () => {
    // The garden's middle is six west of the den's mouth (content/region.ts); its four beds are 3 by 2 tilled soil.
    const [mx, mz] = FARM_PLAN.den.mouth, gx = mx - 6;
    const beds: Tile[] = [];
    for (let x = gx - 7; x <= gx + 7; x++) for (let z = mz - 6; z <= mz + 6; z++) if (block(x, z) === TILLED && sunny(x, z)) beds.push([x, z]);
    expect(beds.length).toBe(24);
    const west = beds.filter(([x]) => x < gx);
    expect(west.length).toBe(12);
    const [bx, bz] = FARM_PLAN.comeFrom.burrower;
    for (const [x, z] of west) expect(Math.max(Math.abs(x - bx), Math.abs(z - bz)), `${x}, ${z}`).toBeLessThanOrEqual(BURROWER.smell);
  });
});
