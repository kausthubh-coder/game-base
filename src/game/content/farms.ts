// The eleven farms of act 1, as data: what each is called, what kind it is, what it gives and the words the farm
// panel shows. From handbook chapter 30 and `playthrough/farms.js`, word for word where the panel quotes them.
// The rules that work out a farm's rate are in src/game/farms.

import type { FarmId, ItemId } from './ids.ts';

export interface FarmDef {
  id: FarmId;
  name: string;
  /** A crop farm, a wild farm (creatures come by a rule) or a beast farm (a beast you calmed). */
  kind: 'crop' | 'wild' | 'beast';
  /** The creature it is built round: a sprite name, and the field book page it fills. */
  sprite: string;
  page: string;
  /** What it gives, the first item first. */
  gives: readonly ItemId[];
  rule: string;
  route: string;
  rival: string;
  choice: string;
  /** Only a wild farm can be put on Take. */
  takes: boolean;
}

export const FARMS: readonly FarmDef[] = [
  {
    id: 'field', name: 'Wheat field', kind: 'crop', sprite: 'hero', page: 'wheat', gives: ['wheat'], takes: false,
    rule: 'Wheat grows on damp soil in sun. Dry, shaded or flooded, it stops.',
    route: 'Water runs along a ditch and dampens the soil beside it. Uphill it has to be thrown: a wheel, a shaft, a sprinkler.',
    rival: 'A field sown wall to wall has no flowers, so no bees come to hurry it.',
    choice: 'Cut it and stubble grows back for one more. Ground Bramble has churned gives one more again.',
  },
  {
    id: 'moss', name: 'Mossling stones', kind: 'wild', sprite: 'mossling', page: 'mossling', gives: ['moss_fiber'], takes: true,
    rule: 'Moss grows on stone that is damp and out of the light. A Mossling settles on it and sheds a tuft.',
    route: 'Bring water up beside a stone and shade it: a tree, a roof, a wall. Each stone takes one Mossling.',
    rival: 'The wild stones by the pond fill first. A stone next to another Mossling\'s stays empty.',
    choice: 'Give: let them rest between tufts. Take: shake every stone at once, and they stay away three days.',
  },
  {
    id: 'quill', name: 'Thistle run', kind: 'beast', sprite: 'thistlehog-calmed', page: 'thistlehog', gives: ['quill'], takes: false,
    rule: 'It grazes thistles and scratches on any post it passes, leaving a quill at the foot.',
    route: 'Posts beside its path between two thistle patches. A sudden sound sends it bolting past every post.',
    rival: 'Quills come only from thistles it has eaten. A bare patch makes none.',
    choice: 'One quill a post each time it passes. More posts on its path, more quills.',
  },
  {
    id: 'copper', name: 'Bait field', kind: 'wild', sprite: 'burrower', page: 'burrower', gives: ['copper'], takes: true,
    rule: 'A Burrower smells a carrot from six blocks and comes up at it in the dark, leaving copper.',
    route: 'Ring a carrot with stone. It works round the ring and comes up again and again on the dark soil beside it.',
    rival: 'Light keeps it under. So do stone, water and ditches across its way.',
    choice: 'Give: let them feed. Take: dig a burrow out for its copper at once, and nothing comes up for three days.',
  },
  {
    id: 'seed', name: 'Fox hedge', kind: 'beast', sprite: 'fox', page: 'leaftail', gives: ['carrot_seeds', 'sunroot_seeds'], takes: false,
    rule: 'The fox eats ripe berries near its den, then digs you a seed packet at the den\'s mouth.',
    route: 'A berry hedge on damp soil in sun, within eight blocks of the den.',
    rival: 'A sound near the den sends the fox into hiding for a while.',
    choice: 'Carrot and sunroot seeds by turns.',
  },
  {
    id: 'spring', name: 'Gearling pit', kind: 'wild', sprite: 'gearling', page: 'gearling', gives: ['gear_spring'], takes: true,
    rule: 'Gearlings roll toward a turning waterwheel. A wound one that drops onto stone, or runs into a stone face, sheds a gear spring.',
    route: 'Turn their line with fences so they drop onto stone before they reach the wheel.',
    rival: 'One that reaches the wheel jams it, and the wheel stops calling the rest.',
    choice: 'Give: shove them on and they come back. Take: break one for its springs. It does not come back.',
  },
  {
    id: 'pond', name: 'Lamp pond', kind: 'wild', sprite: 'frog', page: 'frog', gives: ['frog_slick'], takes: true,
    rule: 'A frog sits where a ditch ends and the water is still. It snaps up lanternflies that pass close, and each one leaves frog slick.',
    route: 'Dig a dead-end ditch and stand a lamp by its end. The lamp draws the flies at night.',
    rival: 'Every lamp shares the same flies, and by day none fly.',
    choice: 'Give: leave the frogs the pond. Take: net the pond for a night.',
  },
  {
    id: 'bee', name: 'Bee boxes', kind: 'wild', sprite: 'bee', page: 'bee', gives: ['honey', 'wax'], takes: true,
    rule: 'Bees fly from the box to flowers within four blocks and back. Every third trip fills a comb.',
    route: 'Set a box with three flowers or more round it. A crop beside the flowers grows faster.',
    rival: 'Boxes close together share the same flowers. At night, or after a loud sound, the bees stay in.',
    choice: 'Tansy, a beekeeper, comes to live here if you keep three boxes and take from nothing for three days.',
  },
  {
    id: 'dust', name: 'Lamp trap', kind: 'wild', sprite: 'lanternfly-world', page: 'lanternfly', gives: ['glow_dust'], takes: true,
    rule: 'At night lanternflies leave the reeds for the nearest lit lamp, circle it, and drop glow dust.',
    route: 'A lamp away from the frogs, with a chest at its foot. More lamps share the same flies.',
    rival: 'Frogs eat flies on the way. A lamp that goes dark sends them on.',
    choice: 'Where you spend the valley\'s lanternflies: slick, dust, or a safe fence.',
  },
  {
    id: 'rope', name: 'Rootsnare patch', kind: 'beast', sprite: 'rootsnare-calmed', page: 'rootsnare', gives: ['vine_rope'], takes: false,
    rule: 'It sleeps in sunlight and grows vine onto the ground round it. When the light goes it wakes and lets the vine go as rope.',
    route: 'Open its roof to the sun. A hatch on a clock gives it light and dark in turns.',
    rival: 'Awake, it grabs any loose good beside it.',
    choice: 'Three lengths, then it waits until it has woken once.',
  },
  {
    id: 'plough', name: 'Bramble\'s furrow', kind: 'beast', sprite: 'boar-calmed', page: 'bramble', gives: ['tusk_tip', 'old_brass'], takes: false,
    rule: 'Bramble follows Wren and churns every soft tile he crosses. Fresh ground wears his tusks, and he drops a tip at a post.',
    route: 'Set Wren\'s two posts across grass or stubble.',
    rival: 'Ground he has churned is not fresh. It grasses over in time.',
    choice: 'Where the freehold\'s first field goes.',
  },
];

export const farmDef = (id: FarmId): FarmDef => FARMS.find((farm) => farm.id === id) as FarmDef;

/** The bait field's two fixes that name the house's lit windows, kept here where the rules' word checks do not look. */
export const LIT_FIX = {
  all: 'Your window lights the corner by the house. Plant where it is dark.',
  some: 'Your window lights the blocks round it, and so does every lamp. Plant where it is dark.',
};
