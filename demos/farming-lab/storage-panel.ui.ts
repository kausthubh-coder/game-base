// The lab's two storage panels (docs/round-nov29/storage.md): a chute's filter, and the storehouse's one inventory
// over every chest it links. Small paper panels in a gold frame, per docs/ui-look.md. Every button plays a stroke.
import { isChest } from '../../src/game/farming-lab/board.sim.ts';
import { storeOf } from '../../src/game/farming-lab/goods.sim.ts';
import type { Lab } from '../../src/game/farming-lab/lab.sim.ts';
import { ITEMS, type Item } from '../../src/game/farming-lab/state.sim.ts';
import { chuteOf, lineOf, network } from '../../src/game/farming-lab/storage.sim.ts';
import type { Stroke } from '../../src/game/farming-lab/strokes.sim.ts';
import type { ChuteStatus, Filter } from '../../src/game/storage/chute.sim.ts';
import { room, search, sortedStacks, total, type SortBy } from '../../src/game/storage/inventory.sim.ts';
import { merged } from '../../src/game/storage/network.sim.ts';

const nameOf = (g: Item) => ITEMS[g];
const GOODS = Object.keys(ITEMS) as Item[];
export const FILTER_LABEL = (f: Filter<Item>) =>
  f.mode === 'all'
    ? 'Everything'
    : f.mode === 'else'
      ? 'Everything else'
      : f.goods.length
        ? `Only ${f.goods.map((g) => nameOf(g).toLowerCase()).join(', ')}`
        : 'Only (nothing picked)';
export const STATUS_LABEL: Record<ChuteStatus, string> = {
  idle: 'Waiting for goods',
  moving: 'Carrying',
  full: 'End chest full',
  broken: 'No chest at the end',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
}
function pill(text: string, pressed: boolean | null, onClick: () => void, label?: string) {
  const b = el('button', 'pill', text);
  b.type = 'button';
  if (pressed !== null) b.setAttribute('aria-pressed', String(pressed));
  if (label) b.setAttribute('aria-label', label);
  b.addEventListener('click', onClick);
  return b;
}

export function createStoragePanel(
  host: HTMLElement,
  lab: () => Lab,
  stroke: (st: Stroke) => void,
) {
  const panel = el('aside', 'lab-panel');
  panel.id = 'storage-panel';
  panel.hidden = true;
  panel.setAttribute('aria-labelledby', 'storage-title');
  const close = pill('×', null, () => hide(), 'Close');
  close.className = 'close';
  const title = el('h2');
  title.id = 'storage-title';
  const sub = el('p', 'sub');
  const body = el('div', 'body');
  panel.append(close, title, sub, body);
  host.append(panel);
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      hide();
    }
  });

  let tile = -1,
    kind: 'chute' | 'store' | null = null,
    query = '',
    sort: SortBy = 'most',
    drawn = '';

  // The storehouse's fixed parts: the search box and the sort strip stay put while the list redraws.
  const searchBox = el('input');
  searchBox.type = 'search';
  searchBox.placeholder = 'Search goods';
  searchBox.setAttribute('aria-label', 'Search goods');
  searchBox.addEventListener('input', () => {
    query = searchBox.value;
    update();
  });
  const sortStrip = el('div', 'strip');
  sortStrip.setAttribute('role', 'group');
  sortStrip.setAttribute('aria-label', 'Sort');
  const sorts: [SortBy, string][] = [
    ['most', 'Most'],
    ['name', 'Name'],
  ];
  const sortButtons = sorts.map(([by, text]) =>
    pill(text, by === sort, () => {
      sort = by;
      for (const [k, b] of sortButtons.entries()) b.setAttribute('aria-pressed', String(sorts[k][0] === sort));
      update();
    }),
  );
  sortStrip.append(...sortButtons);
  const tools = el('div', 'tools');
  tools.append(searchBox, sortStrip);
  const list = el('ul', 'goods');
  const foot = el('div', 'foot');

  function show(at: number) {
    const part = lab().s.tiles[at]?.part;
    tile = at;
    kind = part === 'chute' ? 'chute' : part === 'storehouse' ? 'store' : null;
    if (!kind) return hide();
    drawn = '';
    body.replaceChildren();
    if (kind === 'store') {
      query = searchBox.value = '';
      body.append(tools, list, foot);
    }
    panel.hidden = false;
    update();
    (kind === 'store' ? searchBox : close).focus({ preventScroll: true });
  }
  function hide() {
    if (panel.hidden) return;
    panel.hidden = true;
    tile = -1;
    kind = null;
    document.getElementById('scene')?.focus({ preventScroll: true });
  }

  /** Redraws what changed. Called every tenth of a second by the page. */
  function update() {
    if (panel.hidden || !kind) return;
    const l = lab();
    const part = l.s.tiles[tile]?.part;
    if ((kind === 'chute' && part !== 'chute') || (kind === 'store' && part !== 'storehouse')) return hide();
    if (kind === 'chute') chute(l);
    else store(l);
  }

  function chute(l: Lab) {
    const c = chuteOf(l.run, tile);
    if (!c) return hide();
    const line = lineOf(l.run, tile);
    const f = c.filter;
    title.textContent = 'Chute';
    sub.textContent = `${line ? `${line.tiles.length} tile${line.tiles.length === 1 ? '' : 's'} · ` : 'No chest behind it · '}${STATUS_LABEL[line ? c.status : 'broken']}${c.carrying.length ? ` · ${c.carrying.length} inside` : ''}`;
    const key = JSON.stringify(f);
    if (key === drawn) return;
    drawn = key;
    const set = (filter: Filter<Item>) => stroke({ tool: 'filter', tiles: [tile], filter });
    const modes = el('div', 'strip');
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', 'What it carries');
    const picked = f.mode === 'only' ? f.goods : [];
    modes.append(
      pill('Everything', f.mode === 'all', () => set({ mode: 'all' })),
      pill('Only these', f.mode === 'only', () => set({ mode: 'only', goods: picked })),
      pill('Everything else', f.mode === 'else', () => set({ mode: 'else' })),
    );
    const help = el(
      'p',
      'help',
      f.mode === 'else'
        ? 'Takes what no other chute from the same chest can: the rest, and the overflow.'
        : f.mode === 'only'
          ? 'Pick the goods it carries.'
          : 'Carries any good.',
    );
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.key : undefined;
    body.replaceChildren(modes, help);
    if (f.mode === 'only') {
      const chips = el('div', 'chips');
      for (const g of GOODS)
        chips.append(
          pill(nameOf(g), picked.includes(g), () =>
            set({ mode: 'only', goods: picked.includes(g) ? picked.filter((x) => x !== g) : [...picked, g] }),
          ),
        );
      body.append(chips);
    }
    for (const b of body.querySelectorAll<HTMLElement>('button')) b.dataset.key = b.textContent ?? '';
    if (focused) body.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
  }

  function store(l: Lab) {
    const chests = network(l.run, tile).filter((i) => isChest(l.s.tiles[i].part));
    const invs = chests.map((i) => storeOf(l.run, i));
    const held = invs.reduce((n, inv) => n + total(inv), 0),
      space = invs.reduce((n, inv) => n + inv.capacity, 0);
    title.textContent = 'Storehouse';
    sub.textContent = chests.length
      ? `${chests.length} chest${chests.length === 1 ? '' : 's'} · ${held} of ${space}`
      : 'No chest within 6 tiles';
    const rows = search(sortedStacks(merged(invs), sort, nameOf), query, nameOf);
    const bag = GOODS.filter((g) => l.s.bag[g] > 0);
    const carry = bag.reduce((n, g) => n + l.s.bag[g], 0);
    const free = invs.reduce((n, inv) => n + room(inv), 0);
    const key = JSON.stringify([rows, bag.map((g) => l.s.bag[g]), free, query, sort]);
    if (key === drawn) return;
    drawn = key;
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.key : undefined;
    const items = rows.map((s) => {
      const li = el('li');
      const well = el('span', 'well', String(s.count));
      const name = el('span', 'name', nameOf(s.good));
      const take = (n: number | undefined, text: string) => {
        const b = pill(text, null, () => stroke({ tool: 'withdraw', item: s.good, count: n, tiles: [tile] }),
          `Take ${n ?? 'all'} ${nameOf(s.good).toLowerCase()}`);
        b.dataset.key = `${s.good}:${text}`;
        return b;
      };
      li.append(well, name, take(1, '1'), take(10, '10'), take(undefined, 'All'));
      return li;
    });
    if (!items.length) items.push(el('li', 'empty', held ? 'No goods match.' : 'Nothing stored yet.'));
    list.replaceChildren(...items);
    const deposit = pill(carry ? `Deposit bag · ${carry}` : 'Bag is empty', null, () => stroke({ tool: 'deposit', tiles: [tile] }));
    deposit.classList.add('primary');
    deposit.dataset.key = 'deposit';
    deposit.disabled = !carry || !free;
    const inBag = el('p', 'bag', carry ? bag.map((g) => `${l.s.bag[g]} ${nameOf(g)}`).join(' · ') : 'Take goods to fill the bag.');
    foot.replaceChildren(inBag, deposit);
    if (focused) panel.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
  }

  return {
    show,
    hide,
    update,
    get open() {
      return panel.hidden ? -1 : tile;
    },
  };
}
