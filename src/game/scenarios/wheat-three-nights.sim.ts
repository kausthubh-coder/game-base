// Wheat on the homestead's land, on the day clock (docs/round-nov29/farming-campaign.md 1.4): it grows on damp
// soil in sun, 200 s a stage, so wheat sown in the morning beside water is ripe by the first night and gives 2 a
// tile. Cut by hand it leaves stubble, which grows back with no seed and gives 1. Night grows nothing: a sleep pays
// only the light it skips. The plot has no stream of its own yet, so the scenario lets water into a ditch on
// either side of the field itself.
import type { Cell, Input } from '../play/inputs.sim.ts';
import type { Fact, Scenario, Start } from '../play/scenario.sim.ts';
import type { Play } from '../play/harness.sim.ts';
import { blockId } from '../../content/blocks.ts';
import { NO_ROOF_TOAST, TOO_EARLY_TOAST } from '../placeables/index.sim.ts';

/** A block of the grant's meadow, counted from its middle. `dy` -1 is the ground. */
const at = (dx: number, dz: number, dy = -1): Cell => ({ place: 'grant.center', dx, dy, dz });

const FIELD: readonly Cell[] = [at(-1, -1), at(0, -1), at(1, -1), at(-1, 0), at(0, 0), at(1, 0)];

/** One evening: water the field and sleep. One use of the can wets three by three, which covers the field. */
const night: readonly Input[] = [
  // The ditch keeps the field damp; the can is the player's habit and does no harm.
  { do: 'wait', until: 'evening' },
  { do: 'take', item: 'watering_can' },
  { do: 'use', at: at(0, -1) },
  { do: 'interact', prompt: 'Sleep' },
];

export const WHEAT_START: Start = { quest: 'ground', give: { hoe: 1, watering_can: 1, wheat_seeds: 6, bed: 1, plank: 3 } };

export const WHEAT_INPUTS: readonly Input[] = [
  // Two blocks east of the field, come to from the south, so the hero faces north and the bed lies north to south.
  { do: 'teleport', to: { place: 'grant.center', dx: 2, dz: 3 } },
  { do: 'walk', to: { place: 'grant.center', dx: 2, dz: 1 }, within: 0.1 },
  // A bed, and a roof over its pillow: two planks beside it and one out over it.
  { do: 'take', item: 'bed' },
  { do: 'use', at: at(3, 1) },
  // Under open sky the bed says why not.
  { do: 'interact', prompt: 'Sleep' },
  { do: 'check', what: 'a bed under open sky asks for a roof', that: (p) => p.game.clock.day === 1 && p.said.at(-1) === NO_ROOF_TOAST },
  { do: 'take', item: 'plank' },
  { do: 'use', at: at(4, 0) },
  { do: 'use', at: at(4, 0, 0) },
  { do: 'use', at: at(4, 0, 1), face: [-1, 0, 0] },
  { do: 'check', what: 'the bed is two blocks long with a plank over its pillow', that: (p) => bedAt(p, 3, 0) && bedAt(p, 3, 1) && !p.world.openSky(Math.floor(center(p).x) + 3, center(p).y + 1, Math.floor(center(p).z)) },
  // In the morning the bed says it is too early.
  { do: 'interact', prompt: 'Sleep' },
  { do: 'check', what: 'a roofed bed in the morning says it is not evening yet', that: (p) => p.game.clock.day === 1 && p.said.at(-1) === TOO_EARLY_TOAST },
  // The field goes in in the morning, so it has the day's light.
  { do: 'take', item: 'hoe' },
  ...FIELD.map((cell): Input => ({ do: 'use', at: cell })),
  { do: 'take', item: 'wheat_seeds' },
  ...FIELD.map((cell): Input => ({ do: 'use', at: cell })),
  { do: 'run', name: 'water comes down a ditch along the field\'s north side and back along its south', run: (p) => {
    const c = center(p);
    for (const dx of [-1, 0, 1]) for (const dz of [-2, 1]) {
      const at = { x: Math.floor(c.x) + dx, y: c.y - 1, z: Math.floor(c.z) + dz };
      p.world.setBlock(at.x, at.y, at.z, blockId('water'));
      // The land reads the column again when it hears of the block, as it does for a player's.
      p.game.events.emit('block.placed', { ...at, id: blockId('water'), by: 'player' });
    }
  } },
  { do: 'wait', seconds: 0.5 },
  { do: 'check', what: 'the field is on the homestead\'s land, damp beside its ditches', that: (p) => FIELD.every((cell) => damp(p, cell)) },
  // The first night of the night quest is the Shut Door's, which keeps the player awake. This game is still on
  // the quest before it, so its nights are plain nights.
  { do: 'check', what: 'the night quest has not begun', that: (p) => !p.game.flags.is('quest.night.started') },
  { do: 'wait', until: 'evening' },
  { do: 'check', what: 'by evening every plant has grown two stages of three', that: (p) => p.sys.crops.all().length === 6 && p.sys.crops.all().every((crop) => crop.state.stage >= 2) },
  ...night,
  { do: 'check', what: 'on the morning of day 2 every plant is ripe: the sleep paid the light left after evening', that: (p) => p.game.clock.day === 2 && p.sys.crops.all().length === 6 && p.sys.crops.all().every((crop) => crop.state.ripe) },
  ...FIELD.map((cell): Input => ({ do: 'hit', at: cell })),
  { do: 'check', what: 'twelve wheat in the bag, and six tiles of stubble left in the ground', that: (p) => p.count('wheat') === 12 && p.sys.crops.all().length === 6 && p.sys.crops.all().every((crop) => crop.state.stage === 0) },
  ...night,
  // Stubble grows back at its own pace: about 800 s of damp sun, more than one day's light.
  { do: 'check', what: 'on the morning of day 3 the stubble is not ripe yet', that: (p) => p.game.clock.day === 3 && p.sys.crops.all().every((crop) => !crop.state.ripe) },
  { do: 'wait', until: 'evening' },
  { do: 'check', what: 'by the evening of day 3 the stubble is ripe', that: (p) => p.sys.crops.all().length === 6 && p.sys.crops.all().every((crop) => crop.state.ripe) },
  ...FIELD.map((cell): Input => ({ do: 'hit', at: cell })),
  ...night,
];

const center = (p: Play): { x: number; y: number; z: number } => p.sys.region.place('grant.center').at;
/** A field cell's column on the land, as the farms system reads it: tilled soil, damp. */
const damp = (p: Play, cell: Cell): boolean => {
  const c = center(p);
  const off = 'place' in cell ? { dx: cell.dx ?? 0, dz: cell.dz ?? 0 } : { dx: cell.x - Math.floor(c.x), dz: cell.z - Math.floor(c.z) };
  const tile = p.sys.farms.tile?.(Math.floor(c.x) + off.dx, Math.floor(c.z) + off.dz);
  return tile?.surface === 'soil' && tile.water === 'damp';
};
const bedAt = (p: Play, dx: number, dz: number): boolean => p.sys.placeables.at(Math.floor(center(p).x) + dx, center(p).y, Math.floor(center(p).z) + dz)?.kind === 'bed';

export function wheatFacts(p: Play): Fact[] {
  return [
    ['it is day 4', p.game.clock.day === 4],
    // Six sown tiles give 2 each; their stubble gives 1 each.
    [`the bag holds 18 wheat (it holds ${p.count('wheat')})`, p.count('wheat') === 18],
    ['the harvest was counted', p.game.flags.get('harvested.wheat') === 18],
    ['the field\'s stubble is still in the ground, growing back', p.sys.crops.all().length === 6 && p.sys.crops.all().every((crop) => crop.state.crop === 'wheat' && !crop.state.ripe)],
    ['three nights were slept', p.heard.filter((event) => event.name === 'slept').length === 3],
    ['the night quest never began, so the Shut Door kept nobody awake', !p.game.flags.is('quest.night.started')],
  ];
}

export const wheatThreeNights: Scenario = {
  name: 'wheat-three-nights',
  about: 'Wheat sown in the morning beside a ditch on the land is ripe by the first night; cut, its stubble grows back by the third evening: 18 wheat over three nights.',
  seed: 11,
  start: WHEAT_START,
  inputs: WHEAT_INPUTS,
  expect: wheatFacts,
};
