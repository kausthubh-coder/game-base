import { describe, expect, test } from 'bun:test';
import { createLab, DEPTH, WIDTH } from './lab.sim.ts';
import { STEP } from '../kernel.sim.ts';
import { runScenario } from '../play/scenario.sim.ts';
import { farmingLab } from '../scenarios/farming-lab.sim.ts';

type Lab = ReturnType<typeof createLab>;
const advance = (lab: Lab, seconds: number): void => {
  for (let step = 0; step < Math.ceil(seconds / STEP); step++) lab.step();
};
const until = (lab: Lab, condition: () => boolean, seconds = 60): void => {
  for (let step = 0; step < Math.ceil(seconds / STEP) && !condition(); step++) lab.step();
  expect(condition(), `condition did not arrive within ${seconds} simulation seconds`).toBe(true);
};
const all = (lab: Lab) => Array.from({ length: WIDTH * DEPTH }, (_, i) => ({ x: i % WIDTH, z: Math.floor(i / WIDTH), ...lab.tile(i % WIDTH, Math.floor(i / WIDTH)) }));
const mossDrop = (lab: Lab) => lab.drops.find((drop) => drop.item === 'moss_fiber');
const openStarter = (lab: Lab): void => {
  lab.use('dig', 2, 3);
  lab.use('dig', 3, 3);
  lab.step();
};
const conserve = (lab: Lab): void => {
  for (const item of ['moss_fiber', 'wheat'] as const) {
    const loose = lab.drops.filter((drop) => drop.item === item).reduce((sum, drop) => sum + drop.count, 0);
    expect(lab.totals.produced[item]).toBe(loose + lab.totals.hand[item] + lab.totals.chest[item]);
  }
};

describe('the editable farming lab', () => {
  test('two missing cuts branch the existing wheat ditch to the shaded stone', () => {
    const lab = createLab();
    expect(lab.tile(1, 3)).toMatchObject({surface:'ditch', wet:true});
    expect(lab.tile(0, 2)).toMatchObject({crop:1, damp:true});
    expect(lab.tile(3, 2).moss).toBe(false);
    lab.use('dig', 2, 3);
    lab.step();
    expect(lab.tile(2, 3).wet).toBe(true);
    expect(lab.tile(3, 2).damp).toBe(false);
    lab.use('dig', 3, 3);
    until(lab, () => lab.tile(3, 2).moss);
    expect(lab.tile(3, 3).wet).toBe(true);
    expect(lab.tile(3, 2)).toMatchObject({ surface: 'stone', cover: 'tree', damp: true, moss: true });
    expect(lab.tile(4, 2).damp).toBe(false);
  });

  test('the Mossling sheds at its bed, waits for pickup, and records hand collection separately', () => {
    const lab = createLab();
    openStarter(lab);
    until(lab, () => !!mossDrop(lab));
    expect(mossDrop(lab)).toMatchObject({ x: 3, z: 2, item: 'moss_fiber', count: 1 });
    expect(lab.totals).toMatchObject({ produced: { moss_fiber: 1 }, hand: { moss_fiber: 0 }, chest: { moss_fiber: 0 } });
    advance(lab, 15);
    expect(lab.totals.produced.moss_fiber).toBe(1);
    lab.use('gather', 3, 2);
    expect(mossDrop(lab)).toBeUndefined();
    expect(lab.totals.hand.moss_fiber).toBe(1);
    expect(lab.totals.chest.moss_fiber).toBe(0);
    until(lab, () => lab.totals.produced.moss_fiber === 2);
    conserve(lab);
  });

  test('a broken dry fence produces nothing', () => {
    const lab = createLab('broken');
    advance(lab, 60);
    expect(Object.values(lab.totals.produced).every(count=>count===0)).toBe(true);
    expect(lab.drops).toEqual([]);
    expect(all(lab).some((tile) => tile.fixture === 'fence')).toBe(true);
  });

  test('a wet moss bed behind a closed fence is unreachable until an entrance opens', () => {
    const lab = createLab();
    openStarter(lab);
    for (const [x, z] of [[2, 2], [4, 2], [3, 1], [3, 3]]) lab.use('fence', x, z);
    advance(lab, 15);
    expect(lab.tile(3, 2).moss).toBe(true);
    expect(lab.totals.produced.moss_fiber).toBe(0);
    lab.use('clear', 4, 2);
    until(lab, () => lab.totals.produced.moss_fiber === 1);
    conserve(lab);
  });

  test.each(['water', 'shade'] as const)('removing %s while settling interrupts production', (condition) => {
    const lab = createLab();
    openStarter(lab);
    until(lab, () => lab.mob.state === 'settling');
    if (condition === 'water') lab.use('clear', 2, 3);
    else lab.use('clear', 3, 2);
    advance(lab, 15);
    expect(lab.tile(3, 2).moss).toBe(false);
    expect(lab.totals.produced.moss_fiber).toBe(0);
    expect(lab.drops).toEqual([]);
    if (condition === 'water') lab.use('dig', 2, 3);
    else lab.use('roof', 3, 2);
    until(lab, () => lab.totals.produced.moss_fiber === 1);
  });

  test('sunlit wet wheat reaches four stages and harvests two real wheat before hand pickup', () => {
    const lab = createLab();
    openStarter(lab);
    lab.use('seed', 2, 2);
    expect(lab.tile(2, 2).crop).toBe(0);
    const stages = new Set<number>();
    until(lab, () => { stages.add(lab.tile(2, 2).crop); return lab.tile(2, 2).crop === 3; });
    expect([...stages].sort()).toEqual([0, 1, 2, 3]);
    lab.use('gather', 2, 2);
    expect(lab.tile(2, 2).crop).toBe(-1);
    expect(lab.drops.find((drop) => drop.item === 'wheat')).toMatchObject({ x: 2, z: 2, count: 2 });
    expect(lab.totals).toMatchObject({ produced: { wheat: 2 }, hand: { wheat: 0 }, chest: { wheat: 0 } });
    lab.use('gather', 2, 2);
    expect(lab.totals.hand.wheat).toBe(2);
    conserve(lab);
  });

  test.each(['water', 'light'] as const)('wheat stalls without %s and resumes when restored', (condition) => {
    const lab = createLab();
    openStarter(lab);
    lab.use('seed', 2, 2);
    if (condition === 'water') lab.use('clear', 2, 3);
    else lab.use('roof', 2, 2);
    advance(lab, 30);
    expect(lab.tile(2, 2).crop).toBe(0);
    if (condition === 'water') lab.use('dig', 2, 3);
    else lab.use('clear', 2, 2);
    until(lab, () => lab.tile(2, 2).crop === 3);
  });

  test('a downhill collector moves real tufts to storage and leaves hand counts empty', () => {
    const lab = createLab('collector');
    until(lab, () => lab.totals.chest.moss_fiber >= 2);
    expect(lab.totals.produced.moss_fiber).toBeGreaterThanOrEqual(2);
    expect(lab.totals.hand.moss_fiber).toBe(0);
    expect(all(lab).some((tile) => tile.wet && tile.flow !== null)).toBe(true);
    conserve(lab);
  });

  test('water follows descending connected cuts and cannot climb back up', () => {
    const lab = createLab();
    lab.use('lower', 2, 3);
    lab.use('dig', 2, 3);
    lab.use('dig', 3, 3);
    expect(lab.tile(2, 3).wet).toBe(true);
    expect(lab.tile(3, 3).wet).toBe(false);
    lab.use('lower', 3, 3);
    expect(lab.tile(3, 3).wet).toBe(true);
    lab.use('lower', 2, 3);
    expect(lab.tile(3, 3).wet).toBe(false);
    expect(lab.tile(2, 2).damp).toBe(false);
  });

  test('a collector beside dry goods cannot pull them across the bank', () => {
    const lab = createLab('open');
    lab.use('chest', 4, 2);
    until(lab, () => !!mossDrop(lab));
    advance(lab, 10);
    expect(lab.totals.chest.moss_fiber).toBe(0);
    expect(lab.stored(4, 2).moss_fiber).toBe(0);
    expect(mossDrop(lab)).toMatchObject({ x: 3, z: 2, count: 1 });
  });

  test('a collector above its wet inlet cannot take the goods', () => {
    const lab = createLab('collector');
    const chest = all(lab).find((tile) => tile.fixture === 'chest')!;
    lab.use('clear', chest.x, chest.z);
    lab.use('chest', 8, 2);
    advance(lab, 30);
    expect(lab.totals.produced.moss_fiber).toBeGreaterThan(0);
    expect(lab.totals.chest.moss_fiber).toBe(0);
    expect(lab.stored(8, 2).moss_fiber).toBe(0);
    conserve(lab);
  });

  test('a blocked outlet backs up to the bed, then drains when the chest returns', () => {
    const lab = createLab('collector');
    lab.use('clear', 8, 4);
    advance(lab, 120);
    const backup = lab.totals.produced.moss_fiber;
    expect(backup).toBeGreaterThan(1);
    advance(lab, 100);
    expect(lab.totals.produced.moss_fiber).toBe(backup);
    expect(lab.totals.chest.moss_fiber).toBe(0);
    lab.use('chest', 8, 4);
    until(lab, () => lab.totals.produced.moss_fiber > backup);
    const delivered = lab.stored(8, 4).moss_fiber;
    expect(delivered).toBeGreaterThan(0);
    lab.use('gather', 8, 4);
    expect(lab.bag.moss_fiber).toBe(delivered);
    expect(lab.stored(8, 4).moss_fiber).toBe(0);
    conserve(lab);
  });

  test('several origins feed one chest and receipts keep their birthplace and tended state', () => {
    const lab = createLab('collector');
    for (const x of [4, 5]) lab.use('seed', x, 2);
    until(lab, () => [4, 5].every((x) => lab.tile(x, 2).crop === 3));
    for (const x of [4, 5]) lab.use('gather', x, 2);
    until(lab, () => lab.totals.chest.wheat === 4 && lab.totals.chest.moss_fiber > 0);
    const chest = all(lab).find((tile) => tile.fixture === 'chest')!;
    expect(lab.stored(chest.x, chest.z)).toMatchObject({ moss_fiber: lab.totals.chest.moss_fiber, wheat: 4 });
    const deliveries = lab.events.filter((event) => event.kind === 'chest');
    expect(new Set(deliveries.map((event) => event.origin))).toEqual(new Set([2 * WIDTH + 3, 2 * WIDTH + 4, 2 * WIDTH + 5]));
    for (const delivery of deliveries) {
      const birth = lab.events.find((event) => event.kind === 'produced' && event.id === delivery.id)!;
      expect(birth).toBeDefined();
      expect(delivery).toMatchObject({ origin: birth.origin, item: birth.item, count: birth.count, tended: true, at: chest.z * WIDTH + chest.x });
      expect(birth.at).toBe(birth.origin);
    }
    conserve(lab);
  });

  test('ripe wheat in a dry channel bed can be flushed into the same downstream collector', () => {
    const lab = createLab();
    lab.use('clear', 3, 2);
    lab.use('dig', 3, 2);
    lab.use('seed', 3, 2);
    for (let x = 2; x <= 8; x++) {
      lab.use('lower', x, 3);
      lab.use('dig', x, 3);
    }
    lab.use('lower', 8, 4);
    lab.use('chest', 8, 4);
    expect(lab.tile(3, 2)).toMatchObject({ surface: 'ditch', wet: false, damp: true, crop: 0 });
    until(lab, () => lab.tile(3, 2).crop === 3);
    expect(lab.totals.produced.wheat).toBe(0);
    lab.use('dig', 1, 2);
    lab.use('dig', 2, 2);
    expect(lab.tile(3, 2).wet).toBe(true);
    lab.step();
    expect(lab.tile(3, 2).crop).toBe(-1);
    expect(lab.drops.find((drop) => drop.item === 'wheat')).toMatchObject({ x: 3, z: 2, count: 2 });
    until(lab, () => lab.totals.chest.wheat === 2);
    expect(lab.totals.hand.wheat).toBe(0);
    expect(lab.stored(8, 4).wheat).toBe(2);
    conserve(lab);
  });

  test('recent production forms a site at the origin and expires without erasing lifetime totals', () => {
    const lab = createLab('collector');
    until(lab, () => lab.totals.chest.moss_fiber >= 2);
    expect(lab.clusters()).toHaveLength(1);
    expect(lab.clusters()[0].origins).toEqual([2 * WIDTH + 3]);
    expect(lab.clusters()[0].goods.moss_fiber).toBeGreaterThanOrEqual(2);
    lab.use('clear', 3, 2);
    const produced = lab.totals.produced.moss_fiber;
    advance(lab, 125);
    expect(lab.events).toEqual([]);
    expect(lab.clusters()).toEqual([]);
    expect(lab.totals.produced.moss_fiber).toBe(produced);
    conserve(lab);
  });

  test('a relocated moss bed works outside the preset positions', () => {
    const lab = createLab();
    lab.use('clear', 3, 2);
    lab.use('clear', 3, 2);
    for (const z of [4, 5]) lab.use('dig', 1, z);
    lab.use('stone', 2, 5);
    lab.use('roof', 2, 5);
    until(lab, () => lab.totals.produced.moss_fiber === 1);
    expect(lab.tile(2, 5)).toMatchObject({ surface: 'stone', cover: 'roof', damp: true, moss: true });
    expect(mossDrop(lab)).toMatchObject({ x: 2, z: 5 });
    expect(lab.tile(3, 2).moss).toBe(false);
    conserve(lab);
  });

  test('save and reload preserve edits, crops, moving drops and the exact next production', () => {
    const original = createLab('collector');
    const bank = all(original).find((tile) => tile.surface === 'grass' && tile.damp && tile.cover === 'none' && tile.fixture === 'none');
    expect(bank).toBeDefined();
    original.use('seed', bank!.x, bank!.z);
    until(original, () => original.drops.some((drop) => original.tile(drop.x, drop.z).wet));
    const saved = JSON.parse(JSON.stringify(original.save()));
    const loaded = createLab('broken');
    loaded.load(saved);
    expect(loaded.save()).toEqual(saved);
    for (let step = 0; step < Math.round(20 / STEP); step++) {
      original.step();
      loaded.step();
    }
    expect(loaded.save()).toEqual(original.save());
    conserve(loaded);
  });

  test('three layouts run through the quest-free scenario harness deterministically', () => {
    const first = runScenario(farmingLab);
    expect(first.reason).toBe('');
    expect(first.inputs).toBe(3);
    expect(first.steps).toBe(Math.round(3 * 60 / STEP));
    expect(runScenario(farmingLab)).toEqual(first);
  });

  test('the headless runner reports failed facts, thrown rules and logged errors', () => {
    const run = (input: () => { facts: [string, boolean][]; steps: number; state: unknown }) => runScenario({
      name: 'isolated-rule', about: 'A rule with no campaign.', seed: 1, headless: true,
      inputs: [{ name: 'one rule input', run: input }],
    });
    const good = run(() => ({ facts: [['one item', true]], steps: 17, state: { items: 1 } }));
    expect(good).toMatchObject({ passed: true, inputs: 1, steps: 17, reason: '' });
    expect(run(() => ({ facts: [['one item', true]], steps: 17, state: { items: 2 } })).hash).not.toBe(good.hash);
    expect(run(() => ({ facts: [['one item', false]], steps: 17, state: {} })).reason).toBe('input 1, one rule input: one item');
    expect(run(() => { throw new Error('rule refused'); }).reason).toBe('input 1, one rule input: rule refused');
    expect(run(() => {
      console.error('broken rule');
      return { facts: [], steps: 1, state: {} };
    }).reason).toBe('after input 1, one rule input, a rule logged an error: broken rule');
  });
});
