// The land's checks (docs/round-nov29/farming-campaign.md 5.4, S2), on the homestead of the real seed: the pond,
// its wild stones and the day-one trench's line, played by the whole game with no picture.
import { describe, expect, test } from 'bun:test';
import { blockId } from '../../content/blocks.ts';
import { loadPlay, newPlay, type Play } from '../play/harness.sim.ts';
import { FARM_FLAG } from './flags.sim.ts';
import type { Board } from './land.sim.ts';
import { createLandSystem, splitSkip } from './land-system.sim.ts';
import { landOf } from './index.sim.ts';
import { sampleColumn } from './sampler.sim.ts';
import { FARMLAND_CUT } from '../content/farmland.ts';
import { FARM_PLAN } from '../content/region.ts';
import { World } from '../../features/world/world.sim.ts';

/** The grant's ground: a block on it is at y 21, and things stand at y 22. */
const G = 21;
const STONE = blockId('stone');
const PLANK = blockId('oak_plank');
const WATER = blockId('water');
/** The day-one trench, as the replay digs it: x 8 to 17 along z -229, from the pond's pool to the arrival field. */
const TRENCH = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
const TRENCH_Z = -229;
/** The lesson stone of the land's plan, under its own oak, and the two tiles that join it to the trench. */
const [LX, LZ] = FARM_PLAN.lesson.stone;
const LESSON_DIGS = FARM_PLAN.lesson.dig;
const lessonDigs = (p: Play) => {
  for (const [x, z] of LESSON_DIGS) dig(p, x, z);
};

const n = (p: Play, flag: string) => Number(p.game.flags.get(flag) ?? 0);
const boardOf = (p: Play): Board => {
  const board = landOf(p.game)?.board();
  if (!board) throw new Error('no board');
  return board;
};

/** A day at its start: the land is lit and the creatures are about. */
function homestead(): Play {
  const p = newPlay({ remember: 400 });
  p.game.clock.timeOfDay = 0.3;
  // Out of reach of the pond's goods, so nothing is picked up by accident.
  p.teleport({ x: 14.5, z: -224.5 });
  p.sys.inventory.add('spade', 1);
  p.sys.inventory.add('stone', 20);
  p.advance(0.5);
  return p;
}
/** One spade click on the ground block at x, z, from beside it. */
function dig(p: Play, x: number, z: number) {
  p.teleport({ x: x + 0.5, z: z + 2.5 });
  p.take('spade');
  expect(p.use(x, G, z)).toBe(true);
}
/** A stone set flush in the ground: the column dug, and a stone laid in the hole. */
function flushStone(p: Play, x: number, z: number) {
  dig(p, x, z);
  p.take('stone');
  expect(p.use(x, G - 1, z)).toBe(true);
  expect(p.world.getBlock(x, G, z)).toBe(STONE);
}
/** A block set by hand where a click could not reach: a roof high over a column. */
function put(p: Play, x: number, y: number, z: number, block: number) {
  p.world.setBlock(x, y, z, block);
  p.game.events.emit('block.placed', { x, y, z, id: block, by: 'player' });
}
const roof = (p: Play, x: number, z: number) => put(p, x, G + 3, z, PLANK);
function trench(p: Play) {
  for (const x of TRENCH) dig(p, x, TRENCH_Z);
  p.advance(0.5);
}
const away = (p: Play) => p.teleport({ x: 14.5, z: -224.5 });

describe('the sampler', () => {
  test('reads the pond, its wild stones, the field and a canopy off the real seed', () => {
    const p = homestead();
    const f = p.sys.farms;
    expect(f.tile?.(6, -230)).toMatchObject({ surface: 'spring', h: G, water: 'wet' });
    // A wild stone beside the pool under an oak: damp and in shade.
    expect(f.tile?.(5, -230)).toMatchObject({ surface: 'stone', water: 'damp', light: 'none' });
    expect(f.tile?.(18, -229)).toMatchObject({ surface: 'soil', water: 'dry' });
    expect(f.tile?.(12, -226)).toMatchObject({ surface: 'grass', light: 'sun' });
    // The whole homestead, 128 by 48: from the dead garden in the west to past the arrival field.
    expect(f.inside?.(-96, -256)).toBe(true);
    expect(f.inside?.(31, -209)).toBe(true);
    expect(f.inside?.(-97, -230)).toBe(false);
    expect(f.inside?.(32, -230)).toBe(false);
  });

  test('a roof more than two blocks up is cover, a stone on the ground is a stone tile one higher', () => {
    const w = new World(1);
    for (let cx = 0; cx <= 1; cx++) for (let cz = -15; cz <= -14; cz++) w.load(cx, cz);
    w.setBlock(12, G + 1, -226, STONE);
    w.setBlock(12, G + 4, -226, PLANK);
    const s = sampleColumn(w, 12, -226, { holeY: null, placed: null, ref: G });
    expect(s).toMatchObject({ surface: 'stone', h: G + 1, cover: 'roof' });
    const placed = sampleColumn(w, 13, -226, { holeY: null, placed: { kind: 'collector_chest', y: G + 1, high: 1, quarterTurns: 2 }, ref: G });
    expect(placed).toMatchObject({ surface: 'grass', h: G, part: 'chest', face: 1 });
  });
});

describe('the land', () => {
  test('on the untouched land a Mossling sheds on a wild pond stone within 60 s, unearned, and no farm is found', () => {
    const p = homestead();
    // Near enough to see the pond's Mosslings give, too far to pick up their tufts.
    p.teleport({ x: 9.5, z: -226.5 });
    const gave = () => p.heard.some((e) => e.name === 'creature.gave' && (e.data as { kind: string }).kind === 'mossling');
    expect(p.until(gave, 60)).toBe(true);
    const made = p.heard.find((e) => e.name === 'good.made')?.data as { farm: string; earned: boolean };
    expect(made).toMatchObject({ farm: 'moss', earned: false });
    expect(p.sys.farms.found?.()).toEqual([]);
    expect(n(p, FARM_FLAG.made('moss'))).toBe(0);
    expect(p.game.flags.is(FARM_FLAG.seen('mossling'))).toBe(true);
  });

  test('a wild tuft left unpicked for a game day crumbles, earns nothing, and its Mossling sheds again', () => {
    const p = homestead();
    away(p);
    const b = boardOf(p);
    const tuft = () => b.run.s.goods.find((g) => g.item === 'moss_fiber');
    expect(p.until(() => tuft() !== undefined, 60)).toBe(true);
    const { id, at } = tuft()!;
    p.advance(1100);
    // Most of a day: it still lies there, and its Mossling still waits on it.
    expect(b.run.s.goods.some((g) => g.id === id)).toBe(true);
    p.advance(120);
    expect(b.run.s.goods.some((g) => g.id === id)).toBe(false);
    expect(n(p, FARM_FLAG.made('moss'))).toBe(0);
    expect(n(p, FARM_FLAG.got('moss'))).toBe(0);
    expect(p.until(() => b.run.s.goods.some((g) => g.at === at && g.id !== id), 60)).toBe(true);
  });

  test('one fence beside a dry stone makes nothing in 5 minutes, and farm.moss.got stays 0', () => {
    const p = homestead();
    p.sys.inventory.add('fence', 1);
    p.teleport({ x: LX + 1.5, z: LZ + 2.5 });
    p.take('fence');
    expect(p.use(LX + 1, G, LZ)).toBe(true);
    away(p);
    p.advance(300);
    expect(p.sys.farms.tile?.(LX, LZ)).toMatchObject({ surface: 'stone', water: 'dry', moss: 0 });
    expect(p.sys.farms.tile?.(LX + 1, LZ)).toMatchObject({ part: 'fence' });
    expect(n(p, FARM_FLAG.made('moss'))).toBe(0);
    expect(n(p, FARM_FLAG.got('moss'))).toBe(0);
  });

  test('the thistlehog home from fight 2 grazes the plan\'s thistle patches, and a post on its path gives a quill (quest 7)', () => {
    const p = homestead();
    // Both patches grow on the untouched land: no block or crop makes a thistle.
    for (const [x, z] of [...FARM_PLAN.thistles.west, ...FARM_PLAN.thistles.east]) expect(p.sys.farms.tile?.(x, z)?.plant).toBe('thistle');
    p.game.flags.set('beast.thistlehog.home', true);
    p.advance(1);
    // A post beside the path between the patches, set by a click, as the bench quest asks.
    p.sys.inventory.add('post', 1);
    p.teleport({ x: -21.5, z: -242.5 });
    p.take('post');
    expect(p.use(-22, G, -245)).toBe(true);
    away(p);
    expect(p.until(() => n(p, FARM_FLAG.made('quill')) >= 1, 300)).toBe(true);
    const quill = p.sys.farms.goods?.().find((g) => g.item === 'quill');
    expect(quill).toBeDefined();
    p.teleport({ x: quill!.x + 0.5, z: quill!.z + 0.5 });
    p.advance(0.1);
    expect(n(p, FARM_FLAG.got('quill'))).toBeGreaterThanOrEqual(1);
    // A save from before the patches were planted gets them back on load.
    const save = p.save();
    const land = (save.game as unknown as { systems: { farms: { land: { board: { owned: (string | number | boolean)[][] }; plan?: number } } } }).systems.farms.land;
    delete land.plan;
    const plan = new Set([...FARM_PLAN.thistles.west, ...FARM_PLAN.thistles.east].map(([x, z]) => `${x},${z}`));
    land.board.owned = land.board.owned
      .map((row) => {
        if (!plan.has(`${row[0]},${row[1]}`)) return row;
        const kept: (string | number | boolean)[] = [row[0], row[1]];
        for (let k = 2; k + 1 < row.length; k += 2) if (row[k] !== 'plant' && row[k] !== 'stage') kept.push(row[k], row[k + 1]);
        return kept;
      })
      .filter((row) => row.length > 2);
    const q = loadPlay(save);
    q.advance(0.1);
    for (const [x, z] of [...FARM_PLAN.thistles.west, ...FARM_PLAN.thistles.east]) expect(q.sys.farms.tile?.(x, z)?.plant).toBe('thistle');
  });

  test('quest 8 on the land, with no hoe: a hedge in the garden bed by the spring brings a seed packet, and a carrot in a west bed, ringed in stone, brings a Burrower and copper after dark', () => {
    const p = homestead();
    // Fight 3 is won: the fox lives at its den in the dead garden.
    p.game.flags.set('fight.3.won', true);
    p.advance(1);
    const land = p.sys.farms;
    const tile = (x: number, z: number) => land.tile!(x, z)!;
    expect(p.sys.inventory.count('hoe')).toBe(0);
    for (const [item, count] of [['berry', 2], ['carrot_seeds', 1], ['stone', 4]] as const) p.sys.inventory.add(item, count);
    // Two hedges in the east bed beside the garden's spring, within reach of the den: the bed is soil already.
    for (const [x, z] of [[-75, -230], [-75, -229]]) {
      expect(tile(x, z).surface).toBe('soil');
      p.teleport({ x: x + 0.5, z: z + 2.5 });
      p.take('berry');
      expect(p.use(x, tile(x, z).h, z)).toBe(true);
    }
    p.teleport({ x: -60.5, z: -225.5 });
    expect(p.until(() => n(p, FARM_FLAG.made('seed')) >= 1, 120)).toBe(true);
    // A carrot in the west bed nearest the gate, shut in by four stones laid flush.
    const C = { x: -82, z: -230 };
    const h = tile(C.x, C.z).h;
    expect(tile(C.x, C.z).surface).toBe('soil');
    p.teleport({ x: C.x + 0.5, z: C.z + 2.5 });
    p.take('carrot_seeds');
    expect(p.use(C.x, h, C.z)).toBe(true);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = C.x + dx, z = C.z + dz;
      p.teleport({ x: x + 0.5 + dx * 2, z: z + 0.5 + (dx ? 2 : dz * 2) });
      p.take('spade');
      expect(p.use(x, h, z)).toBe(true);
      p.take('stone');
      expect(p.use(x, h - 1, z)).toBe(true);
    }
    p.teleport({ x: C.x + 0.5, z: C.z + 8.5 });
    expect(p.until(() => p.game.clock.timeOfDay > 0.8, 2000)).toBe(true);
    expect(p.until(() => n(p, FARM_FLAG.made('copper')) >= 3, 300)).toBe(true);
    // The quest's Burrower step is done by this flag (content/quests.ts, `kitchen` ... `burrower`).
    expect(p.game.flags.is('farm.seen.burrower')).toBe(true);
    // Walk over the copper round the ring.
    for (const g of [...(land.goods?.() ?? [])].filter((g) => g.item === 'copper')) {
      p.teleport({ x: g.x + 0.5, z: g.z + 0.5 });
      p.advance(0.1);
    }
    expect(n(p, FARM_FLAG.got('copper'))).toBeGreaterThanOrEqual(3);
  });

  test('one fence by the dry lesson stone does nothing: no moss, no pen step, and the moss farm is not living (FC-S9 check 2)', () => {
    const p = homestead();
    const [lx, lz] = FARM_PLAN.lesson.stone;
    p.sys.inventory.add('fence', 1);
    p.teleport({ x: lx + 3.5, z: lz + 0.5 });
    p.take('fence');
    expect(p.use(lx + 1, G, lz)).toBe(true);
    p.advance(60);
    expect(p.sys.farms.tile!(lx, lz)!.water).toBe('dry');
    expect(n(p, FARM_FLAG.made('moss'))).toBe(0);
    // The old reader calls the fence a built pen; on the land its word no longer makes a farm living.
    expect(p.game.flags.get(FARM_FLAG.living('moss')) ?? false).toBe(false);
  });

  test('the day-one trench, dug as the replay digs it, waters the field and sets farm.soil.earned', () => {
    const p = homestead();
    trench(p);
    p.advance(1.5);
    expect(p.sys.farms.water?.(17, TRENCH_Z)).toBe(true);
    expect(p.sys.farms.tile?.(18, TRENCH_Z)).toMatchObject({ surface: 'soil', water: 'damp' });
    expect(n(p, FARM_FLAG.soilEarned)).toBeGreaterThanOrEqual(1);
    // The board's water is in the world too, so the trench looks and wades the same.
    for (const x of TRENCH) expect(p.world.getBlock(x, G, TRENCH_Z)).toBe(WATER);
  });

  test('two digs to the lesson stone: a Mossling comes, sheds, and walking over the tuft sets farm.moss.got to 1', () => {
    const p = homestead();
    trench(p);
    away(p);
    // The land settles first, as it has long before a player reaches the pond: the wild stones take their
    // Mosslings and the arrival clock (one every 10 s while a stone is free) stands at zero.
    p.advance(30);
    // The lesson stone is in shade under its oak, and dry until the two digs reach it.
    expect(p.sys.farms.tile?.(LX, LZ)).toMatchObject({ surface: 'stone', water: 'dry', light: 'none' });
    lessonDigs(p);
    away(p);
    const dug = p.game.clock.seconds;
    p.advance(0.2);
    expect(p.sys.farms.tile?.(LX, LZ)).toMatchObject({ water: 'damp', light: 'none' });
    const b = boardOf(p);
    const stone = b.index(LX, LZ);
    const coming = () => b.run.s.actors.some((a) => a.kind === 'mossling' && a.target === stone && a.mood !== 'seek');
    expect(p.until(coming, 2)).toBe(true);
    const came = p.game.clock.seconds - dug;
    const shed = () => b.run.s.goods.some((g) => g.at === stone);
    expect(p.until(shed, 12 - came)).toBe(true);
    const shedAt = p.game.clock.seconds - dug;
    // Recorded for the report: how long the Mossling took to come and to shed after the second dig.
    console.log(`lesson stone: a Mossling left Seek for it ${came.toFixed(1)} s and shed ${shedAt.toFixed(1)} s after the second dig`);
    expect(n(p, FARM_FLAG.made('moss'))).toBe(1);
    expect(n(p, FARM_FLAG.got('moss'))).toBe(0);
    const before = p.count('moss_fiber');
    p.teleport({ x: LX + 0.5, z: LZ + 0.4 });
    p.advance(0.1);
    expect(p.count('moss_fiber')).toBe(before + 1);
    expect(n(p, FARM_FLAG.got('moss'))).toBe(1);
    expect(p.game.flags.is(FARM_FLAG.built('moss'))).toBe(true);
    expect(p.heard.some((e) => e.name === 'good.got' && (e.data as { by: string }).by === 'hand')).toBe(true);
  });

  test('three designs pass the pen step: the lesson stone, a slab under a roof, a drained row', () => {
    const designs: [string, (p: Play) => number[]][] = [
      ['the lesson stone', (p) => {
        lessonDigs(p);
        return [LX];
      }],
      ['a slab under a roof, set on the ground beside the trench', (p) => {
        p.teleport({ x: 14.5, z: -225.5 });
        p.take('stone');
        expect(p.use(14, G, -228)).toBe(true);
        roof(p, 14, -228);
        put(p, 14, G + 4, -228, PLANK);
        return [14];
      }],
      ['a drained row: a ditch off the trench with three stones along it, roofed', (p) => {
        for (const z of [-228, -227, -226]) dig(p, 10, z);
        for (const z of [-228, -227, -226]) {
          flushStone(p, 11, z);
          roof(p, 11, z);
        }
        return [11];
      }],
    ];
    for (const [name, build] of designs) {
      const p = homestead();
      trench(p);
      build(p);
      away(p);
      const b = boardOf(p);
      const made = () => n(p, FARM_FLAG.made('moss')) >= 1;
      expect({ name, made: p.until(made, 60) }).toEqual({ name, made: true });
      // Walk over every earned tuft.
      for (const g of [...b.run.s.goods]) {
        p.teleport({ x: b.colX(g.at) + 0.5, z: b.colZ(g.at) + 0.5 });
        p.advance(0.1);
      }
      expect({ name, got: n(p, FARM_FLAG.got('moss')) >= 1 }).toEqual({ name, got: true });
    }
  });

  test('a tuft that floats down the trench to a chest is got by the chest, and the chest grows with the land unloaded', () => {
    const build = () => {
      const p = homestead();
      trench(p);
      // A raised stone beside the trench under a roof: its tufts roll into the water and float to the chest at the end.
      p.teleport({ x: 10.5, z: -225.5 });
      p.take('stone');
      expect(p.use(10, G, -228)).toBe(true);
      roof(p, 10, -228);
      put(p, 10, G + 4, -228, PLANK);
      // The collector chest at the trench's still end, facing west: its mouth is the last ditch tile.
      const placed = p.sys.placeables.place('collector_chest', 18, G + 1, TRENCH_Z, 3);
      expect(placed).not.toBeNull();
      p.game.events.emit('placeable.placed', { kind: 'collector_chest', x: 18, y: G + 1, z: TRENCH_Z });
      return p;
    };
    const loaded = build();
    const far = build();
    far.teleport({ x: 160, z: -150 });
    expect(far.world.isLoaded(12, -228)).toBe(false);
    loaded.teleport({ x: 14.5, z: -224.5 });
    loaded.advance(300);
    far.advance(300);
    const lb = boardOf(loaded),
      fb = boardOf(far);
    expect(JSON.stringify(fb.run.s.stores)).toBe(JSON.stringify(lb.run.s.stores));
    expect(fb.run.s.made).toEqual(lb.run.s.made);
    expect(n(far, FARM_FLAG.made('moss'))).toBeGreaterThan(0);
    // Back on the land, every ditch's water block is where the board has water.
    far.teleport({ x: 14.5, z: -224.5 });
    far.advance(0.2);
    for (let i = 0; i < fb.grid.size; i++) {
      const t = fb.run.s.tiles[i];
      if (t.surface !== 'ditch') continue;
      expect({ x: fb.colX(i), water: far.world.getBlock(fb.colX(i), t.h, fb.colZ(i)) === WATER }).toEqual({ x: fb.colX(i), water: fb.run.land.water[i] === 1 });
    }
  });

  test('a wait to dusk pays a hands-free stone its rate into its chest, and a stone that waits on a hand nothing', () => {
    const stoneWith = (chest: boolean) => {
      const p = homestead();
      trench(p);
      away(p);
      p.advance(30);
      lessonDigs(p);
      if (chest) {
        // A collector chest east of the lesson stone, facing it: its mouth is the stone.
        expect(p.sys.placeables.place('collector_chest', LX + 1, G + 1, LZ, 3)).not.toBeNull();
        p.game.events.emit('placeable.placed', { kind: 'collector_chest', x: LX + 1, y: G + 1, z: LZ });
      }
      away(p);
      p.advance(240);
      return p;
    };
    const stored = (p: Play) => (p.sys.farms.store?.(LX + 1, LZ) ?? []).reduce((n, s) => n + (s?.count ?? 0), 0);
    const free = stoneWith(true);
    expect(free.sys.farms.found?.()[0]).toMatchObject({ id: 'moss', handsFree: true });
    const [inChest, got] = [stored(free), n(free, FARM_FLAG.got('moss'))];
    const rates = boardOf(free).farms()[0].rates;
    const from = free.game.clock.timeOfDay, heard = free.heard.length;
    expect(free.sys.time.waitUntilDusk()).toBe(true);
    const event = free.heard.slice(heard).find((e) => e.name === 'waited');
    if (!event) throw new Error('no wait was heard');
    const waited = (event.data as { skipped: number }).skipped;
    // The stone's counted rates for the skipped light and dark, and every tuft got by the chest.
    const { light, dark } = splitSkip(from, waited);
    expect(light).toBeGreaterThan(dark);
    const paid = stored(free) - inChest;
    expect(paid).toBeGreaterThan(0);
    expect(paid).toBe(Math.round(((rates.light.moss_fiber ?? 0) * light + (rates.dark.moss_fiber ?? 0) * dark) / 60));
    expect(n(free, FARM_FLAG.got('moss')) - got).toBe(paid);
    const tended = stoneWith(false);
    const made = n(tended, FARM_FLAG.made('moss'));
    expect(tended.sys.time.waitUntilDusk()).toBe(true);
    expect(n(tended, FARM_FLAG.made('moss'))).toBe(made);
  });

  test('a column the hoe tills is read again as soil', () => {
    const p = homestead();
    expect(p.sys.farms.tile?.(12, -226)).toMatchObject({ surface: 'grass' });
    p.sys.inventory.add('hoe', 1);
    p.teleport({ x: 12.5, z: -224.5 });
    p.take('hoe');
    expect(p.use(12, G, -226)).toBe(true);
    p.advance(0.1);
    expect(p.sys.farms.tile?.(12, -226)).toMatchObject({ surface: 'soil' });
  });

  test('a save in mid-cycle, loaded, gives the same next 600 steps, and the save is small', () => {
    const p = homestead();
    trench(p);
    lessonDigs(p);
    away(p);
    p.advance(17.35);
    const save = p.save();
    const size = JSON.stringify((save.game as unknown as { systems: Record<string, unknown> }).systems.farms).length;
    const q = p.reload();
    const a = boardOf(p);
    p.advance(0.05);
    q.advance(0.05);
    const b = boardOf(q);
    for (let k = 1; k < 600; k++) {
      p.advance(0.05);
      q.advance(0.05);
    }
    expect(b.run.s.tick).toBe(a.run.s.tick);
    expect(JSON.stringify(b.run.s.actors)).toBe(JSON.stringify(a.run.s.actors));
    expect(JSON.stringify(b.run.s.goods)).toBe(JSON.stringify(a.run.s.goods));
    expect(JSON.stringify(b.run.s.tiles)).toBe(JSON.stringify(a.run.s.tiles));
    expect(size).toBeLessThan(60_000);
  });

  test('a land system made on its own steps without a farms system round it', () => {
    const p = homestead();
    const land = createLandSystem(p.game, FARMLAND_CUT);
    land.step(0.05);
    expect(land.board()?.grid.size).toBe(192);
  });
});

// The wild things of the land's plan that no block, crop or placed thing makes: the fox's den, the thistlehog's
// patches and the pond's reeds (FARM_PLAN, content/region.ts). The board holds them itself.
const PLAN_THISTLES = [...FARM_PLAN.thistles.west, ...FARM_PLAN.thistles.east];
const PLAN_PLANTS = [...PLAN_THISTLES.map(([x, z]) => [x, z, 'thistle'] as const), ...FARM_PLAN.reeds.map(([x, z]) => [x, z, 'reeds'] as const)];
const [DEN_X, DEN_Z] = FARM_PLAN.den.at;
const [MOUTH_X, MOUTH_Z] = FARM_PLAN.den.mouth;
const tileOf = (b: Board, x: number, z: number) => b.run.s.tiles[b.index(x, z)];
type LandSaveShape = { board: { owned: (string | number | boolean)[][]; sampled: string[] }; plan?: number };
const landSave = (save: ReturnType<Play['save']>): LandSaveShape =>
  (save.game as unknown as { systems: { farms: { land: LandSaveShape } } }).systems.farms.land;

/** A save as it was before the plan was seeded: no marker, no plan plants, no den in the sampled rows. */
function beforeThePlan(save: ReturnType<Play['save']>) {
  const land = landSave(save);
  delete land.plan;
  const plan = new Set(PLAN_PLANTS.map(([x, z]) => `${x},${z}`));
  land.board.owned = land.board.owned
    .map((row) => {
      if (!plan.has(`${row[0]},${row[1]}`)) return row;
      const kept: (string | number | boolean)[] = [row[0], row[1]];
      for (let k = 2; k + 1 < row.length; k += 2) if (row[k] !== 'plant' && row[k] !== 'stage') kept.push(row[k], row[k + 1]);
      return kept;
    })
    .filter((row) => row.length > 2);
  land.board.sampled = land.board.sampled.map((row) => row.replaceAll(',den,', ',none,'));
}

describe("the land's plan", () => {
  test('a new game has the den facing its mouth, every thistle and reed grown, on the board and the untouched land', () => {
    const p = homestead();
    const b = boardOf(p);
    for (const tiles of [b.run.s.tiles, b.run.pristine.tiles]) {
      const den = tiles[b.index(DEN_X, DEN_Z)];
      expect(den.part).toBe('den');
      expect(b.run.g.toward(b.index(DEN_X, DEN_Z), den.face)).toBe(b.index(MOUTH_X, MOUTH_Z));
      for (const [x, z, plant] of PLAN_PLANTS) expect(tiles[b.index(x, z)], `${plant} at ${x}, ${z}`).toMatchObject({ plant, stage: 1 });
    }
    expect(p.sys.farms.tile?.(DEN_X, DEN_Z)?.part).toBe('den');
    // The den is a thing in its column, not ground: its height is the garden's.
    expect(tileOf(b, DEN_X, DEN_Z).h).toBe(tileOf(b, MOUTH_X, MOUTH_Z).h);
  });

  test("the Rootsnare's bed reads as dry soil under its roof, on the board and the untouched land", () => {
    const p = homestead();
    const b = boardOf(p);
    for (const [x, z] of FARM_PLAN.rootsnare.bed) {
      expect(p.sys.farms.tile?.(x, z), `${x}, ${z}`).toMatchObject({ surface: 'soil', water: 'dry', light: 'none', h: G });
      expect(b.run.pristine.tiles[b.index(x, z)]).toMatchObject({ surface: 'soil', cover: 'roof', h: G });
    }
  });

  test('the fox, the thistlehog and the Rootsnare come to their homes, and frogs and flies to the reeds', () => {
    const p = homestead();
    const b = boardOf(p);
    p.game.flags.set('fight.3.won', true);
    p.game.flags.set('beast.thistlehog.home', true);
    p.game.flags.set('beast.rootsnare.home', true);
    p.advance(1.5);
    const one = (kind: string) => b.run.s.actors.find((a) => a.kind === kind);
    const fox = one('fox');
    expect(fox?.home).toBe(b.index(DEN_X, DEN_Z));
    expect([b.colX(fox!.at), b.colZ(fox!.at)]).toEqual([MOUTH_X, MOUTH_Z]);
    const bed = new Set(FARM_PLAN.rootsnare.bed.map(([x, z]) => b.index(x, z)));
    expect(bed.has(one('rootsnare')!.at)).toBe(true);
    // The thistlehog walks to a thistle of its patch and grazes it.
    const thistles = new Set(PLAN_THISTLES.map(([x, z]) => b.index(x, z)));
    expect(p.until(() => { const h = one('thistlehog'); return !!h && thistles.has(h.at) && h.mood === 'settle'; }, 30)).toBe(true);
    const reeds = b.index(FARM_PLAN.reeds[0][0], FARM_PLAN.reeds[0][1]);
    expect(b.run.s.spawns.frog).toBe(reeds);
    expect(b.run.s.spawns.lanternfly).toBe(reeds);
  });

  test('a save from before the plan was seeded loads with the den, the thistles and the reeds', () => {
    const p = homestead();
    const save = p.save();
    beforeThePlan(save);
    const q = loadPlay(save);
    q.advance(0.1);
    const b = boardOf(q);
    expect(tileOf(b, DEN_X, DEN_Z).part).toBe('den');
    for (const [x, z, plant] of PLAN_PLANTS) expect(q.sys.farms.tile?.(x, z), `${plant} at ${x}, ${z}`).toMatchObject({ plant, stage: 1 });
    // Its next save carries the marker, so the plan is seeded once.
    expect(landSave(q.save()).plan).toBe(1);
  });

  test('a thistle, a reed and the den the player digs are gone, and stay gone through a save', () => {
    const p = homestead();
    const [tx, tz] = FARM_PLAN.thistles.west[0];
    const [rx, rz] = FARM_PLAN.reeds[1];
    dig(p, tx, tz);
    dig(p, rx, rz);
    p.teleport({ x: DEN_X + 0.5, z: DEN_Z + 2.5 });
    p.take('spade');
    expect(p.use(DEN_X, tileOf(boardOf(p), DEN_X, DEN_Z).h, DEN_Z)).toBe(true);
    away(p);
    p.advance(0.5);
    const gone = (q: Play) => {
      expect(q.sys.farms.tile?.(tx, tz)?.plant).toBe('none');
      expect(q.sys.farms.tile?.(rx, rz)?.plant).toBe('none');
      expect(q.sys.farms.tile?.(DEN_X, DEN_Z)?.part).toBe('none');
    };
    gone(p);
    // The rest of the patch grows on.
    expect(p.sys.farms.tile?.(FARM_PLAN.thistles.west[1][0], FARM_PLAN.thistles.west[1][1])?.plant).toBe('thistle');
    const q = loadPlay(p.save());
    q.advance(0.5);
    gone(q);
  });
});
