import { expect, test } from 'bun:test';
import { newPlay } from '../play/harness.sim.ts';
import type { Game } from '../api.sim.ts';
import { FLAG } from '../content/flags.ts';
import { CHOICES, QUEST_IDS } from '../content/ids.ts';
import { QUESTS, satisfy, waitsFor, type Condition, type QuestDef } from '../content/quests.ts';
import { GROUND, PLACES, stage } from '../story/fakes.ts';
import { apply, holds } from './rules.sim.ts';
import type { Land, LandGood, LandTile } from './land.sim.ts';
import { FARM_PLAN } from '../content/region.ts';

// ------------------------------------------------------------------------------------------ act 1's quests

test('the 21 quests are the ids of ids.ts, in order, each started by the one before, and the vaults in any order', () => {
  expect(QUESTS.map((quest) => quest.id)).toEqual([...QUEST_IDS]);
  expect(QUESTS[0].starts).toBe('new game');
  // The three vaults all open with the quest of the stone; what each teaches opens its quest at home.
  const waits: Partial<Record<string, readonly string[]>> = { pump: ['echo'], gallery: ['echo'], seeds: ['echo'], uphill: ['pump'], lights: ['gallery'], itself: ['seeds', 'uphill', 'lights'] };
  QUESTS.slice(1).forEach((quest, i) => expect(waitsFor(quest) as readonly string[], quest.id).toEqual(waits[quest.id] ?? [QUESTS[i].id]));
  // Each waits only for quests before it, so skipTo can pass over them in order.
  QUESTS.forEach((quest, i) => {
    for (const id of waitsFor(quest)) expect(QUESTS.findIndex((q) => q.id === id), `${quest.id} waits for ${id}`).toBeLessThan(i);
  });
  expect(QUESTS.map((quest) => quest.chapter)).toEqual([1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 5, 5]);
  expect(QUESTS.find((quest) => quest.id === 'night')!.steps.map((step) => step.id)).toEqual(['bed', 'door', 'mark', 'key', 'calm', 'heart', 'sleep', 'tamsin']);
});

test('every step has a kind, an id of its own in its quest, and a condition a flag can make hold', () => {
  for (const quest of QUESTS) {
    expect(new Set(quest.steps.map((step) => step.id)).size, quest.id).toBe(quest.steps.length);
    for (const step of quest.steps) {
      expect(step.kind, `${quest.id}.${step.id}`).toBeDefined();
      expect(step.text.length, `${quest.id}.${step.id}`).toBeGreaterThan(0);
      expect(satisfy(step.done).length, `${quest.id}.${step.id}`).toBeGreaterThan(0);
    }
  }
});

test('the quests name each of the 38 scenes once and each of the 12 fights', () => {
  const scenes = QUESTS.flatMap((quest) => quest.steps.flatMap((step) => (step.scene ? [step.scene] : [])));
  expect([...scenes].sort((a, b) => a - b) as number[]).toEqual(Array.from({ length: 38 }, (_, i) => i + 1));
  const fights = new Set(QUESTS.flatMap((quest) => quest.steps.flatMap((step) => (step.fight ? [step.fight] : []))));
  expect([...fights].sort((a, b) => a - b) as number[]).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
});

test('a scene step waits for scene.<n>, a fight for fight.<n>.won, a choice for each of its choice flags', () => {
  const steps = QUESTS.flatMap((quest) => quest.steps.map((step) => ({ quest: quest.id, ...step })));
  const step = (quest: string, id: string) => steps.find((one) => one.quest === quest && one.id === id)!;
  expect(step('grantday', 'wake').done).toEqual({ flag: FLAG.scene(1) });
  // The scene that follows a fight is part of its step.
  expect(step('kitchen', 'thistlehog').done).toEqual({ all: [{ flag: FLAG.fightWon(2) }, { flag: FLAG.scene(19) }] });
  expect(step('greywood', 'boar').done).toEqual({ all: [{ flag: FLAG.fightDenied(4) }, { flag: FLAG.scene(21) }] });
  expect(step('count', 'lynx').done).toEqual({ flag: FLAG.fightWon(5) });
  expect(step('kitchen', 'rooms').done).toEqual({ all: [{ flag: 'choice.hobb' }, { flag: 'choice.dax' }] });
  expect(step('stag', 'overgrowth').done).toEqual({ flag: 'fight.12.phase', atLeast: 2 });
  expect(step('ground', 'ditch').done).toEqual({ flag: 'farm.soil.earned', atLeast: 1 });
  // skipTo picks each choice's first value.
  expect(satisfy(step('grantday', 'rack').done)).toEqual([{ flag: 'choice.weapon', value: CHOICES.weapon[0] }]);
});

test('a new game plays to the end of the act, a step at a time, by the flags each step asks for', () => {
  const s = stage({ story: false });
  s.run(0.05);
  const quests = s.game.systems.quests;
  expect(quests.tracked()!.id).toBe('grantday');
  let steps = 0;
  for (let guard = 0; quests.tracked() && guard < 200; guard++) {
    const quest = QUESTS.find((def) => def.id === quests.tracked()!.id)!;
    const open = quest.steps.find((step) => step.id === s.game.flags.get(`quest.${quest.id}.step`))!;
    for (const effect of satisfy(open.done)) apply(s.game, effect);
    s.run(0.05);
    steps++;
  }
  expect(quests.all().every((quest) => quest.state === 'done')).toBe(true);
  expect(steps).toBe(QUESTS.reduce((sum, quest) => sum + quest.steps.length, 0));
  expect(s.events('quest.completed').map((event) => (event as { quest: string }).quest)).toEqual([...QUEST_IDS]);
});

test('skipTo works for every quest and can be called twice, and passing a quest leaves its flags and gifts', () => {
  for (const def of QUESTS) {
    const s = stage({ story: false });
    s.run(0.05);
    s.game.systems.quests.skipTo(def.id);
    s.game.systems.quests.skipTo(def.id);
    const tracked = s.game.systems.quests.tracked()!;
    expect(tracked.id).toBe(def.id);
    expect(holds(s.game, { quest: def.id, step: def.steps[0].id })).toBe(true);
    const at = QUESTS.indexOf(def);
    // Every step of every quest passed over holds, and none of the quest skipped to.
    for (const passed of QUESTS.slice(0, at)) for (const step of passed.steps) if (step.kind !== 'sleep') expect(holds(s.game, step.done), `${passed.id}.${step.id} when skipped to ${def.id}`).toBe(true);
    // One of each gift, not two: the guild's axe from grant day.
    if (at > 0) expect(s.bag.get('axe')).toBe(1);
    if (at > QUESTS.findIndex((quest) => quest.id === 'night')) expect(s.game.flags.is('has.almanac')).toBe(true);
    if (at > QUESTS.findIndex((quest) => quest.id === 'count')) expect([s.bag.get('hoe'), s.bag.get('watering_can'), s.bag.get('wheat_seeds')]).toEqual([1, 1, 12]);
    // Tamsin waits at the grant stone until the first night is over.
    expect(s.sent.at(-1)).toEqual({ npc: 'tamsin', place: at <= 2 ? 'grant.stone' : 'lodge' });
  }
});

// ------------------------------------------------------------------------------------------ the conditions

test('a flag condition can ask for at least a number, and an unset flag is 0', () => {
  const s = stage({ story: false });
  const game: Game = s.game;
  expect(holds(game, { flag: 'coin', atLeast: 0 })).toBe(true);
  expect(holds(game, { flag: 'coin', atLeast: 150 })).toBe(false);
  game.flags.set('coin', 149);
  expect(holds(game, { flag: 'coin', atLeast: 150 })).toBe(false);
  game.flags.add('coin', 1);
  expect(holds(game, { flag: 'coin', atLeast: 150 })).toBe(true);
  expect(holds(game, { flag: 'coin', is: 150 })).toBe(true);
  expect(satisfy({ flag: 'hearts', atLeast: 60 })).toEqual([{ flag: 'hearts', value: 60 }]);
});

test('holds() throws on a condition it does not know, instead of reading it as another kind', () => {
  const s = stage({ story: false });
  expect(() => holds(s.game, { weather: 'storm' } as unknown as Condition)).toThrow('holds() does not know the condition {"weather":"storm"}');
  expect(() => holds(s.game, { any: [{ flag: 'a' }, { nothing: true } as unknown as Condition] })).toThrow('does not know');
});

// ------------------------------------------------------------------------------------------ the engine
// The engine on quests made for these tests: the shapes the old story's quests had (a talk with a gate, a page to
// fill, items to gather, things to set down, a pet, a place been to, an item someone hands over first).

const ENGINE: readonly QuestDef[] = [
  {
    chapter: 1,
    id: 'grantday', title: 'A plot of your own', summary: '', starts: 'new game',
    steps: [
      { id: 'meet', kind: 'talk', text: 'Talk to Tamsin at the grant stone', done: { flag: 'plot.met' }, gate: true, npc: ['tamsin'], place: 'grant.stone' },
      { id: 'watch', kind: 'watch', text: 'Watch a mossling', done: { page: 'mossling' }, place: 'grant.rocks', count: { page: 'mossling' } },
      { id: 'tell', kind: 'talk', text: 'Tell Tamsin what you saw', done: { flag: 'plot.told' }, gate: true, npc: ['tamsin'] },
    ],
    skip: [{ flag: 'plot.met' }, { flag: 'plot.told' }, { give: 'axe' }, { learn: 'mossling' }],
  },
  {
    chapter: 1,
    id: 'ground', title: 'A roof before dark', summary: '',
    steps: [
      { id: 'wood', kind: 'do', text: 'Cut 12 oak logs', done: { bag: 'oak_log', atLeast: 12 }, count: { bag: 'oak_log', need: 12 } },
      { id: 'bench', kind: 'do', text: 'Set a workbench down', done: { placed: 'workbench' } },
      { id: 'shelter', kind: 'do', text: 'Set a bed down with a block over it', done: { placed: 'bed', covered: true } },
    ],
    skip: [],
  },
  { ...QUESTS.find((quest) => quest.id === 'night')!, starts: { after: 'ground' } },
  {
    chapter: 1,
    id: 'blessing', title: 'Leaf and tail', summary: '', starts: { after: 'night' },
    steps: [
      { id: 'find', kind: 'go', text: 'Find the dead garden', done: { any: [{ petNear: 'leaftail', within: 10 }, { place: 'dead.garden', within: 10 }] }, place: 'dead.garden' },
      { id: 'berries', kind: 'do', text: 'Pick 3 berries', done: { bag: 'berry', atLeast: 3 }, count: { bag: 'berry', need: 3 } },
      { id: 'trust', kind: 'do', text: 'Feed the leaftail', done: { bonded: 'leaftail' }, pet: 'leaftail', count: { trust: 'leaftail', need: 3 } },
      { id: 'show', kind: 'talk', text: 'Show it to Tamsin or Wren', done: { flag: 'leaftail.shown' }, gate: true, npc: ['tamsin', 'wren'] },
    ],
    skip: [{ bond: 'leaftail' }, { flag: 'leaftail.shown' }],
  },
  {
    chapter: 1,
    id: 'kitchen', title: 'The queen\'s bread', summary: '',
    steps: [
      { id: 'town', kind: 'go', text: 'Follow the path to Hollowmere', done: { place: 'town.gate', within: 12, ever: true }, place: 'town.gate' },
      { id: 'queen', kind: 'talk', text: 'Meet Queen Maren', done: { flag: 'bread.asked' }, gate: true, npc: ['maren'], place: 'granary' },
    ],
    skip: [],
  },
  {
    chapter: 1,
    id: 'greywood', title: 'The festival', summary: '',
    steps: [
      { id: 'lamp', kind: 'do', text: 'Float a lamp', done: { flag: 'festival.lamp' }, place: 'river.bank', first: { bag: 'river_lamp', npc: ['gus'] } },
    ],
    skip: [],
  },
];

const engine = () => stage({ story: false, quests: ENGINE });

test('a new game starts the first quest, tracks it and marks whoever its step names', () => {
  const s = engine();
  expect(s.game.systems.quests.all()).toEqual([]);
  s.run(0.05);
  const quests = s.game.systems.quests;
  expect(s.events('quest.started')).toEqual([{ quest: 'grantday' }]);
  expect(s.game.flags.is('quest.grantday.started')).toBe(true);
  expect(s.game.flags.is('quest.grantday.done')).toBe(false);
  expect(s.game.flags.get('quest.grantday.step')).toBe('meet');
  const tracked = quests.tracked()!;
  expect(tracked).toMatchObject({ id: 'grantday', state: 'active' });
  expect(tracked.steps.map((step) => step.done)).toEqual([false, false, false]);
  // The open step points at Tamsin, who stands at the grant stone.
  expect(tracked.steps[0].at).toEqual({ x: PLACES['grant.stone'][0] + 0.5, y: GROUND, z: PLACES['grant.stone'][1] + 0.5 });
  expect(tracked.steps[1].at).toBeUndefined();
  expect(s.marks.get('tamsin')).toBe('quest');
  expect(quests.all().map((q) => q.state)).toEqual(['active', 'hidden', 'hidden', 'hidden', 'hidden', 'hidden']);
  // The same objects come back until something changes, so the HUD can read them every frame.
  expect(quests.tracked()).toBe(tracked);
});

test('a step finishes when its condition holds: flags, events and the mark follow', () => {
  const s = engine();
  s.run(0.05);
  s.game.flags.set('plot.met', true);
  s.run(0.05);
  expect(s.events('quest.step')).toEqual([{ quest: 'grantday', step: 'meet' }]);
  expect(s.game.flags.get('quest.grantday.step')).toBe('watch');
  expect(s.marks.get('tamsin')).toBe('');
  const watch = s.game.systems.quests.tracked()!.steps[1];
  expect(watch).toMatchObject({ id: 'watch', done: false, have: 0, need: 2 });
  expect(watch.at).toEqual({ x: PLACES['grant.rocks'][0] + 0.5, y: GROUND, z: PLACES['grant.rocks'][1] + 0.5 });

  s.game.systems.almanac.learn('mossling', 'needs');
  s.run(0.05);
  expect(s.game.systems.quests.tracked()!.steps[1]).toMatchObject({ done: false, have: 1, need: 2 });
  s.game.systems.almanac.learn('mossling', 'gives');
  s.run(0.05);
  expect(s.game.flags.get('quest.grantday.step')).toBe('tell');
  expect(s.marks.get('tamsin')).toBe('quest');

  s.game.flags.set('plot.told', true);
  s.run(0.05);
  expect(s.events('quest.step').map((e) => (e as { step: string }).step)).toEqual(['meet', 'watch', 'tell']);
  expect(s.events('quest.completed')).toEqual([{ quest: 'grantday' }]);
  expect(s.game.flags.is('quest.grantday.done')).toBe(true);
  expect(s.game.flags.get('quest.grantday.step')).toBe('');
  expect(s.marks.get('tamsin')).toBe('');
  // A quest with no `starts` waits to be started by something else.
  expect(s.game.systems.quests.tracked()).toBeNull();
});

test('a gate cannot be skipped: the page alone does not pass the talk with Tamsin', () => {
  const s = engine();
  s.run(0.05);
  s.game.systems.almanac.learn('mossling', 'needs');
  s.game.systems.almanac.learn('mossling', 'gives');
  s.game.flags.set('plot.told', true);
  s.run(1);
  expect(s.game.flags.get('quest.grantday.step')).toBe('meet');
  expect(s.events('quest.step')).toEqual([]);
});

test('conditions without an event are found by the check twice a second', () => {
  const s = engine();
  s.run(0.05);
  s.game.systems.quests.skipTo('ground');
  s.bag.set('oak_log', 7);
  s.run(0.6);
  expect(s.game.systems.quests.tracked()!.steps[0]).toMatchObject({ id: 'wood', done: false, have: 7, need: 12 });
  s.bag.set('oak_log', 30);
  s.run(0.3);
  expect(s.game.flags.get('quest.ground.step')).toBe('wood');
  s.run(0.3);
  expect(s.game.flags.get('quest.ground.step')).toBe('bench');
  expect(s.game.systems.quests.tracked()!.steps[0]).toMatchObject({ done: true, have: 12, need: 12 });
});

test('a step that is not a gate counts as done when a later one is, and a block over the bed is the roof', () => {
  const s = engine();
  s.run(0.05);
  s.game.systems.quests.skipTo('ground');
  // A workbench placed with only four planks passes the wood step too.
  s.game.systems.placeables.place('workbench', 3, GROUND, 3, 0);
  s.run(0.05);
  expect(s.game.flags.get('quest.ground.step')).toBe('shelter');

  s.game.systems.placeables.place('bed', 5, GROUND, 5, 0);
  s.run(0.6);
  expect(s.game.flags.get('quest.ground.step')).toBe('shelter');
  s.game.world.setBlock(5, GROUND + 2, 5, 12);
  s.run(0.6);
  expect(s.events('quest.completed')).toEqual([{ quest: 'ground' }]);
  expect(s.events('quest.started').at(-1)).toEqual({ quest: 'night' });
  expect(s.game.systems.quests.tracked()!.id).toBe('night');
  expect(s.game.flags.get('quest.night.step')).toBe('bed');
});

test('the night quest: each scene\'s flag passes a step, a night of sleep the next, and Tamsin\'s flag the last', () => {
  const s = stage({ story: false });
  s.run(0.05);
  s.game.systems.quests.skipTo('night');
  const { flags } = s.game;
  for (const [flag, next] of [['night.fox', 'door'], ['door.open', 'mark'], ['mark', 'key'], ['custodian.awake', 'calm'], ['fox.calmed', 'heart'], ['heart.seen', 'sleep']] as const) {
    flags.set(flag, true);
    s.run(0.05);
    expect(flags.get('quest.night.step')).toBe(next);
  }
  s.game.systems.time.sleep();
  s.run(0.05);
  expect(flags.get('quest.night.step')).toBe('tamsin');
  // The last step is a gate: nothing but its own flag passes it, and Tamsin carries the mark.
  expect(s.marks.get('tamsin')).toBe('quest');
  s.run(1);
  expect(flags.get('quest.night.step')).toBe('tamsin');
  flags.set('night.told', true);
  s.run(0.05);
  expect(s.events('quest.completed')).toEqual([{ quest: 'night' }]);
  expect(s.game.systems.quests.tracked()!.id).toBe('blessing');
});

test('a night of sleep counts for the night quest only while that quest is open', () => {
  const s = stage({ story: false });
  s.run(0.05);
  s.game.systems.time.sleep();
  s.game.systems.quests.skipTo('night');
  for (const flag of ['night.fox', 'door.open', 'mark', 'custodian.awake', 'fox.calmed', 'heart.seen']) s.game.flags.set(flag, true);
  s.run(0.6);
  // The sleep before the quest began does not count.
  expect(s.game.flags.get('quest.night.step')).toBe('sleep');
  s.game.systems.time.sleep();
  s.run(0.05);
  expect(s.game.flags.get('quest.night.step')).toBe('tamsin');
});

test('feeding berry by berry never leaves a step open, and the waypoint follows the pet, then the nearer of two people', () => {
  const s = engine();
  s.run(0.05);
  s.game.systems.quests.skipTo('blessing');
  const find = s.game.systems.quests.tracked()!.steps[0];
  expect(find.at).toEqual({ x: PLACES['dead.garden'][0] + 0.5, y: GROUND, z: PLACES['dead.garden'][1] + 0.5 });

  s.moveTo('dead.garden');
  s.run(0.6);
  expect(s.game.flags.get('quest.blessing.step')).toBe('berries');
  s.bag.set('berry', 1);
  s.pet.trust = 2;
  s.run(0.6);
  const steps = s.game.systems.quests.tracked()!.steps;
  expect(steps[1]).toMatchObject({ id: 'berries', have: 1, need: 3 });
  expect(steps[2]).toMatchObject({ id: 'trust', have: 2, need: 3 });

  // It bonds though the player never held three berries at once.
  s.bag.set('berry', 0);
  s.pet.trust = 3;
  s.pet.bonded = true;
  s.game.events.emit('pet.bonded', { pet: s.pet.id });
  s.run(0.05);
  expect(s.game.flags.get('quest.blessing.step')).toBe('show');
  expect(s.marks.get('tamsin')).toBe('quest');
  expect(s.marks.get('wren')).toBe('quest');
  const show = s.game.systems.quests.tracked()!.steps[3];
  const wren = s.people.get('wren')!.pos, tamsin = s.people.get('tamsin')!.pos;
  const nearer = Math.hypot(wren.x - s.game.player.pos.x, wren.z - s.game.player.pos.z) < Math.hypot(tamsin.x - s.game.player.pos.x, tamsin.z - s.game.player.pos.z) ? wren : tamsin;
  expect(show.at).toEqual({ x: nearer.x, y: nearer.y, z: nearer.z });

  s.game.flags.set('leaftail.shown', true);
  s.run(0.05);
  expect(s.marks.get('tamsin')).toBe('');
  expect(s.marks.get('wren')).toBe('');
});

test('having been to a place counts for a step that asks for `ever`, however long ago', () => {
  const s = engine();
  s.run(0.05);
  s.moveTo('town.gate');
  s.run(0.6);
  s.moveTo('kennel');
  s.run(0.6);
  expect(s.game.flags.is('been.town.gate')).toBe(true);
  s.game.systems.quests.start('kitchen');
  s.run(0.05);
  expect(s.game.flags.get('quest.kitchen.step')).toBe('queen');
  expect(s.marks.get('maren')).toBe('quest');
});

test('start does nothing for a quest that is open or done, or that the list does not have', () => {
  const s = engine();
  s.run(0.05);
  s.game.systems.quests.start('grantday');
  s.game.systems.quests.start('pilgrimage');
  expect(s.events('quest.started')).toEqual([{ quest: 'grantday' }]);
});

test('skipTo passes over the quests before, with their skip effects and no quest events', () => {
  const s = engine();
  s.run(0.05);
  s.game.systems.quests.skipTo('blessing');
  const quests = s.game.systems.quests;
  expect(quests.all().map((q) => q.state)).toEqual(['done', 'done', 'done', 'active', 'hidden', 'hidden']);
  for (const flag of ['quest.grantday.done', 'quest.ground.done', 'quest.night.done', 'quest.blessing.started', 'plot.met', 'door.open', 'night.told', 'has.almanac']) expect(s.game.flags.is(flag), flag).toBe(true);
  expect(s.bag.get('axe')).toBe(1);
  expect(s.game.systems.almanac.page('mossling')!.complete).toBe(true);
  expect(s.sent).toContainEqual({ npc: 'tamsin', place: 'lodge' });
  expect(s.events('quest.completed')).toEqual([]);
  expect(s.events('quest.started').at(-1)).toEqual({ quest: 'blessing' });
});

test('quests are saved and loaded: the open step and the mark come back, and a loaded quest goes on', () => {
  const a = engine();
  a.run(0.05);
  a.game.systems.quests.skipTo('ground');
  a.game.systems.placeables.place('workbench', 3, GROUND, 3, 0);
  a.run(0.05);
  const save = JSON.parse(JSON.stringify(a.kernel.save()));

  const b = engine();
  b.run(0.05);
  b.kernel.load(save);
  b.run(0.05);
  const quests = b.game.systems.quests;
  expect(quests.all().map((q) => q.state)).toEqual(['done', 'active', 'hidden', 'hidden', 'hidden', 'hidden']);
  expect(quests.tracked()!.id).toBe('ground');
  expect(b.game.flags.get('quest.ground.step')).toBe('shelter');
  // Loading sends no quest events of its own.
  expect(b.events('quest.started')).toEqual([{ quest: 'grantday' }]);
  expect(b.events('quest.step')).toEqual([]);
  // The mark the new game put over Tamsin is gone, because the loaded quest has nobody to talk to.
  expect(b.marks.get('tamsin')).toBe('');

  const c = engine();
  c.run(0.05);
  c.game.systems.quests.skipTo('kitchen');
  const later = JSON.parse(JSON.stringify(c.kernel.save()));
  const d = engine();
  d.kernel.load(later);
  d.run(0.05);
  expect(d.game.flags.get('quest.kitchen.step')).toBe('town');
  expect(d.game.systems.quests.tracked()!.steps[0].at).toEqual({ x: PLACES['town.gate'][0] + 0.5, y: GROUND, z: PLACES['town.gate'][1] + 0.5 });
  d.moveTo('town.gate');
  d.run(0.6);
  expect(d.game.flags.get('quest.kitchen.step')).toBe('queen');
  expect(d.marks.get('maren')).toBe('quest');
});

test('a step points at whoever hands over what it needs until the bag holds it, then at its place', () => {
  const s = engine();
  s.run(0.05);
  s.game.systems.quests.skipTo('greywood');
  s.run(0.6);
  const gus = s.people.get('gus')!.pos;
  expect(s.game.systems.quests.tracked()!.steps[0].at).toEqual({ x: gus.x, y: gus.y, z: gus.z });
  expect(s.marks.get('gus')).toBe('quest');

  s.bag.set('river_lamp', 1);
  s.run(0.6);
  expect(s.game.systems.quests.tracked()!.steps[0].at).toEqual({ x: PLACES['river.bank'][0] + 0.5, y: GROUND, z: PLACES['river.bank'][1] + 0.5 });
  expect(s.marks.get('gus')).toBe('');
});

test('the grey fox pack marker points at its authored encounter, rather than the boar', () => {
 const p = newPlay({seed:7});p.advance(.5);p.sys.quests.skipTo('greywood');
 const q = QUESTS.find(q=>q.id==='greywood')!;
 const pack=q.steps.find(s=>s.id==='foxes')!;
 const at=p.sys.region.place(pack.place!).at;
 expect(Math.hypot(at.x-4,at.z+328)).toBeLessThan(1);
});

// ------------------------------------------------------------------------------------------ the farm steps
// docs/round-nov29/farming-campaign.md 2.1 to 2.3. The farms system turns the land's events into flags; a quest
// step reads them and nothing else. These tests drive the flags by hand, as the farms system will.

/** Each farm step that changed, the flags that finish it, and the flags that used to and must not any more. */
const FARM_STEPS: { quest: string; step: string; done: Record<string, number | boolean>; old: string[] }[] = [
  { quest: 'ground', step: 'ditch', done: { 'farm.soil.earned': 1 }, old: ['step.ground.ditch', 'farm.field.built'] },
  { quest: 'kitchen', step: 'mosslings', done: { 'farm.seen.mossling': true }, old: ['step.kitchen.mosslings'] },
  { quest: 'kitchen', step: 'pen', done: { 'farm.moss.got': 1 }, old: ['farm.moss.built', 'step.kitchen.pen', 'farm.moss.living', 'farm.moss.made'] },
  { quest: 'bench', step: 'posts', done: { 'farm.quill.got': 1 }, old: ['farm.quill.built', 'step.bench.posts', 'farm.quill.made'] },
  { quest: 'copper', step: 'hedge', done: { 'farm.seed.made': 1 }, old: ['farm.seed.built', 'step.copper.hedge'] },
  { quest: 'copper', step: 'burrower', done: { 'farm.seen.burrower': true }, old: ['step.copper.burrower'] },
  { quest: 'copper', step: 'bait', done: { 'farm.copper.got': 3 }, old: ['farm.copper.built', 'step.copper.bait', 'farm.copper.made'] },
  { quest: 'echo', step: 'bees', done: { 'farm.bee.got': 1 }, old: ['farm.bee.built', 'step.echo.bees', 'farm.bee.made'] },
  { quest: 'uphill', step: 'wheel', done: { 'farm.wheel': true }, old: ['step.uphill.wheel'] },
  { quest: 'uphill', step: 'pit', done: { 'farm.spring.got': 1 }, old: ['farm.spring.built', 'step.uphill.pit', 'farm.spring.made'] },
  { quest: 'uphill', step: 'slick', done: { 'farm.pond.got': 1 }, old: ['farm.pond.built', 'step.uphill.slick', 'farm.pond.made'] },
  { quest: 'uphill', step: 'terrace', done: { 'farm.field.pips': 2 }, old: ['step.uphill.terrace', 'farm.field.living'] },
  { quest: 'lights', step: 'hatch', done: { 'farm.rope.got': 1 }, old: ['farm.rope.built', 'step.lights.hatch', 'farm.rope.made'] },
  { quest: 'lights', step: 'trap', done: { 'farm.dust.got': 1 }, old: ['farm.dust.built', 'step.lights.trap', 'farm.dust.made'] },
  { quest: 'lights', step: 'sensors', done: { 'crafted.sensor': true, 'crafted.switch_lamp': true }, old: ['step.lights.sensors'] },
  { quest: 'lights', step: 'ring', done: { 'farm.lamps': 6, 'farm.copper.living': true }, old: ['step.lights.ring'] },
  { quest: 'itself', step: 'arms', done: { 'farm.arm.cut': 1 }, old: ['step.itself.arms'] },
  { quest: 'itself', step: 'chutes', done: { 'step.itself.chutes': true }, old: ['farm.field.built'] },
  { quest: 'itself', step: 'stand', done: { 'farm.handsfree.day': true }, old: ['step.itself.stand', 'farm.handsfree'] },
  { quest: 'roofs', step: 'furrow', done: { 'farm.churned': 12, 'farm.plough.made': 1 }, old: ['farm.plough.built', 'farm.plough.got'] },
];

/** A stage with the quest open at the step before `step`, every earlier step done by its own flags. */
function openAt(quest: string, step: string) {
  const s = stage({ story: false });
  s.run(0.05);
  s.game.systems.quests.skipTo(quest as never);
  s.run(0.05);
  const def = QUESTS.find((q) => q.id === quest)!;
  for (const before of def.steps) {
    if (before.id === step) break;
    for (const effect of satisfy(before.done)) apply(s.game, effect);
    s.run(0.6);
  }
  return s;
}

test('each farm step of the campaign is finished by its farm flags and by nothing else', () => {
  for (const row of FARM_STEPS) {
    const name = `${row.quest}.${row.step}`;
    const s = openAt(row.quest, row.step);
    expect(s.game.flags.get(`quest.${row.quest}.step`), name).toBe(row.step);
    // What used to finish it, and the farm flags that are not enough: the step stays open.
    for (const flag of row.old) s.game.flags.set(flag, true);
    s.run(0.6);
    expect(s.game.flags.get(`quest.${row.quest}.step`), `${name} after its old flags`).toBe(row.step);
    // A count one short of what it asks leaves it open too.
    const entries = Object.entries(row.done);
    for (const [flag, value] of entries) s.game.flags.set(flag, typeof value === 'number' ? value - 1 : false);
    s.run(0.6);
    expect(s.game.flags.get(`quest.${row.quest}.step`), `${name} one short`).toBe(row.step);
    // Every flag but the last is not enough either.
    for (const [flag, value] of entries.slice(0, -1)) s.game.flags.set(flag, value);
    s.run(0.6);
    expect(s.game.flags.get(`quest.${row.quest}.step`), `${name} with all but one`).toBe(row.step);
    const [lastFlag, lastValue] = entries.at(-1)!;
    s.game.flags.set(lastFlag, lastValue);
    s.run(0.6);
    expect(s.game.flags.get(`quest.${row.quest}.step`), `${name} done`).not.toBe(row.step);
    expect(s.events('quest.step').some((e) => (e as { quest: string; step: string }).step === row.step && (e as { quest: string }).quest === row.quest), name).toBe(true);
  }
});

test('Bramble\'s furrow is a new step of Three roofs, after the yard', () => {
  const roofs = QUESTS.find((q) => q.id === 'roofs')!;
  const ids = roofs.steps.map((step) => step.id);
  expect(ids.indexOf('furrow')).toBe(ids.indexOf('yard') + 1);
});

test('no written line of the quests or the farm panel says Mossling pen', async () => {
  const { FARMS } = await import('../content/farms.ts');
  const words = JSON.stringify([QUESTS, FARMS]);
  expect(words).not.toMatch(/mossling pen/i);
  expect(FARMS.find((farm) => farm.id === 'moss')!.name).toBe('Mossling stones');
  const pen = QUESTS.find((q) => q.id === 'kitchen')!.steps.find((step) => step.id === 'pen')!;
  expect(pen.text).toBe('Make a wet, shaded stone, and pick up the moss a Mossling leaves on it');
  // The line after it: the first farm pays for its own better build.
  expect(pen.hint).toContain('collector chest: 2 moss fiber');
});

test('skipping past a farm step leaves its flags, and the farm built, as getting its good would', () => {
  const s = stage({ story: false });
  s.run(0.05);
  s.game.systems.quests.skipTo('greywood');
  expect(s.game.flags.get('farm.moss.got')).toBe(1);
  expect(s.game.flags.is('farm.moss.built')).toBe(true);
  expect(s.game.flags.is('farm.seen.mossling')).toBe(true);
  s.game.systems.quests.skipTo('count');
  expect(s.game.flags.get('farm.copper.got')).toBe(3);
  expect(s.game.flags.is('farm.copper.built')).toBe(true);
  expect(s.game.flags.is('farm.quill.built')).toBe(true);
  // A step that asks only for goods made leaves no `got`, and so no `built`: the hedge.
  expect(s.game.flags.get('farm.seed.made')).toBe(1);
});

test('making an item sets crafted.<item> once, and the sensors step waits for both makes', () => {
  const s = openAt('lights', 'sensors');
  s.game.events.emit('item.crafted', { id: 'sensor', count: 1, station: 'workbench' });
  s.run(0.6);
  expect(s.game.flags.is('crafted.sensor')).toBe(true);
  expect(s.game.flags.get('quest.lights.step')).toBe('sensors');
  s.game.events.emit('item.crafted', { id: 'switch_lamp', count: 1, station: 'workbench' });
  s.run(0.6);
  expect(s.game.flags.get('quest.lights.step')).toBe('ring');
  // The ring counts lamps on the tracker.
  s.game.flags.set('farm.lamps', 4);
  s.run(0.6);
  const ring = s.game.systems.quests.tracked()!.steps.find((step) => step.id === 'ring')!;
  expect([ring.have, ring.need]).toEqual([4, 6]);
});

test('the bait step counts the copper got on the tracker', () => {
  const s = openAt('copper', 'bait');
  s.game.flags.set('farm.copper.got', 2);
  s.run(0.6);
  const bait = () => s.game.systems.quests.tracked()!.steps.find((step) => step.id === 'bait')!;
  expect([bait().have, bait().need, bait().done]).toEqual([2, 3, false]);
  s.game.flags.set('farm.copper.got', 3);
  s.run(0.6);
  expect([bait().have, bait().need, bait().done]).toEqual([3, 3, true]);
});

// ------------------------------------------------------------------------------------------ the Mossling stone's cue

/** A land as the farms system will offer it, with tiles and goods the test sets. */
function fakeLand() {
  const tiles = new Map<string, LandTile>();
  const goods: LandGood[] = [];
  const land: Land & { all(): never[]; get(): undefined } = {
    inside: () => true,
    tile: (x, z) => tiles.get(`${x},${z}`) ?? { water: 'dry', light: 'sun', surface: 'grass', moss: 0 },
    goods: () => goods,
    all: () => [],
    get: () => undefined,
  };
  const stone = (x: number, z: number, moss: number): void => void tiles.set(`${x},${z}`, { water: 'damp', light: 'none', surface: 'stone', moss });
  return { land, goods, stone };
}

test('the Mossling step\'s cue follows the land: find a stone, wait for moss, pick up the tuft', () => {
  const s = openAt('kitchen', 'pen');
  const { land, goods, stone } = fakeLand();
  s.game.systems.farms = land as never;
  const pen = () => s.game.systems.quests.tracked()!.steps.find((step) => step.id === 'pen')!;
  const [lx, lz] = FARM_PLAN.lesson.stone;
  Object.assign(s.game.player.pos, { x: lx + 0.5, y: GROUND, z: lz + 3.5 });

  s.run(0.6);
  expect(pen().text).toBe('Make a wet, shaded stone, and pick up the moss a Mossling leaves on it');
  expect(pen().cue).toBe('Mosslings want stone that is wet and out of the sun.');

  // Moss on the wild stones by the pond is not the player's: the cue does not move.
  for (const [x, z] of FARM_PLAN.wildStones) stone(x, z, 1);
  goods.push({ item: 'moss_fiber', x: FARM_PLAN.wildStones[0][0], z: FARM_PLAN.wildStones[0][1], state: 'resting' });
  s.run(0.6);
  expect(pen().cue).toBe('Mosslings want stone that is wet and out of the sun.');

  // The lesson stone made damp and dark: moss comes.
  stone(lx, lz, 0.4);
  s.game.events.emit('block.broken', { x: lx, y: GROUND - 1, z: lz + 1, id: 0, by: 'player' });
  s.run(0.6);
  expect(pen().cue).toBe('Moss is coming. Wait for a Mossling.');
  expect([pen().at!.x, pen().at!.z]).toEqual([lx + 0.5, lz + 0.5]);

  // A tuft on it: pick it up. One in the player's hand is not lying there.
  goods.push({ item: 'moss_fiber', x: lx, z: lz, state: 'held' });
  s.run(0.6);
  expect(pen().cue).toBe('Moss is coming. Wait for a Mossling.');
  goods.push({ item: 'moss_fiber', x: lx, z: lz, state: 'resting' });
  s.run(0.6);
  expect(pen().cue).toBe('Pick up the tuft.');
  expect([pen().at!.x, pen().at!.z]).toEqual([lx + 0.5, lz + 0.5]);
  expect(pen().done).toBe(false);

  // Only the farms system's count finishes it.
  s.game.flags.set('farm.moss.got', 1);
  s.run(0.6);
  expect(s.game.flags.get('quest.kitchen.step')).toBe('rooms');
});

test('without a land the Mossling step shows its own words and points at the lesson stone\'s place', () => {
  const s = openAt('kitchen', 'pen');
  s.run(0.6);
  const pen = s.game.systems.quests.tracked()!.steps.find((step) => step.id === 'pen')!;
  expect(pen.cue).toBeUndefined();
  expect(pen.text).toBe('Make a wet, shaded stone, and pick up the moss a Mossling leaves on it');
});

test('in the real game a fence by the pond does nothing for the Mossling step, and there is no fence prompt', () => {
  const p = newPlay({ seed: 41 });
  p.sys.quests.skipTo('kitchen');
  for (const flag of ['scene.18', 'step.kitchen.kitchen', 'farm.seen.mossling']) p.game.flags.set(flag, true);
  p.teleport({ x: 10.5, z: -227.5 });
  p.sys.inventory.add('fence', 2);
  p.advance(0.5);
  expect(p.sys.quests.tracked()?.steps.find((entry) => !entry.done)?.id).toBe('pen');
  // The old pond prompt is gone.
  expect(p.interact()).not.toBe('Place 1 Fence');
  expect(p.sys.placeables.place('fence', 10, 22, -226, 0)).not.toBeNull();
  expect(p.sys.placeables.place('fence', 8, 22, -227, 0)).not.toBeNull();
  p.advance(5);
  expect(p.sys.quests.tracked()?.steps.find((entry) => !entry.done)?.id).toBe('pen');
  expect(p.game.flags.get('quest.kitchen.step')).toBe('pen');
});
