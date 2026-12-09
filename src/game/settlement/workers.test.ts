// People at work on the land (docs/round-nov29/farming-campaign.md 5.4, S7), played through the whole game on the
// homestead: Dax hauling between two chests marked with job posts, Hobb baking from the pantry beside the oven,
// the lab's check 20 on the land, and a fed person at full speed.
import { describe, expect, test } from 'bun:test';
import { blockId } from '../../content/blocks.ts';
import { FLAG } from '../content/flags.ts';
import type { Item } from '../farming-lab/state.sim.ts';
import { landOf } from '../farms/index.sim.ts';
import type { Board } from '../farms/land.sim.ts';
import { loadPlay, newPlay, type Play } from '../play/harness.sim.ts';

/** The grant's ground: things stand at y 22. */
const Y = 22;
/** The oven on the grant, two by two, its front to the north: its tiles are x -20 to -19, z -240 to -239. */
const OVEN = { x: -20, z: -240 };
/** The pantry, the chest beside the oven's north-west tile, and its job post north of it. */
const PANTRY = { x: -21, z: -240 };
const PANTRY_POST = { x: -21, z: -241 };
/** Where Hobb's loaves land: before the oven tile beside the pantry. */
const FRONT = { x: -20, z: -241 };

const boardOf = (p: Play): Board => {
  const b = landOf(p.game)?.board();
  if (!b) throw new Error('no board');
  return b;
};
const place = (p: Play, kind: string, at: { x: number; z: number }, turns = 0) => {
  if (!p.sys.placeables.place(kind, at.x, Y, at.z, turns)) throw new Error(`could not set down ${kind} at ${at.x}, ${at.z}`);
};

/** Hobb and Dax live here with these jobs, it is morning, and the hero stands away from the work. */
function settled(jobs: { hobb?: string; dax?: string }, larder?: number): Play {
  const p = newPlay();
  p.advance(0.5);
  p.game.flags.set('scene.18', true);
  p.advance(1.5);
  const save = p.save();
  const data = save.game.systems.settlement as { settlers: { who: string; job: string | null }[] };
  for (const rec of data.settlers) rec.job = (jobs as Record<string, string | undefined>)[rec.who] ?? null;
  if (larder !== undefined) (save.game.systems.settlement as { larder: number }).larder = larder;
  const q = loadPlay(save);
  q.game.clock.timeOfDay = 0.3;
  q.teleport({ x: -10.5, z: -225.5 });
  q.advance(1.5);
  return q;
}

/** An oven, its pantry and the pantry's job post, then the field chest `dx` west of the pantry with its post. */
function kitchen(p: Play, dx: number): { field: number; pantry: number } {
  place(p, 'oven', OVEN);
  place(p, 'collector_chest', PANTRY);
  const field = { x: PANTRY.x - dx, z: PANTRY.z };
  place(p, 'collector_chest', field);
  // The field's post first: Dax carries from the chest marked first, and always to the pantry.
  place(p, 'job_post', { x: field.x, z: field.z - 1 });
  place(p, 'job_post', PANTRY_POST);
  p.advance(1.5);
  const b = boardOf(p);
  return { field: b.index(field.x, field.z), pantry: b.index(PANTRY.x, PANTRY.z) };
}

/** Bread Hobb bakes in five minutes, with Dax hauling from a field chest kept full of wheat. */
function bread(dx: number): number {
  const p = settled({ hobb: 'kitchen', dax: 'yard' });
  const { field, pantry } = kitchen(p, dx);
  let loaves = 0;
  p.game.events.on('creature.gave', ({ kind, item }) => {
    if (kind === 'hobb' && item === 'bread') loaves++;
  });
  for (let t = 0; t < 300; t++) {
    const b = boardOf(p);
    const room = b.run.chests.room(b.run, field, 'wheat');
    if (room > 0) b.run.chests.put(b.run, field, 'wheat', room);
    // The kitchen eats what is baked: the pantry keeps room for wheat.
    b.run.chests.take(b.run, pantry, 'bread', 40);
    p.advance(1);
  }
  return loaves;
}

describe('people at work on the land', () => {
  test('check 20 on the land: moving the field chest from 8 tiles to 2 from the pantry raises bread at least 1.5 times', () => {
    const far = bread(8),
      near = bread(2);
    expect(far).toBeGreaterThan(0);
    expect(near).toBeGreaterThanOrEqual(1.5 * far);
  }, 120_000);

  test('Dax on the yard hauls four a trip from the chest marked first to the pantry, on the board\'s paths', () => {
    const p = settled({ dax: 'yard' });
    const { field, pantry } = kitchen(p, 6);
    const b = boardOf(p);
    b.run.chests.put(b.run, field, 'quill', 10);
    p.advance(2);
    const dax = b.run.s.actors.find((a) => a.kind === 'dax')!;
    expect(dax).toMatchObject({ job: 'haul', post: field, post2: pantry });
    expect(p.until(() => b.run.chests.count(b.run, pantry, 'quill') === 4, 30)).toBe(true);
    expect(b.run.chests.count(b.run, field, 'quill')).toBeLessThanOrEqual(6);
    expect(p.until(() => b.run.chests.count(b.run, pantry, 'quill') === 10, 60)).toBe(true);
    // Dax himself walks there: his own figure follows the worker, and the board's copy is not drawn.
    const npc = p.game.actors.get('npc:dax')!;
    const copy = p.game.actors.get(`land:dax:${dax.id}`)!;
    expect(copy.visible).toBe(false);
    expect(Math.hypot(npc.pos.x - copy.pos.x, npc.pos.z - copy.pos.z)).toBeLessThan(0.01);
  }, 60_000);

  test('one chest marked is no route: Dax waits, and the watch keeps him off the board', () => {
    const p = settled({ dax: 'yard' });
    place(p, 'collector_chest', PANTRY);
    place(p, 'job_post', PANTRY_POST);
    p.advance(2);
    expect(boardOf(p).run.s.actors.some((a) => a.kind === 'dax')).toBe(false);
    const q = settled({ dax: 'watch' });
    kitchen(q, 4);
    q.advance(2);
    expect(boardOf(q).run.s.actors.some((a) => a.kind === 'dax')).toBe(false);
  }, 60_000);

  test('Hobb bakes two wheat from the pantry into a loaf, and the loaf goes to the larder, then the pantry', () => {
    // Hobb's twelve meals from Saltgate are eaten: the larder has room for three loaves.
    const p = settled({ hobb: 'kitchen' }, 0);
    kitchen(p, 6);
    const b = boardOf(p);
    const pantry = b.index(PANTRY.x, PANTRY.z);
    const meals = p.sys.settlement.larder().meals;
    b.run.chests.put(b.run, pantry, 'wheat', 20);
    p.advance(25);
    expect(b.run.chests.count(b.run, pantry, 'wheat')).toBe(0);
    // Ten loaves: the larder takes what it has room for, two meals a loaf, and the pantry holds the rest.
    const inLarder = (p.sys.settlement.larder().meals - meals) / 2;
    expect(inLarder).toBeGreaterThan(0);
    expect(inLarder + b.run.chests.count(b.run, pantry, 'bread')).toBe(10);
    // Nothing is left lying before the oven.
    expect(b.run.s.goods.some((g) => b.colX(g.at) === FRONT.x && b.colZ(g.at) === FRONT.z)).toBe(false);
    expect(b.run.s.actors.find((a) => a.kind === 'hobb')).toMatchObject({ job: 'cook' });
  }, 60_000);

  test('a person whose meal need holds works at full speed, and at half speed hungry', () => {
    const run = (fed: boolean): number => {
      const p = settled({ dax: 'yard' });
      const { field, pantry } = kitchen(p, 8);
      const b = boardOf(p);
      if (!fed) {
        // Fed last two days ago: the settlement's meal need no longer holds.
        const save = p.save();
        const data = save.game.systems.settlement as { settlers: { who: string; fed: number }[] };
        for (const rec of data.settlers) rec.fed = p.game.clock.day - 2;
        const q = loadPlay(save);
        q.advance(1.5);
        return haul(q, field, pantry);
      }
      return haul(p, field, pantry);
      function haul(q: Play, from: number, to: number): number {
        const board = boardOf(q);
        let carried = 0;
        for (let t = 0; t < 120; t++) {
          board.run.chests.put(board.run, from, 'quill' as Item, board.run.chests.room(board.run, from, 'quill'));
          q.advance(1);
          carried += board.run.chests.take(board.run, to, 'quill', 40);
        }
        void b;
        return carried;
      }
    };
    const full = run(true),
      hungry = run(false);
    expect(full).toBeGreaterThan(0);
    expect(full).toBeGreaterThanOrEqual(1.6 * hungry);
  }, 120_000);

  test('a worker goes home at the end of the day with his load, and comes back to the board from where he stands', () => {
    const p = settled({ dax: 'yard' });
    const { field } = kitchen(p, 8);
    const b = boardOf(p);
    b.run.chests.put(b.run, field, 'quill', 40);
    p.advance(5);
    expect(p.sys.settlement.spot('dax')).toBeDefined();
    p.sys.time.setTimeOfDay(0.8);
    p.advance(2);
    const dax = b.run.s.actors.find((a) => a.kind === 'dax')!;
    expect(dax.job).toBeUndefined();
    // His own figure follows the settlement's evening again; the board's copy stays hidden.
    expect(p.game.actors.get(`land:dax:${dax.id}`)!.visible).toBe(false);
    const q = p.reload();
    q.advance(1.5);
    q.sys.time.setTimeOfDay(0.3);
    q.advance(2);
    expect(boardOf(q).run.s.actors.filter((a) => a.kind === 'dax')).toHaveLength(1);
    expect(boardOf(q).run.s.actors.find((a) => a.kind === 'dax')).toMatchObject({ job: 'haul' });
  }, 60_000);

  test('Gus at the seed shed sows the damp soil round a job post no chest uses, as the lab\'s sower does', () => {
    const p = settled({});
    p.game.flags.set(FLAG.fightWon(5), true);
    p.advance(1.5);
    const save = p.save();
    const data = save.game.systems.settlement as { settlers: { who: string; job: string | null }[] };
    for (const rec of data.settlers) if (rec.who === 'gus') rec.job = 'shed';
    const q = loadPlay(save);
    q.game.clock.timeOfDay = 0.3;
    // Tilled soil on the pond's east bank, damp from the spring beside it, set with the hero there.
    q.teleport({ x: 10.5, z: -226.5 });
    q.advance(0.5);
    const soil = [-230, -229].map((z) => ({ x: 8, z }));
    for (const c of soil) {
      q.world.setBlock(c.x, 21, c.z, blockId('tilled_soil'));
      q.game.events.emit('block.placed', { x: c.x, y: 21, z: c.z, id: blockId('tilled_soil'), by: 'player' });
    }
    expect(q.sys.placeables.place('job_post', 10, Y, -229, 0)).toBeTruthy();
    q.teleport({ x: 14.5, z: -222.5 });
    q.advance(2);
    const b = boardOf(q);
    expect(b.run.s.actors.find((a) => a.job === 'sow')).toMatchObject({ kind: 'dax', post: b.index(10, -229) });
    expect(q.until(() => soil.every((c) => b.run.s.tiles[b.index(c.x, c.z)].sown), 30)).toBe(true);
    expect(soil.every((c) => b.run.s.tiles[b.index(c.x, c.z)].plant === 'wheat')).toBe(true);
  }, 60_000);

  test('Wren and Bramble come with fight 11, and Wren walks Bramble between her two posts by day', () => {
    const p = settled({});
    p.game.flags.set(FLAG.fightWon(11), true);
    p.advance(3);
    expect(p.sys.settlement.settlers()).toContain('wren');
    const b = boardOf(p);
    const wren = b.run.s.actors.find((a) => a.kind === 'wren')!;
    expect(b.run.s.actors.some((a) => a.kind === 'bramble')).toBe(true);
    expect(wren.job).toBe('walk');
    expect(p.game.actors.get(`land:wren:${wren.id}`)!.visible).toBe(false);
  }, 60_000);
});
