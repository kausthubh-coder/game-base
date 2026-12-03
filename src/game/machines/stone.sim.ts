// Stone for the farms (docs/round-nov29/farming-campaign.md 3.2 and 5.4): "any stone block set on a tile" is a
// part, and nothing in act 1 gives a pickaxe. The spade turns up a stone each time it deepens a wet ditch, so a
// player holds one stone by quest 5 and four by quest 8 with the spade they made on the first day.
//
// These two scenarios live here, not in src/game/scenarios, until the coordinator lists them in all.sim.ts.
import { blockId } from '../../content/blocks.ts';
import type { Cell, Input } from '../play/inputs.sim.ts';
import type { Scenario } from '../play/scenario.sim.ts';

const at = (dx: number, dz: number, dy?: number): Cell => ({ place: 'grant.center', dx, dz, dy });

/** A pool at the west end, and a ditch of `length` dug east from it, one block deep. */
function ditch(length: number): Input[] {
  return [
    { do: 'teleport', to: { place: 'grant.center', dz: 2 } },
    { do: 'run', name: 'a pool beside the ditch', run: (p) => {
      const c = p.sys.region.place('grant.center').at;
      const x = Math.floor(c.x) - 1, y = Math.floor(c.y) - 1, z = Math.floor(c.z);
      p.world.setBlock(x, y, z, blockId('water'));
      p.game.events.emit('block.placed', { x, y, z, id: blockId('water'), by: 'world' });
    } },
    { do: 'take', item: 'spade' },
    ...Array.from({ length }, (_, i): Input => ({ do: 'use', at: at(i, 0) })),
    { do: 'wait', seconds: 1 },
  ];
}

/** The spade on the bed of each of the first `count` tiles: the click lands on the water, a block down. */
const deepen = (count: number): Input[] => Array.from({ length: count }, (_, i): Input => ({ do: 'use', at: at(i, 0) }));

export const stoneByQuest5: Scenario = {
  name: 'stone-by-quest-5',
  about: 'At "A kitchen for Hobb", a player with only a spade digs a short ditch from water and deepens one tile of it: one stone in the bag.',
  seed: 5,
  start: { quest: 'kitchen', give: { plank: 2 } },
  inputs: [
    { do: 'check', what: 'no stone in the bag yet', that: (p) => p.count('stone') === 0 },
    { do: 'make', recipe: 'spade' },
    ...ditch(2),
    ...deepen(1),
    { do: 'wait', seconds: 1 },
  ],
  expect: (p) => [
    [`one stone in the bag (${p.count('stone')})`, p.count('stone') === 1],
    ['the deepened ditch still holds water', p.sys.machines.holes().every((h) => h.wet)],
  ],
};

export const stoneByQuest8: Scenario = {
  name: 'stone-by-quest-8',
  about: 'At "Copper in the carrots", a player with only a spade deepens four tiles of a ditch: four stones in the bag.',
  seed: 8,
  start: { quest: 'copper', give: { plank: 2 } },
  inputs: [
    { do: 'check', what: 'no stone in the bag yet', that: (p) => p.count('stone') === 0 },
    { do: 'make', recipe: 'spade' },
    ...ditch(4),
    ...deepen(4),
    { do: 'wait', seconds: 1 },
  ],
  expect: (p) => [
    [`four stones in the bag (${p.count('stone')})`, p.count('stone') === 4],
    ['no pickaxe was needed', p.count('pickaxe') === 0],
  ],
};
