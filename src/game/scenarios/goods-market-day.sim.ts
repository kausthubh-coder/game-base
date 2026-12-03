// Market day on the green: the Mossling stone at home with a chest at each stone's mouth, so it works with no hand
// through six nights, and on the seventh morning the green posts a rush order for twice its daily rate by
// nightfall. The hero sells honey at twice the usual cap and meets the order with the moss the chests gathered.
import { RUSH } from '../content/goods.ts';
import type { Play } from '../play/harness.sim.ts';
import type { Scenario } from '../play/scenario.sim.ts';
import { lessonChests, mossLiving } from './settlement-kitchen.sim.ts';

/** The moss in the stone's chests, emptied into the bag as the hero would each morning. */
function emptyChests(p: Play): void {
  const store = p.sys.machines.store;
  for (const chest of store?.chests() ?? []) {
    const n = store!.count(chest.id, 'moss_fiber');
    if (n > 0) p.sys.inventory.add('moss_fiber', store!.take(chest.id, 'moss_fiber', n));
  }
}
const sleepTo = (day: number) => ({
  do: 'run', name: `sleep to day ${day}, emptying the chests each morning`,
  run: (p: Play) => {
    while (p.game.clock.day < day) {
      p.sys.time.sleep();
      p.advance(1.1);
      emptyChests(p);
    }
  },
}) as const;

/** Goods a game day of the land's best Mossling stone. */
const mossDaily = (p: Play): number =>
  Math.max(0, ...(p.sys.farms.found?.() ?? []).filter((f) => f.id === 'moss' && f.living).map((f) => f.perMinute * (p.sys.time.dayLength / 60)));
let askedFor = -1;

export const goodsMarketDay: Scenario = {
  name: 'goods-market-day',
  about: 'With the Mossling stone at home working into its chests, the seventh morning is market day: the green takes twice the honey and posts a rush order for twice the stone\'s daily rate, met for coin and sunroot seeds.',
  seed: 43,
  start: { quest: 'count', give: { honey: 30 } },
  inputs: [
    { do: 'teleport', to: { x: 14.5, z: -222.5 } },
    { do: 'run', name: 'the Mossling stone, and a chest at each stone\'s mouth', run: (p) => { mossLiving(p); lessonChests(p); } },
    // A minute or two with the chests: its goods reach them with no hand, so a night's sleep pays it.
    { do: 'wait', seconds: 180, until: (p) => (p.sys.farms.found?.() ?? []).some((f) => f.id === 'moss' && f.handsFree) },
    { do: 'check', what: 'the stone is a living, hands-free farm', that: (p) => (p.sys.farms.found?.() ?? []).some((f) => f.id === 'moss' && f.living && f.handsFree) },
    sleepTo(6),
    { do: 'check', what: 'no rush order on an ordinary day', that: (p) => p.sys.goods.rush() === null && !p.sys.goods.marketDay() },
    sleepTo(7),
    { do: 'wait', seconds: 2 },
    { do: 'run', name: 'what the order should ask for', run: (p) => { askedFor = Math.max(RUSH.least, Math.round(mossDaily(p) * RUSH.times)); } },
    { do: 'check', what: 'market day, and the rush order is posted', that: (p) => p.sys.goods.marketDay() && p.sys.goods.rush()?.item === 'moss_fiber' && p.said.some((s) => s.startsWith('Market day. A rush order')) },
    { do: 'run', name: 'the chests\' moss, and what the hero holds back to make up the order', run: (p) => { emptyChests(p); const short = (p.sys.goods.rush()?.count ?? 0) - p.count('moss_fiber'); if (short > 0) p.sys.inventory.add('moss_fiber', short); } },
    { do: 'teleport', to: { place: 'town.market', dx: 2.5 } },
    { do: 'wait', seconds: 5, until: (p) => !p.sys.talk.active || (p.talkThrough(), false) },
    { do: 'interact', prompt: 'Sell on the market green' },
    { do: 'run', name: 'sell honey', run: (p) => { if (p.sys.goods.sell('market', 'honey', 30) !== 20) throw new Error('market day did not take twenty'); } },
    { do: 'run', name: 'meet the rush order', run: (p) => { if (!p.sys.goods.meetRush()) throw new Error('the rush order was not met'); } },
  ],
  expect(p) {
    const rush = p.sys.goods.rush();
    return [
      ['the order is met', rush?.met === true],
      [`it asked for twice the stone's daily rate (${rush?.count} for ${askedFor})`, rush?.count === askedFor],
      ['the gift nobody else gives', p.count('sunroot_seeds') === RUSH.gift.count],
      ['paid for twenty honey and the order', p.sys.goods.coin() === 20 * 8 + RUSH.coin],
    ];
  },
};
