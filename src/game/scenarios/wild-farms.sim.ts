// The three farms that grow from the land's plan (docs/round-nov29/farming-campaign.md 1.9, farming-design.md 4.3,
// 4.5 and 4.7): the fox hedge from the den in the dead garden, the thistle run from the thistlehog's two patches,
// the lamp pond from the pond's reeds. Each is the farm's first build, made on the real homestead by a player's
// clicks, then five game minutes with the lab's first-build hand: it comes by once a minute and picks up 4 goods.
//
// The fox and the thistlehog come to the land calmed from fights 3 and 2. Those fights are played in
// fights-in-the-world; here their flags are set, as the debug door would.
import { FLAG } from '../content/flags.ts';
import { FARM_PLAN } from '../content/region.ts';
import type { FarmId, ItemId } from '../content/ids.ts';
import { FARM_FLAG } from '../farms/flags.sim.ts';
import { landOf } from '../farms/index.sim.ts';
import { facingOf } from '../move.sim.ts';
import { newPlay, type Play } from '../play/harness.sim.ts';
import type { Fact, HeadlessScenario } from '../play/scenario.sim.ts';

const SEED = 21;
/** The grant's ground block is at y 21; the dead garden's at 20. */
const G = 21;
const GARDEN_G = 20;
const RUN = 300;
const HAND_EVERY = 60;
const PICKS = 4;
const away = (p: Play) => p.teleport({ x: 14.5, z: -224.5 });

function click(p: Play, item: ItemId, x: number, y: number, z: number, from: { x: number; z: number }) {
  p.teleport({ x: from.x + 0.5, z: from.z + 0.5 });
  const at = p.game.player.pos;
  p.game.player.facing = facingOf(x + 0.5 - at.x, z + 0.5 - at.z);
  if (!p.take(item)) throw new Error(`no ${item} in the bag`);
  if (!p.use(x, y, z)) throw new Error(`the ${item} would not go at ${x}, ${y}, ${z}`);
}

interface Farm {
  name: string;
  id: FarmId;
  good: ItemId;
  timeOfDay: number;
  give: [ItemId, number][];
  /** Brings the creature onto the land and makes the first build. */
  build(p: Play): void;
  /** Where the hand stands while it waits, out of the farm's way. */
  rest: { x: number; z: number };
}

const [DEN_X, DEN_Z] = FARM_PLAN.den.at;
const [REED_X, REED_Z] = FARM_PLAN.reeds[0];

const FARMS: Farm[] = [
  {
    // 4.5, V1: a hedge within reach of the den. The garden's spring keeps the bed beside it damp, so one berry
    // sown there is the hedge; the lab's V1 digs the ditch that does that job.
    name: 'Fox hedge',
    id: 'seed',
    good: 'carrot_seeds',
    timeOfDay: 0.3,
    give: [['berry', 1]],
    build(p) {
      p.game.flags.set(FLAG.fightWon(3), true);
      click(p, 'berry', DEN_X - 2, GARDEN_G, DEN_Z + 3, { x: DEN_X - 2, z: DEN_Z + 5 });
    },
    rest: { x: DEN_X - 10, z: DEN_Z + 9 },
  },
  {
    // 4.3, V1: both patches grow on the land already; one post beside the path between them.
    name: 'Thistle run',
    id: 'quill',
    good: 'quill',
    timeOfDay: 0.3,
    give: [['post', 1]],
    build(p) {
      p.game.flags.set(FLAG.beastHome('thistlehog'), true);
      const [ex, ez] = FARM_PLAN.thistles.east[0];
      click(p, 'post', ex - 3, G, ez - 1, { x: ex - 3, z: ez + 2 });
    },
    rest: { x: -22.5, z: -236.5 },
  },
  {
    // 4.7, V1, by night: a short dead end dug off the water, a lamp beside its last tile, within reach of the reeds.
    name: 'Lamp pond',
    id: 'pond',
    good: 'frog_slick',
    timeOfDay: 0.8,
    give: [['spade', 1], ['lamp', 1]],
    build(p) {
      // The day-one trench from the pool, as the replay digs it, then a dead end two long south off its tenth tile.
      for (let x = 8; x <= 17; x++) click(p, 'spade', x, G, -229, { x, z: -227 });
      for (const z of [-228, -227]) click(p, 'spade', 12, G, z, { x: 14, z });
      click(p, 'lamp', 13, G, -227, { x: 15, z: -227 });
    },
    rest: { x: REED_X + 2.5, z: REED_Z + 6.5 },
  },
];

/** The hand's visit: it walks over up to 4 of the farm's goods. */
function visit(p: Play, farm: Farm) {
  const b = landOf(p.game)?.board();
  if (!b) return;
  let left = PICKS;
  for (const g of [...b.run.s.goods]) {
    if (left <= 0) break;
    if (g.item !== farm.good && !(farm.id === 'seed' && g.item === 'sunroot_seeds')) continue;
    p.teleport({ x: b.colX(g.at) + 0.5, z: b.colZ(g.at) + 0.5 });
    p.advance(0.1);
    left--;
  }
  p.teleport(farm.rest);
}

const num = (p: Play, flag: string) => Number(p.game.flags.get(flag) ?? 0);

function play(farm: Farm) {
  const p = newPlay({ seed: SEED });
  for (const [item, n] of farm.give) p.sys.inventory.add(item, n);
  away(p);
  p.advance(0.5);
  farm.build(p);
  // The time system keeps the game's clock: the farm's hour is set through it, once the farm is built.
  p.sys.time.setTimeOfDay(farm.timeOfDay);
  p.teleport(farm.rest);
  for (let t = 0; t < RUN; t += HAND_EVERY) {
    p.advance(HAND_EVERY);
    visit(p, farm);
  }
  const found = p.sys.farms.found?.().find((f) => f.id === farm.id);
  return { p, found, made: num(p, FARM_FLAG.made(farm.id)), got: num(p, FARM_FLAG.got(farm.id)) };
}

export const wildFarms: HeadlessScenario = {
  name: 'wild-farms',
  about: 'The fox hedge, the thistle run and the lamp pond start from the den, thistles and reeds of the land’s plan, and each first build counts.',
  seed: SEED,
  headless: true,
  inputs: FARMS.map((farm) => ({
    name: `${farm.name} V1`,
    run() {
      const { p, found, made, got } = play(farm);
      console.log(
        `wild-farms  ${farm.name} V1: ${got} got (${made} earned) in ${RUN / 60} min, ${found ? `living, ${found.pips} pips` : 'not living'}`,
      );
      const facts: Fact[] = [
        [`the ${farm.name.toLowerCase()} makes earned ${farm.good}`, made > 0],
        [`the hand gets ${farm.good}`, got > 0],
        [`the ${farm.name.toLowerCase()} is a living farm`, !!found?.living],
      ];
      return { steps: p.steps, state: landOf(p.game)?.save() ?? null, facts };
    },
  })),
};
