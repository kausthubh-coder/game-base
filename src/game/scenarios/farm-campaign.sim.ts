// The campaign's farms on the land (docs/round-nov29/farming-campaign.md 5.4): each build made on the real
// homestead by the calls a player's tools make, a spade click, a stone or a chest set down, then five game
// minutes with the lab's standard hand (farming-lab/hand.sim.ts): it comes by once a minute and picks up 4 goods
// for a first build, 2 for a second and none for a third. Each build is a new game, so they are counted alike.
//
// The Mossling stones are built here. The other ten farms are not yet: their creatures come calmed from fights,
// their crops from S5, and their parts (roof panel, floodgate, water clock, job post, big chest) from S4.
import { FARM_PLAN } from '../content/region.ts';
import { FARM_FLAG } from '../farms/flags.sim.ts';
import { landOf } from '../farms/index.sim.ts';
import { facingOf } from '../move.sim.ts';
import { newPlay, type Play } from '../play/harness.sim.ts';
import type { Fact, HeadlessScenario } from '../play/scenario.sim.ts';

const SEED = 21;
/** The ground block's y on the homestead: a dug column is a hole at 21, a part stands at 22. */
const G = 21;
/** The land settles before the build, as it has long before a player reaches the pond. */
const SETTLE = 30;
const RUN = 300;
const HAND_EVERY = 60;
/** The day-one trench, as the replay digs it. */
const TRENCH = { x0: 8, x1: 17, z: -229 };
/** Where the Mossling stones are: the shade of the lesson stone's oak, north of the trench. */
const AREA = { x0: 7, x1: 15, z0: -235, z1: -229 };

type Build = 'V1' | 'V2' | 'V3';
const PICKS: Record<Build, number> = { V1: 4, V2: 2, V3: 0 };

/** Turns to face the column, as the hero does to click it. */
function face(p: Play, x: number, z: number) {
  const at = p.game.player.pos;
  p.game.player.facing = facingOf(x + 0.5 - at.x, z + 0.5 - at.z);
}
function click(p: Play, item: Parameters<Play['take']>[0], x: number, y: number, z: number, from: { x: number; z: number }) {
  p.teleport({ x: from.x + 0.5, z: from.z + 0.5 });
  face(p, x, z);
  if (!p.take(item)) throw new Error(`no ${item} in the bag`);
  if (!p.use(x, y, z)) throw new Error(`the ${item} would not go at ${x}, ${y}, ${z}`);
}
/** A spade click on the ground at x, z, from two blocks south. */
const dig = (p: Play, x: number, z: number) => click(p, 'spade', x, G, z, { x, z: z + 2 });
/**
 * A collector chest on the ground at x, z whose mouth is the column `mouth`: the hero stands on the mouth and
 * faces the chest, and a part set down turns its front to the hero.
 */
const chest = (p: Play, x: number, z: number, mouth: { x: number; z: number }) => click(p, 'collector_chest', x, G, z, mouth);
const away = (p: Play) => p.teleport({ x: 14.5, z: -224.5 });

/** A stone set flush: the column dug, and a stone laid in the hole. */
function flushStone(p: Play, x: number, z: number) {
  dig(p, x, z);
  click(p, 'stone', x, G - 1, z, { x, z: z + 2 });
}

/**
 * Each build adds to the one before, as a player's would. A Mossling works a stone only when no other works on it
 * or the eight tiles round it, so each new stone stands two tiles from the rest.
 */
function build(p: Play, tier: Build) {
  const [sx, sz] = FARM_PLAN.lesson.stone;
  // V1, the lesson: two digs join the trench to the dry stone under the oak. They dampen the oak's stone at
  // 11, -231 too, which touches the lesson stone, so the two share one Mossling.
  for (const [x, z] of FARM_PLAN.lesson.dig) dig(p, x, z);
  if (tier === 'V1') return;
  // V2: a chest at the mouth of each of the pair, and one more dig off the trench to the oak's stone at 13, -231,
  // two tiles east, with its own chest. Two Mosslings, and each tuft is taken as it is shed.
  chest(p, sx + 1, sz, { x: sx, z: sz });
  chest(p, 11, -230, { x: 11, z: -231 });
  dig(p, 13, -230);
  chest(p, 13, -232, { x: 13, z: -231 });
  if (tier === 'V2') return;
  // V3: two stones set flush deeper in the oak's shade, two apart, then a ditch north along x 9 between them.
  // The ditch dampens the oak's stone at 8, -231 as well. Each of the three gets its chest.
  flushStone(p, 8, -234);
  flushStone(p, 10, -234);
  for (const z of [-234, -233, -232, -231, -230]) dig(p, 9, z);
  chest(p, 7, -234, { x: 8, z: -234 });
  chest(p, 11, -234, { x: 10, z: -234 });
  chest(p, 8, -230, { x: 8, z: -231 });
}

/** The hand's visit: it walks over up to `picks` of the farm's tufts. */
function visit(p: Play, picks: number) {
  const b = landOf(p.game)?.board();
  if (!b) return;
  let left = picks;
  for (const g of [...b.run.s.goods]) {
    if (left <= 0) break;
    const x = b.colX(g.at), z = b.colZ(g.at);
    if (g.item !== 'moss_fiber' || x < AREA.x0 || x > AREA.x1 || z < AREA.z0 || z > AREA.z1) continue;
    p.teleport({ x: x + 0.5, z: z + 0.5 });
    p.advance(0.1);
    left--;
  }
  away(p);
}

const got = (p: Play) => Number(p.game.flags.get(FARM_FLAG.got('moss')) ?? 0);

export interface CampaignRow {
  farm: string;
  build: Build;
  got: number;
  made: number;
  pips: number;
  handsFree: boolean;
  saveBytes: number;
}

/** One build of the Mossling stones, played five minutes. */
export function playMossBuild(tier: Build): { row: CampaignRow; play: Play } {
  const p = newPlay({ seed: SEED });
  p.game.clock.timeOfDay = 0.3;
  for (const [item, n] of [['spade', 1], ['stone', 2], ['collector_chest', 6]] as const) p.sys.inventory.add(item, n);
  away(p);
  p.advance(0.5);
  for (let x = TRENCH.x0; x <= TRENCH.x1; x++) dig(p, x, TRENCH.z);
  away(p);
  p.advance(SETTLE);
  build(p, tier);
  away(p);
  const before = got(p), made = Number(p.game.flags.get(FARM_FLAG.made('moss')) ?? 0);
  for (let t = 0; t < RUN; t += HAND_EVERY) {
    p.advance(HAND_EVERY);
    if (PICKS[tier] > 0) visit(p, PICKS[tier]);
  }
  const best = p.sys.farms.found?.().find((f) => f.id === 'moss');
  const save = p.save();
  const saveBytes = JSON.stringify((save.game as unknown as { systems: Record<string, unknown> }).systems.farms).length;
  return {
    play: p,
    row: {
      farm: 'moss',
      build: tier,
      got: got(p) - before,
      made: Number(p.game.flags.get(FARM_FLAG.made('moss')) ?? 0) - made,
      pips: best?.pips ?? 0,
      handsFree: best?.handsFree ?? false,
      saveBytes,
    },
  };
}

const rows: CampaignRow[] = [];
const BUILDS: Build[] = ['V1', 'V2', 'V3'];

export const farmCampaign: HeadlessScenario = {
  name: 'farm-campaign',
  about: 'Each farm’s three builds on the land by a player’s clicks; each beats the one before by 1.5 times.',
  seed: SEED,
  headless: true,
  inputs: BUILDS.map((tier, k) => ({
    name: `Mossling stones ${tier}`,
    run() {
      if (k === 0) rows.length = 0;
      const { row, play } = playMossBuild(tier);
      rows.push(row);
      console.log(
        `farm-campaign  moss ${tier}: ${row.got} got (${row.made} made) in ${RUN / 60} min, ${row.pips} pips${row.handsFree ? ', hands-free' : ''}, farms save ${(row.saveBytes / 1024).toFixed(1)} KB`,
      );
      const before = rows[k - 1];
      const facts: Fact[] = [['the build gets moss', row.got > 0]];
      if (before) facts.push([`${tier} gets at least 1.5 times ${before.build} (${row.got} against ${before.got})`, row.got >= before.got * 1.5]);
      if (tier === 'V3') {
        facts.push(['the farms save at the third build is under 60 KB', row.saveBytes < 60 * 1024]);
        console.log('farm-campaign  not built on the land yet: field, quill, copper, seed, spring, pond, bee, dust, rope, plough');
      }
      return { steps: play.steps, state: landOf(play.game)?.save() ?? null, facts };
    },
  })),
};
