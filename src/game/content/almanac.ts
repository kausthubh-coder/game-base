// The Almanac's pages, as data. Each page has facts in two columns: what the thing needs and what it gives.
// The engine in src/game/almanac turns this into the book, and adding a page is adding an entry.
//
// A fact is learned in one of three ways:
//   1. `on`: an event arrives whose fields match `where`.
//   2. A flag named `fact.<page>.<fact>` becomes true. Dialogue teaches people's facts this way.
//   3. Another system calls `almanac.learn(page, fact)`. The creatures engine does, from the `watch`
//      entries in content/creatures.ts.

import type { EventName } from '../api.sim.ts';
import type { ItemId } from './ids.ts';

export interface AlmanacTrigger {
  event: EventName;
  /**
   * Fields the event must carry. A value matches when it is equal, or when it is one part of an id such
   * as `pet:leaftail:1`. `crop` on an event that has no crop field is looked up from the soil block, and
   * `pet` also matches the kind of the pet with that id.
   */
  where?: Record<string, string | number>;
}

export interface AlmanacFactDef {
  id: string;
  column: 'needs' | 'gives';
  text: string;
  on?: AlmanacTrigger[];
}

export interface AlmanacPageDef {
  id: string;
  title: string;
  /** A sprite, portrait or icon name. */
  picture: string;
  kind: 'creature' | 'pet' | 'crop' | 'person' | 'place';
  facts: AlmanacFactDef[];
  /** Events that put the page in the book with its facts still hidden. Learning a fact does that too. */
  meetOn?: AlmanacTrigger[];
}

/**
 * The player has the book once this flag is set or this item is in the bag. Watching a creature teaches
 * nothing before that, so the first lesson waits for Tamsin. Flags, events and `learn` calls always teach.
 */
export const ALMANAC_BOOK: { flag: string; item: ItemId } = { flag: 'has.almanac', item: 'almanac' };

/** A person's page: met when a conversation with them starts, taught by the flags the dialogue sets. */
const person = (id: string, title: string, needs: string, gives: string): AlmanacPageDef => ({
  id,
  title,
  picture: id,
  kind: 'person',
  meetOn: [{ event: 'talk.started', where: { npc: id } }],
  facts: [
    { id: 'needs', column: 'needs', text: needs },
    { id: 'gives', column: 'gives', text: gives },
  ],
});

export const ALMANAC: readonly AlmanacPageDef[] = [
  // The field book's creature pages (handbook chapter 30). Watching a farm's creatures teaches what they come to
  // and what they fear, a good dropped in sight teaches what they give, and a farm that runs proves the rule.
  {
    id: 'mossling',
    title: 'Mossling',
    picture: 'mossling',
    kind: 'creature',
    facts: [
      { id: 'comes', column: 'needs', text: 'Comes to: stone that is damp and out of the light.' },
      { id: 'fears', column: 'needs', text: 'Fears: sun on its stone, and a stone gone dry.' },
      { id: 'gives', column: 'gives', text: 'Gives: a tuft of moss fiber after each rest.' },
      { id: 'proved', column: 'gives', text: 'Proved: a sudden sound makes a rested one shed at once.' },
    ],
  },
  {
    id: 'burrower',
    title: 'Burrower',
    picture: 'burrower',
    kind: 'creature',
    facts: [
      { id: 'comes', column: 'needs', text: 'Comes to: a carrot it can smell, coming up on dark soil.' },
      { id: 'fears', column: 'needs', text: 'Fears: light. Stone and water stop its tunnel.' },
      { id: 'gives', column: 'gives', text: 'Gives: copper where it comes up.' },
      { id: 'proved', column: 'gives', text: 'Proved: ringed in stone, it works round the carrot again and again.' },
    ],
  },
  {
    id: 'gearling',
    title: 'Gearling',
    picture: 'gearling',
    kind: 'creature',
    facts: [
      { id: 'comes', column: 'needs', text: 'Comes to: the sound of a turning waterwheel.' },
      { id: 'fears', column: 'needs', text: 'Fears: nothing. Fences turn it.' },
      { id: 'gives', column: 'gives', text: 'Gives: a gear spring when it drops onto stone, wound.' },
      { id: 'proved', column: 'gives', text: 'Proved: rolling winds it. A short loop makes nothing.' },
    ],
  },
  {
    id: 'frog',
    title: 'Frog',
    picture: 'frog',
    kind: 'creature',
    facts: [
      { id: 'comes', column: 'needs', text: 'Comes to: the still end of a ditch.' },
      { id: 'fears', column: 'needs', text: 'Fears: water running past its end.' },
      { id: 'gives', column: 'gives', text: 'Gives: frog slick for each lanternfly it eats.' },
      { id: 'proved', column: 'gives', text: 'Proved: it snaps any lanternfly that passes close.' },
    ],
  },
  {
    id: 'bee',
    title: 'Bee',
    picture: 'bee',
    kind: 'creature',
    facts: [
      { id: 'comes', column: 'needs', text: 'Comes to: a box with three flowers near it.' },
      { id: 'fears', column: 'needs', text: 'Fears: night, and a loud sound.' },
      { id: 'gives', column: 'gives', text: 'Gives: honey and wax, a comb every third trip.' },
      { id: 'proved', column: 'gives', text: 'Proved: a crop beside the flowers they visit grows faster.' },
    ],
  },
  {
    id: 'thistlehog',
    title: 'Thistlehog',
    picture: 'thistlehog-calmed',
    kind: 'creature',
    facts: [
      { id: 'comes', column: 'needs', text: 'Comes to: thistles to graze, and any post on its way.' },
      { id: 'fears', column: 'needs', text: 'Fears: a sudden noise. It bolts in a straight line.' },
      { id: 'gives', column: 'gives', text: 'Gives: a quill at each post it scratches.' },
      { id: 'proved', column: 'gives', text: 'Proved: bolting, it drops a quill at every post it brushes.' },
    ],
  },
  {
    id: 'rootsnare',
    title: 'Rootsnare',
    picture: 'rootsnare-calmed',
    kind: 'creature',
    facts: [
      { id: 'comes', column: 'needs', text: 'Comes to: sunlight, and sleeps in it.' },
      { id: 'fears', column: 'needs', text: 'Fears: nothing while it sleeps. Awake, it grabs what lies near.' },
      { id: 'gives', column: 'gives', text: 'Gives: vine rope, a length for each it grew.' },
      { id: 'proved', column: 'gives', text: 'Proved: it grows vine while it sleeps in sunlight, and lets go when it wakes.' },
    ],
  },
  {
    id: 'bramble',
    title: 'Bramble',
    picture: 'boar-calmed',
    kind: 'creature',
    facts: [
      { id: 'comes', column: 'needs', text: 'Comes to: Wren, and the strip she walks him.' },
      { id: 'fears', column: 'needs', text: 'Fears: nothing that has not hurt him.' },
      { id: 'gives', column: 'gives', text: 'Gives: churned ground, old brass and tusk tips.' },
      { id: 'proved', column: 'gives', text: 'Proved: fresh ground wears his tusks.' },
    ],
  },
  {
    id: 'leaftail',
    title: 'Leaftail',
    picture: 'pet',
    kind: 'pet',
    meetOn: [
      { event: 'pet.startled', where: { pet: 'leaftail' } },
      { event: 'pet.fed', where: { pet: 'leaftail' } },
    ],
    facts: [
      { id: 'needs', column: 'needs', text: 'Berries, and a slow step', on: [{ event: 'pet.fed', where: { pet: 'leaftail' } }] },
      { id: 'gives', column: 'gives', text: 'Its company, and seeds it digs up for you', on: [{ event: 'pet.bonded', where: { pet: 'leaftail' } }] },
    ],
  },
  {
    id: 'wheat',
    title: 'Wheat',
    picture: 'wheat',
    kind: 'crop',
    meetOn: [{ event: 'crop.planted', where: { crop: 'wheat' } }],
    facts: [
      { id: 'needs', column: 'needs', text: 'Tilled soil, kept wet', on: [{ event: 'crop.watered', where: { crop: 'wheat' } }] },
      { id: 'time', column: 'needs', text: 'Time: four stages in wet soil', on: [{ event: 'crop.grew', where: { crop: 'wheat' } }] },
      { id: 'gives', column: 'gives', text: 'Two wheat when ripe, and sometimes a seed', on: [{ event: 'crop.harvested', where: { crop: 'wheat' } }] },
    ],
  },
  {
    id: 'lanternfly',
    title: 'Lanternfly',
    picture: 'lanternfly-world',
    kind: 'creature',
    facts: [
      { id: 'comes', column: 'needs', text: 'Comes to: the nearest lit lamp, at night.' },
      { id: 'fears', column: 'needs', text: 'Fears: nothing. A frog eats it.' },
      { id: 'gives', column: 'gives', text: 'Gives: glow dust under each lamp it circles.' },
      { id: 'proved', column: 'gives', text: 'Proved: every lamp takes a share of the flies.' },
    ],
  },
  person('tamsin', 'Tamsin', 'To see one plot kept', 'The Almanac, an axe and dry advice'),
  person('maren', 'Queen Maren', 'Bread for the winter', 'Thanks, and one good meal'),
  person('gus', 'Gus', 'Rain', 'A hoe, a watering can and wheat seeds'),
  person('wren', 'Keeper Wren', 'Every pet fed', 'A kind word, to your pet first'),
];
