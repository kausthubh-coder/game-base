// The storage panels in the game, in the Gilded Hearth look (docs/ui-look.md, docs/round-nov29/storage.md): small
// paper panels in a gold frame, made of the farm panels' pieces (`fm-*`, from src/game/views/ui-farms.view.ts).
//
// - The storehouse (E at a storehouse): "Storehouse", how many chests and how full, a search box, a Name / Most strip,
//   one row a good with its count in a night well and Take 1, Take 10 and All, and a gold Deposit bag at the foot.
// - A chute (E at any tile of a line): what the line is doing now, a strip Everything / Only these / Everything else,
//   and under Only these a pill for every good, gold when chosen.
//
// The rules are the machines system's store (src/game/machines/store.sim.ts). Panels pause the game while open and
// take Esc before the pause menu does.
import type { ItemId, Systems } from '../api.sim.ts';
import { GOOD_IDS } from '../content/ids.ts';
import type { ChuteLine, StoreApi } from '../machines/store.sim.ts';
import type { GameView } from '../shell/view.ts';
import { sortedStacks, search, type Filter, type SortBy } from '../storage/storage.sim.ts';
import { bookOf } from './book.ts';
import { addStyle } from './theme.ts';

const PAUSE = 'storage-panel';

const STYLE = /* css */ `
.ui-book .st-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px; }
.ui-book .st-search { min-height: 44px; width: min(280px, 100%); padding: 0 18px; border: 0; border-radius: 999px; box-sizing: border-box;
  font: 700 16px/1 var(--ui-font); color: var(--ui-ink); background: var(--ui-paper-light); box-shadow: inset 0 0 0 1px var(--ui-line-strong), inset 0 1px 3px rgb(10 12 20 / 0.12); }
.ui-book .st-search:focus { outline: none; box-shadow: inset 0 0 0 2px var(--ui-gold), 0 0 10px rgb(240 212 138 / 0.45); }
.ui-book .st-rows { display: grid; gap: 8px; max-height: min(46vh, 420px); overflow: auto; padding: 2px 4px; }
.ui-book .st-row { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 14px; padding: 6px 10px; border-radius: 14px; }
.ui-book .st-row:hover { background: rgb(211 188 142 / 0.16); }
.ui-book .st-row > span:nth-child(2) { font: 700 17px/1.2 var(--ui-font); color: var(--ui-ink); }
.ui-book .st-takes { display: inline-flex; gap: 6px; }
.ui-book .st-takes .fm-btn { min-height: 44px; padding: 0 16px; font-size: 14px; }
.ui-book .st-goods { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.ui-book .st-goods button { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 16px 0 6px; border: 0; border-radius: 999px; cursor: pointer;
  font: 700 14px/1 var(--ui-font); color: var(--ui-ink); background: var(--ui-paper-2); box-shadow: inset 0 0 0 1px var(--ui-line-strong); }
.ui-book .st-goods button .fm-well { width: 34px; height: 34px; border-radius: 50%; }
.ui-book .st-goods button[aria-pressed='true'] { color: var(--ui-night); background: linear-gradient(180deg, #f6dfa0, #e2c07a 55%, #cfa863); box-shadow: inset 0 0 0 1px rgb(255 247 220 / 0.7), 0 0 0 1px var(--ui-bronze); }
@media (max-width: 560px) {
  .ui-book .st-row { grid-template-columns: auto 1fr; }
  .ui-book .st-takes { grid-column: 1 / -1; justify-content: flex-end; }
}
`;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string | null)[]): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v);
  }
  for (const kid of kids) if (kid !== null) node.append(kid);
  return node;
};

/** What a chute line is doing, in a few words, as storage.md has them. */
const DOING: Readonly<Record<ChuteLine['status'], string>> = {
  moving: 'Carrying',
  idle: 'Idle',
  full: 'The end chest is full',
  broken: 'No chest at the end',
};

export function install(view: GameView): void {
  const { game } = view;
  const sys = game.systems as Partial<Systems>;
  const book = bookOf(view);
  addStyle(view.root, 'storage', STYLE);
  const store = (): StoreApi | undefined => sys.machines?.store;

  const icon = (name: string): HTMLElement | null => book.art.iconElement(name);
  const nameOf = (id: string): string => sys.items?.get(id as ItemId)?.name ?? id;
  const well = (item: string, count?: number): HTMLElement =>
    el('span', { class: 'fm-well' }, icon(sys.items?.get(item as ItemId)?.icon ?? ''), count !== undefined ? el('b', {}, String(count)) : null);

  let open: { name: string; root: HTMLElement; redraw: () => void } | null = null;

  function show(name: string, root: HTMLElement, redraw: () => void): void {
    close();
    open = { name, root, redraw };
    view.root.append(root);
    view.setPaused(PAUSE, true);
    game.player.busy = true;
    document.exitPointerLock?.();
    redraw();
    game.events.emit('ui.sound', { sound: 'open' });
  }

  function close(): void {
    if (!open) return;
    open.root.remove();
    open = null;
    view.setPaused(PAUSE, false);
    game.player.busy = false;
    book.settle();
    game.events.emit('ui.sound', { sound: 'close' });
  }

  function frame(name: string, label: string): { stage: HTMLElement; panel: HTMLElement } {
    const stage = el('div', { class: 'fm-stage', 'data-panel': name });
    const panel = el('section', { class: 'fm-panel fm-small', role: 'dialog', 'aria-label': label });
    stage.append(panel);
    stage.addEventListener('click', (e) => { if (e.target === stage) close(); });
    return { stage, panel };
  }

  const closeButton = (): HTMLElement => {
    const button = el('button', { class: 'fm-close', type: 'button', 'aria-label': 'Close' }, '×');
    button.addEventListener('click', close);
    return button;
  };

  const strip = <T extends string>(label: string, options: readonly [T, string][], picked: T, pick: (value: T) => void): HTMLElement => {
    const group = el('div', { class: 'fm-strip', role: 'group', 'aria-label': label });
    for (const [value, words] of options) {
      const b = el('button', { type: 'button', 'aria-pressed': String(value === picked), 'data-key': value }, el('i', { class: 'fm-dia', 'aria-hidden': 'true' }), words);
      b.addEventListener('click', () => pick(value));
      group.append(b);
    }
    return group;
  };

  // ---------------------------------------------------------------- the storehouse
  const house = { query: '', sort: 'name' as SortBy };

  function storehousePanel(id: string): void {
    const { stage, panel } = frame('storehouse', 'Storehouse');
    const input = el('input', { class: 'st-search', type: 'search', placeholder: 'Search', 'aria-label': 'Search the storehouse', 'data-key': 'search' });
    input.value = house.query;
    input.addEventListener('input', () => { house.query = input.value; rows(); });
    const list = el('div', { class: 'st-rows', role: 'list' });
    const head = el('small', {});
    const deposit = el('button', { class: 'fm-btn is-gold', type: 'button', 'data-key': 'deposit' }, 'Deposit bag');
    deposit.addEventListener('click', () => { store()?.depositBag(id); rows(); });

    function rows(): void {
      const view = store()?.storehouse(id);
      if (!view) return close();
      head.textContent = `${view.chests.length} ${view.chests.length === 1 ? 'chest' : 'chests'} · ${view.held} of ${view.holds}`;
      const shown = sortedStacks(search(view.stacks, house.query, nameOf), house.sort, nameOf);
      list.replaceChildren(...shown.map((s) => {
        const takes = el('span', { class: 'st-takes' });
        for (const [n, words] of [[1, 'Take 1'], [10, 'Take 10'], [s.count, 'All']] as const) {
          const b = el('button', { class: 'fm-btn', type: 'button', 'data-key': `take-${words === 'All' ? 'all' : n}` }, words);
          b.addEventListener('click', () => { store()?.takeOut(id, s.good, n); rows(); });
          takes.append(b);
        }
        return el('div', { class: 'st-row', role: 'listitem', 'data-item': s.good }, well(s.good, s.count), el('span', {}, nameOf(s.good)), takes);
      }));
      if (!shown.length) list.append(el('p', { class: 'fm-empty' }, view.chests.length ? (house.query ? 'Nothing by that name.' : 'The chests are empty.') : 'No chest within six blocks. Set a chest near it, or chute one to a chest that is.'));
      let bag = 0;
      for (const good of GOOD_IDS) bag += sys.inventory?.count(good) ?? 0;
      deposit.textContent = `Deposit bag · ${bag}`;
      if (!bag || !view.chests.length) deposit.setAttribute('disabled', '');
      else deposit.removeAttribute('disabled');
    }

    const redraw = (): void => {
      panel.replaceChildren(
        el('header', { class: 'fm-head' }, head, el('h2', {}, 'Storehouse'), closeButton()),
        el('div', { class: 'st-tools' }, input, strip('Sort', [['name', 'Name'], ['most', 'Most']] as const, house.sort, (by) => { house.sort = by; redraw(); })),
        list,
        el('div', { class: 'fm-row' }, deposit),
      );
      rows();
    };
    show('storehouse', stage, redraw);
    input.focus();
  }

  // ---------------------------------------------------------------- a chute line's filter
  function chutePanel(lineId: string): void {
    const { stage, panel } = frame('chute', 'Chute');
    const redraw = (): void => {
      const line = store()?.lineOf(lineId);
      if (!line) return close();
      const filter = line.filter;
      const set = (next: Filter<ItemId>): void => { store()?.setFilter(lineId, next); redraw(); };
      const goods = el('div', { class: 'st-goods', role: 'group', 'aria-label': 'Only these goods' });
      if (filter.mode === 'only') {
        for (const good of GOOD_IDS) {
          const on = filter.goods.includes(good);
          const b = el('button', { type: 'button', 'aria-pressed': String(on), 'data-item': good }, well(good), nameOf(good));
          b.addEventListener('click', () => set({ mode: 'only', goods: on ? filter.goods.filter((g) => g !== good) : [...filter.goods, good] }));
          goods.append(b);
        }
      }
      panel.replaceChildren(
        el('header', { class: 'fm-head' }, el('small', {}, `${DOING[line.status]} · ${line.tiles.length} ${line.tiles.length === 1 ? 'tile' : 'tiles'}`), el('h2', {}, 'Chute'), closeButton()),
        el('div', { class: 'fm-row' }, strip('What it carries', [['all', 'Everything'], ['only', 'Only these'], ['else', 'Everything else']] as const, filter.mode, (mode) => {
          set(mode === 'only' ? { mode, goods: filter.mode === 'only' ? filter.goods : [] } : { mode });
        })),
        filter.mode === 'only' ? goods : el('p', { class: 'fm-empty' }, filter.mode === 'all' ? 'It carries any good.' : 'It carries what no other chute from the same chest can take now.'),
      );
    };
    show('chute', stage, redraw);
  }

  game.events.on('ui.open', ({ panel, detail }) => {
    if (panel === 'storehouse' && detail) storehousePanel(detail);
    else if (panel === 'chute' && detail) chutePanel(detail);
  });
  // A chest that fills or empties while the storehouse is open shows it at once.
  game.events.on('chest.changed', () => { if (open?.name === 'storehouse') open.redraw(); });

  window.addEventListener('keydown', (event) => {
    if (!open) return;
    if (event.code === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
      return;
    }
    // Typing in the search box is not a hotkey.
    const target = event.target as HTMLElement | null;
    if (target?.tagName === 'INPUT') event.stopImmediatePropagation();
  }, { capture: true });
}
