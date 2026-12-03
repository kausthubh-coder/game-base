// The kitchen quest as the settlement plays it, with real inputs: Hobb and Dax come after scene 18, the hero
// makes an oven, a table, a cottage and a lamp at the workbench and sets them down, eats Hobb's first meal,
// and walks Hobb to the kitchen, where she says so. The camp becomes a homestead, and with the Mossling stone by
// the pond living on the land the Heartstone holds 2.
//
// It also keeps the helpers other scenarios and tests use to grow Mossling stones on the land
// (docs/round-nov29/farming-campaign.md 2.3): the day-one trench, the lesson stone and two more stones, each far
// enough from the others to be a farm of its own, and the hand that picks up their tufts.
import { blockId } from '../../content/blocks.ts';
import type { ItemId } from '../content/ids.ts';
import { FARM_PLAN } from '../content/region.ts';
import { landOf } from '../farms/index.sim.ts';
import { facingOf } from '../move.sim.ts';
import type { Play } from '../play/harness.sim.ts';
import type { Cell, Input } from '../play/inputs.sim.ts';
import type { Scenario } from '../play/scenario.sim.ts';

/** The homestead's ground by the pond: a block on it is at y 21, and a dug column is a hole there. */
const G = 21;
/** The day-one trench, as the replay digs it: x 8 to 17 along z -229, from the pond's pool to the arrival field. */
const TRENCH = { x0: 8, x1: 17, z: -229 };
/** Where the Mossling stones grow, and the hand looks for tufts. */
const MOSS_AREA = { x0: 6, x1: 18, z0: -235, z1: -224 };

/** The stones a player makes wet and shaded. Each is more than three tiles from the others: a farm of its own. */
export type MossStone = 'lesson' | 'east' | 'south';

/** Stands two blocks off and faces the column, as the hero does to click it, then uses the item on it. */
function click(p: Play, item: ItemId, x: number, y: number, z: number, from: { x: number; z: number }): void {
  if (p.sys.inventory.count(item) < 1) p.sys.inventory.add(item, 1);
  p.teleport({ x: from.x + 0.5, z: from.z + 0.5 });
  const at = p.game.player.pos;
  p.game.player.facing = facingOf(x + 0.5 - at.x, z + 0.5 - at.z);
  if (!p.take(item)) throw new Error(`no ${item} in the bag`);
  if (!p.use(x, y, z)) throw new Error(`the ${item} would not go at ${x}, ${y}, ${z}`);
}
const dug = (p: Play, x: number, z: number): boolean => p.sys.farms.tile?.(x, z)?.surface === 'ditch';
/** A spade click on the ground at x, z, from two blocks south, unless it is a ditch already. */
function dig(p: Play, x: number, z: number): void {
  if (!dug(p, x, z)) click(p, 'spade', x, G, z, { x, z: z + 2 });
}
/** A thatch roof three blocks over a column, set by hand as a roof is built. */
function thatch(p: Play, x: number, z: number): void {
  const id = blockId('thatch');
  p.game.world.setBlock(x, G + 3, z, id);
  p.game.events.emit('block.placed', { x, y: G + 3, z, id, by: 'player' });
}
/** A stone set on the ground beside water, under a thatch roof: wet and out of the sun. */
function slab(p: Play, x: number, z: number, from: { x: number; z: number }): void {
  click(p, 'stone', x, G, z, from);
  thatch(p, x, z);
}

/** The day-one trench from the pond to the arrival field, as quest 2 has it dug. */
export function trench(p: Play): void {
  const back = { ...p.game.player.pos };
  for (let x = TRENCH.x0; x <= TRENCH.x1; x++) dig(p, x, TRENCH.z);
  p.teleport(back);
}

/**
 * Mossling stones on the land: the lesson stone of the land's plan joined to the trench by two digs, a slab under
 * a roof east on the trench's north bank, and a slab under a roof south-west by a short ditch off the trench.
 */
export function mossStones(p: Play, stones: readonly MossStone[] = ['lesson']): void {
  const back = { ...p.game.player.pos };
  trench(p);
  for (const stone of stones) {
    if (stone === 'lesson') for (const [x, z] of FARM_PLAN.lesson.dig) dig(p, x, z);
    if (stone === 'east') slab(p, 16, -230, { x: 16, z: -232 });
    if (stone === 'south') {
      for (const z of [-228, -227, -226]) dig(p, 9, z);
      slab(p, 10, -226, { x: 12, z: -226 });
    }
  }
  p.teleport(back);
  p.advance(0.5);
}

/** The lesson stone's second build: a collector chest at the mouth of each of its two stones, so no hand is needed. */
export function lessonChests(p: Play): void {
  const back = { ...p.game.player.pos };
  const [sx, sz] = FARM_PLAN.lesson.stone;
  // A part set down turns its front to the hero: the hero stands on the mouth.
  click(p, 'collector_chest', sx + 1, G, sz, { x: sx, z: sz });
  click(p, 'collector_chest', 11, G, -230, { x: 11, z: -231 });
  p.teleport(back);
  p.advance(0.5);
}

/** The hand, every `every` seconds for `seconds`: walks over each tuft lying by the stones, then goes back. */
export function tendMoss(p: Play, seconds: number, every = 30): void {
  const b = landOf(p.game)?.board();
  const back = { ...p.game.player.pos };
  for (let t = 0; t < seconds; t += every) {
    p.advance(Math.min(every, seconds - t));
    if (!b) continue;
    for (const g of [...b.run.s.goods]) {
      if (g.at < 0 || g.item !== 'moss_fiber') continue;
      const x = b.colX(g.at), z = b.colZ(g.at);
      if (x < MOSS_AREA.x0 || x > MOSS_AREA.x1 || z < MOSS_AREA.z0 || z > MOSS_AREA.z1) continue;
      p.teleport({ x: x + 0.5, z: z + 0.5 });
      p.advance(0.1);
    }
    p.teleport(back);
  }
}

/** How many Mossling stones the land counts as living farms. */
export const mossFarms = (p: Play): number => (p.sys.farms.found?.() ?? []).filter((f) => f.id === 'moss' && f.living).length;

/** The Mossling stones grown and tended until `n` of them are living farms (two minutes or so), or a time runs out. */
export function mossLiving(p: Play, stones: readonly MossStone[] = ['lesson'], n = stones.length, seconds = 300): void {
  mossStones(p, stones);
  for (let t = 0; t < seconds && mossFarms(p) < n; t += 15) tendMoss(p, 15, 15);
  if (mossFarms(p) < n) throw new Error(`only ${mossFarms(p)} Mossling stones are living farms`);
}

const at = (dx: number, dz: number): Cell => ({ place: 'grant.center', dx, dz });
const near = (dx: number, dz: number): Input => ({ do: 'teleport', to: { place: 'grant.center', dx, dz } });

export const settlementKitchen: Scenario = {
  name: 'settlement-kitchen',
  about: 'Hobb and Dax come; an oven and a table, a cottage and a lamp are made and set down; Hobb\'s first meal; Hobb walked to the kitchen; a homestead, the Mossling stone living, and the Heartstone at 2.',
  seed: 31,
  start: { quest: 'kitchen', give: { plank: 80, fiber: 20, dirt: 20, moss_fiber: 4 } },
  inputs: [
    // Scene 18 starts as the hero comes to the grant stone, and the player clicks through it.
    { do: 'teleport', to: { place: 'grant.stone' } },
    { do: 'wait', seconds: 5, until: (p) => p.sys.talk.active },
    { do: 'talk' },
    { do: 'check', what: 'scene 18 played', that: (p) => p.game.flags.is('scene.18') },
    { do: 'wait', seconds: 2 },
    { do: 'check', what: 'Hobb and Dax live here now', that: (p) => p.sys.settlement.settlers().join() === 'hobb,dax' },
    near(2, -2),
    { do: 'make', recipe: 'workbench' },
    { do: 'take', item: 'workbench' },
    { do: 'use', at: at(2, 0) },
    ...['oven', 'prep_table', 'cottage', 'lantern'].map((recipe): Input => ({ do: 'make', recipe })),
    // Each thing turns its front to the hero and runs on away from them, so the hero walks up facing north.
    near(2, -2),
    { do: 'walk', to: { place: 'grant.center', dx: 2, dz: -6 }, within: 0.4 },
    { do: 'take', item: 'oven' },
    { do: 'use', at: at(2, -9) },
    { do: 'take', item: 'prep_table' },
    { do: 'use', at: at(5, -9) },
    near(-8, -2),
    { do: 'walk', to: { place: 'grant.center', dx: -8, dz: -6 }, within: 0.4 },
    { do: 'take', item: 'cottage' },
    { do: 'use', at: at(-8, -9) },
    { do: 'take', item: 'lantern' },
    { do: 'use', at: at(-3, -6) },
    { do: 'wait', seconds: 2 },
    { do: 'check', what: 'the kitchen and the beds are done', that: (p) => p.game.flags.is('step.kitchen.kitchen') && p.game.flags.is('step.kitchen.beds') },
    { do: 'check', what: 'Hobb has a bed under a roof, a meal and a lamp', that: (p) => { const n = p.sys.settlement.settler('hobb')!.needs; return n.bed && n.meal && n.lamp; } },
    // The oven faces the hero who set it down, south: its door is the block before its south side.
    { do: 'walk', to: { place: 'grant.center', dx: 3, dz: -6 }, within: 0.8 },
    { do: 'interact', prompt: 'Eat Hobb\'s cooking' },
    { do: 'check', what: 'the hero ate Hobb\'s first meal', that: (p) => p.game.flags.get('meal.day') === p.game.clock.day && p.game.flags.is('step.kitchen.meal') },
    // Hobb follows the hero from her door to the kitchen.
    { do: 'walk', to: { place: 'grant.center', dx: -6, dz: -4 }, within: 1 },
    { do: 'run', name: 'walk Hobb to the kitchen', run: (p) => { const why = p.sys.settlement.lead('hobb', 'kitchen'); if (why) throw new Error(why); } },
    { do: 'wait', seconds: 3 },
    {
      do: 'run', name: 'walk back to the oven, Hobb behind, until she takes the kitchen',
      run: (p) => {
        const c = p.sys.region.place('grant.center').at;
        const job = (): boolean => p.sys.settlement.settler('hobb')!.job === 'kitchen';
        if (!p.walkTo({ x: c.x + 3.5, y: c.y, z: c.z - 5.5 }, { within: 0.8, soft: true, seconds: 30, until: job }) && !job()) throw new Error('Hobb did not take the kitchen');
      },
    },
    // She says so in the dialogue box.
    { do: 'wait', seconds: 5, until: (p) => p.sys.talk.active },
    { do: 'check', what: 'Hobb says what a kitchen is for', that: (p) => p.sys.talk.current()?.text === 'A meal a day for everyone on this hill. That\'s what a kitchen\'s for.' },
    { do: 'talk' },
    { do: 'run', name: 'the Mossling stone by the pond, tended until it is a living farm', run: (p) => mossLiving(p) },
    { do: 'wait', seconds: 1 },
  ],
  expect(p) {
    const flags = p.game.flags;
    return [
      ['the kitchen quest\'s building steps are done', ['step.kitchen.kitchen', 'step.kitchen.beds', 'step.kitchen.meal'].every((f) => flags.is(f))],
      ['Hobb keeps the kitchen, as the story remembers', flags.get('job.hobb') === 'kitchen' && flags.get('choice.hobb') === 'kitchen'],
      ['the camp is a homestead', p.sys.settlement.step() === 'homestead'],
      ['the Mossling stone is a living farm on the land', mossFarms(p) === 1],
      [`the Heartstone holds 2 (${p.sys.hall.heart().level})`, p.sys.hall.heart().level === 2 && flags.get('heartstone') === 2],
      ['the Custodian said its line for 2', p.said.some((line) => line.startsWith('The Custodian: A kitchen.'))],
    ];
  },
};
