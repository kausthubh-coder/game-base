import { describe, expect, test } from 'bun:test';
import {
  CHESTS,
  CHUTE,
  add,
  count,
  createChest,
  createInventory,
  deposit,
  depositAll,
  merged,
  newChute,
  remove,
  room,
  search,
  setFilter,
  sortedStacks,
  stepChutes,
  steps,
  takeFrom,
  total,
  transfer,
  travel,
  type ChuteLink,
  type Inventory,
} from './storage.sim.ts';

type G = 'wheat' | 'quill' | 'honey';
const NAMES: Record<G, string> = { wheat: 'Wheat', quill: 'Quill', honey: 'Honey' };
const nameOf = (g: G) => NAMES[g];
const run = (links: ChuteLink<G>[], seconds: number) => {
  for (let i = 0; i < steps(seconds); i++) stepChutes(links);
};
const all = (...invs: Inventory<G>[]) => invs.reduce((n, inv) => n + total(inv), 0);

describe('inventory', () => {
  test('a small chest holds 40 and a big chest 400 goods of any kind', () => {
    const small = createChest<G>('small'),
      big = createChest<G>('big');
    expect(small.capacity).toBe(CHESTS.small.holds);
    expect(big.capacity).toBe(400);
    expect(add(small, 'wheat', 30)).toBe(30);
    expect(add(small, 'quill', 30)).toBe(10);
    expect(total(small)).toBe(40);
    expect(room(small)).toBe(0);
    expect(add(small, 'honey', 1)).toBe(0);
  });

  test('one stack per good in the order first put in; an emptied stack goes', () => {
    const inv = createInventory<G>(100);
    add(inv, 'quill', 3);
    add(inv, 'wheat', 5);
    add(inv, 'quill', 2);
    expect(inv.stacks).toEqual([
      { good: 'quill', count: 5 },
      { good: 'wheat', count: 5 },
    ]);
    expect(remove(inv, 'quill', 9)).toBe(5);
    expect(inv.stacks).toEqual([{ good: 'wheat', count: 5 }]);
    expect(remove(inv, 'honey', 1)).toBe(0);
    expect(count(inv, 'wheat')).toBe(5);
  });

  test('a transfer moves only what one has and the other has room for', () => {
    const a = createInventory<G>(100),
      b = createInventory<G>(4);
    add(a, 'wheat', 10);
    expect(transfer(a, b, 'wheat', 8)).toBe(4);
    expect(count(a, 'wheat')).toBe(6);
    expect(transfer(a, b, 'wheat', 8)).toBe(0);
  });

  test('stacks sort by name or most first, and search by name ignoring case', () => {
    const stacks = [
      { good: 'wheat' as G, count: 2 },
      { good: 'honey' as G, count: 9 },
      { good: 'quill' as G, count: 2 },
    ];
    expect(sortedStacks(stacks, 'name', nameOf).map((s) => s.good)).toEqual(['honey', 'quill', 'wheat']);
    expect(sortedStacks(stacks, 'most', nameOf).map((s) => s.good)).toEqual(['honey', 'quill', 'wheat']);
    expect(search(stacks, 'HE', nameOf).map((s) => s.good)).toEqual(['wheat']);
    expect(search(stacks, '  ', nameOf)).toHaveLength(3);
  });
});

describe('chutes', () => {
  test('a chute moves 2 goods a second and they arrive after crossing it', () => {
    const from = createChest<G>('small'),
      to = createChest<G>('small');
    add(from, 'wheat', 20);
    const link: ChuteLink<G> = { chute: newChute<G>(), from, to, length: 4 };
    run([link], 5);
    // 10 taken in 5 s; the ones inside the chute are still on their way.
    expect(count(from, 'wheat')).toBe(20 - 5 * CHUTE.rate);
    expect(count(to, 'wheat') + link.chute.carrying.length).toBe(10);
    expect(travel(4)).toBe(steps(1));
    run([link], 10);
    expect(count(to, 'wheat')).toBe(20);
    expect(link.chute.status).toBe('idle');
  });

  test('an Only filter carries its goods and leaves the rest', () => {
    const from = createChest<G>('small'),
      to = createChest<G>('small');
    add(from, 'quill', 3);
    add(from, 'wheat', 3);
    const chute = newChute<G>();
    setFilter(chute, { mode: 'only', goods: ['wheat'] });
    run([{ chute, from, to, length: 2 }], 10);
    expect(to.stacks).toEqual([{ good: 'wheat', count: 3 }]);
    expect(from.stacks).toEqual([{ good: 'quill', count: 3 }]);
  });

  test('two chutes sort a mixed chest: Only wheat one way, Everything else the other', () => {
    const from = createChest<G>('small'),
      grain = createChest<G>('big'),
      rest = createChest<G>('small');
    for (let k = 0; k < 6; k++) {
      add(from, 'wheat', 2);
      add(from, 'quill', 1);
      add(from, 'honey', 1);
    }
    const only = newChute<G>({ mode: 'only', goods: ['wheat'] });
    const other = newChute<G>({ mode: 'else' });
    run(
      [
        { chute: other, from, to: rest, length: 3 },
        { chute: only, from, to: grain, length: 3 },
      ],
      20,
    );
    expect(grain.stacks).toEqual([{ good: 'wheat', count: 12 }]);
    expect(count(rest, 'wheat')).toBe(0);
    expect(count(rest, 'quill') + count(rest, 'honey')).toBe(12);
    expect(total(from)).toBe(0);
  });

  test('when the filtered chest is full, Everything else takes the overflow', () => {
    const from = createChest<G>('small'),
      grain = createInventory<G>(5),
      rest = createChest<G>('small');
    add(from, 'wheat', 12);
    run(
      [
        { chute: newChute<G>({ mode: 'only', goods: ['wheat'] }), from, to: grain, length: 2 },
        { chute: newChute<G>({ mode: 'else' }), from, to: rest, length: 2 },
      ],
      20,
    );
    expect(count(grain, 'wheat')).toBe(5);
    expect(count(rest, 'wheat')).toBe(7);
  });

  test('a chute into a full chest stops, and nothing is lost', () => {
    const from = createChest<G>('small'),
      to = createInventory<G>(3);
    add(from, 'honey', 10);
    const link: ChuteLink<G> = { chute: newChute<G>(), from, to, length: 6 };
    run([link], 10);
    expect(count(to, 'honey')).toBe(3);
    expect(count(from, 'honey')).toBe(7);
    expect(link.chute.carrying).toHaveLength(0);
    expect(link.chute.status).toBe('full');
    // Room again: it carries on.
    remove(to, 'honey', 3);
    run([link], 10);
    expect(count(to, 'honey')).toBe(3);
    // The three taken out by hand, and the rest still in the two chests.
    expect(all(from, to) + 3).toBe(10);
  });

  test('a broken line hands what it carries back to its chest', () => {
    const from = createChest<G>('small'),
      to = createChest<G>('small');
    add(from, 'wheat', 6);
    const link: ChuteLink<G> = { chute: newChute<G>(), from, to, length: 8 };
    run([link], 1.2);
    expect(link.chute.carrying.length).toBeGreaterThan(0);
    link.to = null;
    run([link], 3);
    expect(link.chute.status).toBe('broken');
    expect(link.chute.carrying).toHaveLength(0);
    expect(all(from, to)).toBe(6);
  });

  test('the same chutes and goods step the same way every time', () => {
    const once = () => {
      const from = createChest<G>('big'),
        a = createChest<G>('small'),
        b = createChest<G>('small');
      for (const g of ['wheat', 'quill', 'honey', 'wheat'] as G[]) add(from, g, 11);
      const links: ChuteLink<G>[] = [
        { chute: newChute<G>({ mode: 'only', goods: ['quill', 'honey'] }), from, to: a, length: 5 },
        { chute: newChute<G>({ mode: 'else' }), from, to: b, length: 2 },
      ];
      run(links, 13.35);
      return JSON.stringify([from, a, b, links.map((l) => l.chute)]);
    };
    expect(once()).toBe(once());
  });
});

describe('storehouse network', () => {
  const three = () => {
    const near = createChest<G>('small'),
      mid = createChest<G>('small'),
      far = createChest<G>('big');
    add(near, 'wheat', 5);
    add(mid, 'quill', 4);
    add(far, 'wheat', 30);
    add(far, 'honey', 2);
    return [near, mid, far];
  };

  test('merges every linked chest into one count per good', () => {
    expect(merged(three())).toEqual([
      { good: 'wheat', count: 35 },
      { good: 'quill', count: 4 },
      { good: 'honey', count: 2 },
    ]);
  });

  test('takes from the nearest chest that has the good first', () => {
    const [near, mid, far] = three();
    expect(takeFrom([near, mid, far], 'wheat', 10)).toBe(10);
    expect(count(near, 'wheat')).toBe(0);
    expect(count(far, 'wheat')).toBe(25);
    expect(takeFrom([near, mid, far], 'honey', 99)).toBe(2);
  });

  test('a deposit goes where the good already is, then to the first chest with room', () => {
    const [near, mid, far] = three();
    expect(deposit([near, mid, far], 'honey', 3)).toBe(3);
    expect(count(far, 'honey')).toBe(5);
    add(near, 'quill', 35);
    expect(deposit([near, mid, far], 'quill', 40)).toBe(40);
    // mid held quill and had 36 room; the other 4 went to the first chest with room, far.
    expect(count(mid, 'quill')).toBe(40);
    expect(count(far, 'quill')).toBe(4);
  });

  test('deposit-all empties the bag as far as room allows and keeps the rest', () => {
    const a = createInventory<G>(10),
      b = createInventory<G>(10);
    add(b, 'quill', 1);
    const bag: Record<G, number> = { wheat: 12, quill: 3, honey: 0 };
    expect(depositAll([a, b], bag)).toBe(15);
    expect(bag).toEqual({ wheat: 0, quill: 0, honey: 0 });
    expect(count(b, 'quill')).toBe(4);
    // 4 room left in b: 4 of the 5 wheat go, and the honey stays.
    const full: Record<G, number> = { wheat: 5, quill: 0, honey: 1 };
    expect(depositAll([a, b], full)).toBe(4);
    expect(full).toEqual({ wheat: 1, quill: 0, honey: 1 });
  });
});
