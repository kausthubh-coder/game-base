import { expect, test } from 'bun:test';
import { createLab } from './lab.sim.ts';
import { LESSONS, type Lesson } from './meadows.sim.ts';
import { cell } from './board.sim.ts';
const tick = (lab: ReturnType<typeof createLab>, n = 600) => {
  for (let i = 0; i < n; i++) lab.step();
};
for (const name of Object.keys(LESSONS) as Lesson[]) {
  test(name + ' responds to the build and its physical good can be recovered', () => {
    const w = createLab(name),
      l = LESSONS[name];
    tick(w, 320);
    expect(w.totals.produced[l.item]).toBe(0);
    w.use(l.tool, l.x, l.z);
    for (let i = 0; i < 600 && !w.totals.produced[l.item]; i++) w.step();
    expect(w.totals.produced[l.item]).toBeGreaterThan(0);
    const d = w.drops.find((d) => d.item === l.item)!;
    expect(d).toBeDefined();
    w.use('gather', d.x, d.z);
    expect(w.bag[l.item]).toBeGreaterThan(0);
    const resumed = createLab();
    resumed.load(JSON.parse(JSON.stringify(w.save())));
    tick(resumed, 140);
    tick(w, 140);
    expect(resumed.save()).toEqual(w.save());
  });
}
test('an incomplete carrot fence is walked around; a closed one leaves reusable bait', () => {
  const w = createLab('bait');
  w.use('carrot', 4, 2);
  for (const [x, z] of [
    [5, 2],
    [4, 1],
    [4, 3],
    [3, 2],
  ])
    w.use('fence', x, z);
  tick(w);
  expect(w.tile(4, 2).plant).toBe('carrot');
  expect(w.totals.produced.copper).toBeGreaterThan(0);
  expect(w.events.find((e) => e.item === 'copper')!.origin).not.toBe(cell(4, 2));
  w.use('clear', 3, 2);
  tick(w);
  expect(w.tile(4, 2).plant).toBe('none');
  expect(w.events.some((e) => e.at === cell(4, 2) && e.item === 'copper')).toBe(true);
});
test('light repels a burrower from otherwise reachable roots', () => {
  const w = createLab('bait');
  w.use('lamp', 4, 1);
  w.use('carrot', 4, 2);
  tick(w);
  expect(w.totals.produced.copper).toBe(0);
  w.use('clear', 4, 1);
  tick(w);
  expect(w.totals.produced.copper).toBe(1);
});
test('a lit gearling pit gives nothing until dark; a pusher releases the next run', () => {
  const w = createLab('pit');
  w.use('lamp', 4, 2);
  w.use('wheel', 1, 3);
  tick(w);
  expect(w.totals.produced.gear_spring).toBe(0);
  w.use('clear', 4, 2);
  tick(w);
  expect(w.totals.produced.gear_spring).toBe(1);
  w.use('gather', 4, 3);
  tick(w);
  expect(w.totals.produced.gear_spring).toBe(1);
  w.use('pusher', 4, 2);
  tick(w);
  expect(w.totals.produced.gear_spring).toBe(2);
});
test('a dry berry hedge and an empty hive produce nothing', () => {
  const fox = createLab('hedge');
  fox.use('hedge', 7, 1);
  tick(fox);
  expect(fox.bag.carrot_seeds).toBe(0);
  expect(fox.totals.produced.carrot_seeds).toBe(0);
  const bee = createLab('apiary');
  for (const [x, z] of [
    [5, 2],
    [6, 3],
    [4, 4],
  ])
    bee.use('clear', x, z);
  bee.use('hive', 3, 2);
  tick(bee);
  expect(bee.totals.produced.honey).toBe(0);
});
test('Dax carries a real harvest to the stove before Hobb can bake', () => {
  const w = createLab('kitchen');
  w.use('stove', 5, 2);
  for (let n = 0; n < 400 && !w.save().hauled; n++) w.step();
  const carried = w.save().hauled!;
  expect(carried.item).toBe('wheat');
  expect(w.totals.kitchen.wheat).toBe(0);
  const restored = createLab('kitchen');
  restored.load(w.save());
  tick(restored);
  const used = restored.events.find((e) => e.kind === 'kitchen' && e.id === carried.id)!;
  expect(used.origin).toBe(cell(1, 2));
  expect(used.at).not.toBe(used.origin);
  expect(restored.totals.produced.bread).toBeGreaterThan(0);
});
test('old Mossling saves resume with new counters initialized', () => {
  const old = createLab('open');
  tick(old, 90);
  const data = JSON.parse(JSON.stringify(old.save()));
  delete data.actors;
  delete data.hasMossling;
  delete data.hauled;
  for (const t of data.tiles) {
    delete t.plant;
    delete t.furrow;
  }
  delete data.totals.kitchen;
  for (const c of Object.values(data.totals) as Record<string, number>[]) delete c.copper;
  const w = createLab('open');
  w.load(data);
  expect(w.totals.produced.copper).toBe(0);
  expect(w.hasMossling).toBe(true);
  expect(w.tile(1, 1).plant).toBe('none');
  expect(w.totals.produced.moss_fiber).toBe(old.totals.produced.moss_fiber);
});

test('a fly sheds at the lamp even when the player removes the collector', () => {
  const w = createLab('trap');
  w.use('clear', 4, 3);
  w.use('lamp', 4, 2);
  tick(w);
  expect(w.totals.produced.glow_dust).toBe(1);
  expect(w.totals.chest.glow_dust).toBe(0);
  w.use('gather', 4, 2);
  expect(w.bag.glow_dust).toBe(1);
});

test('a fed fox returns both seeds, and Bramble can unearth each brass piece only once', () => {
  const fox = createLab('hedge');
  fox.use('hedge', 1, 2);
  tick(fox);
  expect(
    fox.drops
      .filter((d) => d.x === 7 && d.z === 4)
      .map((d) => d.item)
      .sort(),
  ).toEqual(['carrot_seeds', 'sunroot_seeds']);
  const furrow = createLab('furrow');
  tick(furrow);
  const brass = furrow.drops.find((d) => d.item === 'old_brass')!;
  expect(furrow.tile(brass.x, brass.z).furrow).toBe(true);
  furrow.use('gather', brass.x, brass.z);
  const resumed = createLab('furrow');
  resumed.load(furrow.save());
  tick(resumed, 900);
  expect(resumed.bag.old_brass).toBe(1);
  expect(resumed.totals.produced.old_brass).toBe(1);
});
