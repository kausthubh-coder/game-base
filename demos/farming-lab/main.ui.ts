// The Farming Lab page: every lesson meadow and the open meadow on the lab's rules, in the old page's look.
// Click a tile to use the chosen tool; each click is one stroke. The tags over the board show the creatures'
// moods, what each chest holds, and each living farm's rate.
import { LIGHT_LAMP, LIGHT_SUN, WIDTH, DEPTH, cell, hasMoss, isChest, point, toward } from '../../src/game/farming-lab/board.sim.ts';
import { findFarms } from '../../src/game/farming-lab/farms.sim.ts';
import {
  clearOfMarker,
  guideSteps,
  guideText,
  guidedClick,
  restoreOnLoad,
  savedStep,
  waitHint,
  type GuideStep,
  type SavedMeadow,
  watchText,
} from '../../src/game/farming-lab/guide.sim.ts';
import { capacity, stored } from '../../src/game/farming-lab/goods.sim.ts';
import { createLab, type Lab } from '../../src/game/farming-lab/lab.sim.ts';
import { MEADOWS, PLACES, type PlaceId, type Tier } from '../../src/game/farming-lab/meadows.sim.ts';
import { ITEMS, type Dial, type Item, type Mood } from '../../src/game/farming-lab/state.sim.ts';
import type { Stroke } from '../../src/game/farming-lab/strokes.sim.ts';
import { counted } from '../../src/game/farming-lab/tiers.sim.ts';
import { STEP } from '../../src/game/kernel.sim.ts';
import { FONTS, TOKENS } from '../../src/game/uiview/theme.ts';
import { LEVELS, levelOf } from '../../src/content/quality.ts';
import { rateTagLayout } from './tag-layout.view.ts';
import { createLabView } from './scene.view.ts';
import { FILTER_LABEL, STATUS_LABEL, createStoragePanel } from './storage-panel.ui.ts';
import { chuteLines, network } from '../../src/game/farming-lab/storage.sim.ts';
import './lab.css';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const style = document.createElement('style');
style.textContent = FONTS('./') + TOKENS;
document.head.append(style);

/** A tool: what one click on a tile plays. */
interface ToolInfo {
  id: string;
  label: string;
  hint: string;
  group: string;
  stroke(i: number): Stroke | null;
}
const one = (tool: Stroke['tool'], extra: Partial<Stroke> = {}) => (i: number) => ({ tool, tiles: [i], ...extra });
const part = (p: NonNullable<Stroke['part']>, extra: Partial<Stroke> = {}) => one('part', { part: p, ...extra });
const TOOLS: ToolInfo[] = [
  { id: 'dig', label: 'Dig', hint: 'Turn a tile into ditch. Water runs level or down, 10 tiles from its source.', group: 'Ground', stroke: one('dig') },
  { id: 'deepen', label: 'Deepen', hint: 'Lower a tile by one. A drop lets water reach on, and goods roll down.', group: 'Ground', stroke: one('deepen') },
  { id: 'mound', label: 'Mound', hint: 'Raise a tile by one.', group: 'Ground', stroke: one('mound') },
  { id: 'stone', label: 'Stone', hint: 'Lay a stone slab. Damp stone with no light grows moss.', group: 'Ground', stroke: one('stone') },
  { id: 'sow', label: 'Sow wheat', hint: 'Sow damp soil in sun. In a dry ditch it makes a furrow.', group: 'Ground', stroke: one('sow') },
  { id: 'thistle', label: 'Thistles', hint: 'Plant thistles for the Thistlehog. They are flowers to bees too.', group: 'Ground', stroke: one('plant', { plant: 'thistle' }) },
  { id: 'carrot', label: 'Carrot', hint: 'Plant a root. A Burrower smells it within 6.', group: 'Ground', stroke: one('plant', { plant: 'carrot' }) },
  { id: 'flower', label: 'Flowers', hint: 'Flowers on damp soil in sun keep bees.', group: 'Ground', stroke: one('plant', { plant: 'flower' }) },
  { id: 'hedge', label: 'Hedge', hint: 'A berry hedge on damp soil in sun feeds a fox.', group: 'Ground', stroke: one('plant', { plant: 'hedge' }) },
  { id: 'roof', label: 'Roof', hint: 'Shade one tile.', group: 'Light', stroke: one('roof') },
  { id: 'hatch', label: 'Hatch', hint: 'A roof that a pull shuts for 3 s.', group: 'Light', stroke: one('hatch') },
  { id: 'lamp', label: 'Lamp', hint: 'Lights 2 tiles round it. By night it draws lanternflies.', group: 'Light', stroke: part('lamp') },
  { id: 'fence', label: 'Fence', hint: 'Stops walkers. Goods and water pass.', group: 'Paths', stroke: part('fence') },
  { id: 'post', label: 'Post', hint: 'A creature scratches on it. Wren walks between two.', group: 'Paths', stroke: part('post') },
  { id: 'bridge', label: 'Bridge', hint: 'Walkers cross a ditch; water and goods pass under.', group: 'Paths', stroke: part('bridge') },
  { id: 'chest', label: 'Chest', hint: 'Takes goods at its mouth, the level tile it faces. Holds 40.', group: 'Moving', stroke: part('chest') },
  { id: 'bigchest', label: 'Big chest', hint: 'A chest that holds 400.', group: 'Moving', stroke: part('bigchest') },
  {
    id: 'chute',
    label: 'Chute',
    hint: 'Carries goods from the chest behind it to the chest at its end, 2 a second. On a chute it turns it. Click a chute to set its filter.',
    group: 'Moving',
    stroke: (i) => (lab.s.tiles[i].part === 'chute' ? { tool: 'turn', tiles: [i] } : { tool: 'part', part: 'chute', tiles: [i] }),
  },
  {
    id: 'storehouse',
    label: 'Storehouse',
    hint: 'Links the chests within 6 tiles, and chests chuted to them, into one store. Click it to search, take and deposit.',
    group: 'Moving',
    stroke: part('storehouse'),
  },
  { id: 'gate', label: 'Floodgate', hint: 'A gate in a ditch. A pull opens it for 3 s.', group: 'Moving', stroke: part('gate') },
  { id: 'clock', label: 'Water clock', hint: 'In flowing water it tips every 12 s, clacks, and knocks gates and hatches beside it.', group: 'Moving', stroke: part('clock', { period: 12 }) },
  { id: 'wheel', label: 'Waterwheel', hint: 'Turns in flowing water. Gearlings hear it.', group: 'Moving', stroke: part('wheel') },
  { id: 'beebox', label: 'Bee box', hint: 'Home for 2 bees, with 3 flowers within 4.', group: 'Moving', stroke: part('beebox') },
  { id: 'stove', label: 'Stove', hint: 'Where Hobb bakes, from the chest beside it.', group: 'Moving', stroke: part('stove') },
  { id: 'table', label: 'Table', hint: 'Where bread waits.', group: 'Moving', stroke: part('table') },
  { id: 'gather', label: 'Pick up', hint: 'Pick up a loose good, cut ripe wheat, or take from a chest.', group: 'Hand', stroke: (i) => gatherAt(i) },
  { id: 'put', label: 'Put', hint: 'Put the wheat in your bag into a chest.', group: 'Hand', stroke: one('put', { item: 'wheat' }) },
  { id: 'pull', label: 'Pull', hint: 'Open a floodgate or shut a hatch for 3 s.', group: 'Hand', stroke: one('pull') },
  { id: 'lever', label: 'Lever', hint: 'Hold a gate open or a hatch shut, until you lever it again.', group: 'Hand', stroke: one('lever') },
  { id: 'set', label: 'Set clock', hint: 'Set a water clock to 6, 12 or 24 s.', group: 'Hand', stroke: one('set') },
  { id: 'shove', label: 'Shove', hint: 'Push a creature or good one tile, into water if any is beside it.', group: 'Hand', stroke: (i) => ({ tool: 'shove', tiles: [i], face: shoveWay(i) }) },
  { id: 'clear', label: 'Clear', hint: 'Lift a part, a cover or a plant, or fill a ditch.', group: 'Hand', stroke: one('clear') },
  { id: 'inspect', label: 'Look', hint: 'Read a tile: water, light, surface, flow.', group: 'Hand', stroke: () => null },
];

const places = [...(Object.keys(MEADOWS) as PlaceId[]), 'open', 'sorting'] as PlaceId[];
const storageKey = 'game-base.farming-lab.v3';
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
const asked = new URLSearchParams(location.search);
const remembered = asked.get('farm') ?? read(storageKey) ?? 'moss';
let place: PlaceId = places.includes(remembered as PlaceId) ? (remembered as PlaceId) : 'moss';
let build: Tier | 'none' = (['V1', 'V2', 'V3'] as const).find((t) => t === asked.get('build')) ?? 'none';
let lab: Lab = createLab(place, build);
let tool = TOOLS[0];
let inspected = { x: 7, z: 5 },
  focused = false,
  fast = asked.get('speed') === '4';
let messageUntil = 0,
  nextRender = 0;

function gatherAt(i: number): Stroke {
  const t = lab.s.tiles[i];
  if (lab.s.goods.some((g) => g.at === i)) return { tool: 'pickup', tiles: [i] };
  if (isChest(t.part) || t.part === 'table') return { tool: 'take', tiles: [i] };
  return { tool: 'harvest', tiles: [i] };
}
function shoveWay(i: number) {
  for (let d = 0; d < 4; d++) {
    const j = toward(i, d);
    if (j >= 0 && lab.run.land.water[j] && lab.run.land.flow[j] >= 0) return d;
  }
  return 0;
}

// The farm menu, the builds, the sun dial and the speed.
const menu = $<HTMLSelectElement>('layout');
for (const id of places) menu.append(new Option(PLACES[id].name, id));
const dial = $<HTMLSelectElement>('dial');
function persist() {
  try {
    localStorage.setItem(storageKey, place);
    localStorage.setItem(`${storageKey}.${place}`, JSON.stringify({ build, state: lab.save(), guide: stepAt }));
  } catch {
    /* The meadow still plays when browser storage is unavailable. */
  }
}
/** The saved meadow of a place, or null. */
function savedOf(which: PlaceId): (SavedMeadow & { state: unknown }) | null {
  try {
    return JSON.parse(read(`${storageKey}.${which}`) ?? 'null');
  } catch {
    return null;
  }
}
function open(which: PlaceId, tier: Tier | 'none', restore: boolean) {
  panel.hide();
  place = which;
  build = tier;
  lab = createLab(which, tier);
  let guideAt = 0;
  const saved = restore ? savedOf(which) : null;
  if (saved)
    try {
      const was = (saved.build ?? 'none') as Tier | 'none';
      lab = createLab(which, was);
      lab.load(saved.state as never);
      build = was;
      guideAt = saved.guide ?? 0;
    } catch {
      lab = createLab(which, tier);
      build = tier;
    }
  menu.value = which;
  dial.value = lab.s.dial;
  startGuide(guideAt);
  $('feedback').hidden = true;
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-build]')) {
    b.setAttribute('aria-pressed', String(b.dataset.build === build));
    // The open meadow has no reference builds.
    b.hidden = !(which in MEADOWS);
  }
  const url = new URL(location.href);
  url.searchParams.set('farm', which);
  if (build === 'none') url.searchParams.delete('build');
  else url.searchParams.set('build', build);
  history.replaceState(null, '', url);
  nextRender = 0;
}
menu.addEventListener('change', () => {
  persist();
  open(menu.value as PlaceId, 'none', true);
});
dial.addEventListener('change', () => lab.setDial(dial.value as Dial));
$('speed').addEventListener('click', () => {
  fast = !fast;
  $('speed').setAttribute('aria-pressed', String(fast));
});
const confirm = $<HTMLDialogElement>('confirm-reset');
let pending: Tier | 'none' = 'none';
const ask = (tier: Tier | 'none') => {
  pending = tier;
  confirm.showModal();
};
$('restart').addEventListener('click', () => ask('none'));
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-build]'))
  b.addEventListener('click', () => ask(b.dataset.build as Tier));
confirm.addEventListener('close', () => {
  if (confirm.returnValue !== 'reset') return;
  open(place, pending, false);
  persist();
});

// The tools, in their five groups.
const buttons = new Map<string, HTMLButtonElement>();
let group = '';
for (const t of TOOLS) {
  if (t.group !== group) {
    group = t.group;
    const label = document.createElement('span');
    label.className = 'group';
    label.textContent = group;
    $('tools').append(label);
  }
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = t.label;
  button.title = t.hint;
  button.addEventListener('click', () => choose(t));
  buttons.set(t.id, button);
  $('tools').append(button);
}
function choose(t: ToolInfo) {
  tool = t;
  for (const [id, b] of buttons) b.setAttribute('aria-pressed', String(id === t.id));
  $('tool-help').textContent = t.hint;
}
choose(TOOLS[0]);

function pick(x: number, z: number) {
  inspected = { x, z };
  // A chute or the storehouse opens its panel, unless the tool turns or clears it.
  const here = lab.s.tiles[cell(x, z)].part;
  if ((here === 'chute' && tool.id !== 'chute' && tool.id !== 'clear') || (here === 'storehouse' && tool.id !== 'clear')) {
    panel.show(cell(x, z));
    nextRender = 0;
    return;
  }
  // With the guide's tool on its line, a click plays the whole authored stroke.
  const click = guidedClick(steps[stepAt], tool, cell(x, z), tool.stroke(cell(x, z)), (st) => lab.stroke(st));
  if (click) {
    // The feedback names the tool just used; the guide then moves the hand on to the next step's tool.
    $('feedback').textContent = click.feedback;
    if (click.advanced) {
      stepAt++;
      follow();
    }
    $('feedback').hidden = false;
    messageUntil = performance.now() + 1800;
    persist();
  }
  nextRender = 0;
}
/** A stroke from a storage panel, reported as a tool's is. */
function panelStroke(st: Stroke) {
  const why = lab.stroke(st);
  $('feedback').textContent = why || 'Done.';
  $('feedback').hidden = false;
  messageUntil = performance.now() + 1500;
  persist();
  panel.update();
  nextRender = 0;
}
const panel = createStoragePanel(document.body, () => lab, panelStroke);
const qualityMenu = $<HTMLSelectElement>('quality');
const qualityKey = 'game-base.farming-lab.quality';
let quality = levelOf(asked.get('quality')) ?? levelOf(read(qualityKey)) ?? 'high';
for (const level of LEVELS) qualityMenu.append(new Option(level[0].toUpperCase() + level.slice(1), level));
qualityMenu.value = quality;
function hover(x: number, z: number) {
  if (!focused) {
    inspected = { x, z };
    nextRender = 0;
  }
}
let view = createLabView($('scene'), pick, hover, quality);
qualityMenu.addEventListener('change', () => {
  const next = levelOf(qualityMenu.value);
  if (!next || next === quality) return;
  quality = next;
  view.dispose();
  view = createLabView($('scene'), pick, hover, quality);
  const url = new URL(location.href);
  url.searchParams.set('quality', quality);
  history.replaceState(null, '', url);
  try { localStorage.setItem(qualityKey, quality); } catch { /* The current tab still uses it. */ }
  nextRender = 0;
});

/** The V1 of an unbuilt lesson, one authored stroke a step: the tool each step needs, and its gold tile. */
let steps: GuideStep[] = [];
let stepAt = 0;
function startGuide(at = 0) {
  steps = [];
  stepAt = 0;
  if (!(place in MEADOWS) || build !== 'none') return;
  steps = guideSteps(MEADOWS[place as keyof typeof MEADOWS].v1);
  // A reload carries on from the step it was at.
  stepAt = savedStep({ guide: at }, steps.length);
  follow();
}
function follow() {
  const next = steps[stepAt];
  const t = next && TOOLS.find((k) => k.id === next.tool);
  if (t) choose(t);
}
const labelOf = (id: string) => TOOLS.find((k) => k.id === id)?.label ?? id;
/** What the farm waits on once the guide is done, read with the HUD. */
let hint: ReturnType<typeof waitHint> = null;
function guide(): { x: number; z: number } | null {
  const next = steps[stepAt];
  if (next) return point(next.stroke.tiles[0]);
  return hint ? point(hint.tile) : null;
}

const MOOD: Record<Mood, string> = {
  seek: 'seeking',
  go: 'going',
  settle: 'settling',
  give: 'giving',
  rest: 'resting',
  startled: 'startled',
  blocked: 'waiting',
};
const NAME: Record<string, string> = { dax: 'Dax', hobb: 'Hobb', wren: 'Wren', bramble: 'Bramble' };
const named = (kind: string) => NAME[kind] ?? kind[0].toUpperCase() + kind.slice(1);
const goodName = (item: Item) => ITEMS[item];

/** The tags over the board: a mood over each creature, a count on each chest, a rate over each farm. */
const tagHost = $('tags');
const tagPool: HTMLElement[] = [];
const placeRates = rateTagLayout($('objective').parentElement as HTMLElement);
function tags() {
  const rect = $('scene').getBoundingClientRect();
  let n = 0;
  const tag = (x: number, z: number, lift: number, text: string, kind: string) => {
    let el = tagPool[n];
    if (!el) {
      el = document.createElement('span');
      tagHost.append(el);
      tagPool[n] = el;
    }
    n++;
    const at = view.screenAt(x, z, lift);
    el.className = `tag ${kind}`;
    el.textContent = text;
    el.style.left = `${at.x - rect.left}px`;
    el.style.top = `${at.y - rect.top}px`;
    el.hidden = false;
  };
  for (const a of lab.s.actors) {
    if (a.at < 0 || a.kind === 'bee' || a.kind === 'lanternfly') continue;
    // At the creature's feet, so the gold marker above a tile is never covered.
    tag(a.x, a.z, 0, `${named(a.kind)} · ${MOOD[a.mood]}`, `mood ${a.mood}`);
  }
  const firstChest = n;
  for (let i = 0; i < lab.s.tiles.length; i++) {
    const t = lab.s.tiles[i];
    if (!isChest(t.part) && t.part !== 'table') continue;
    const p = point(i);
    tag(p.x, p.z, 1.1, `${stored(lab.run, i)}/${capacity(lab.run, i)}`, 'chest');
  }
  // Each chute line's filter over its first tile, and the storehouse's linked chests.
  for (const l of chuteLines(lab.run)) {
    const c = lab.s.chutes[l.tiles[0]];
    if (!c) continue;
    const p = point(l.tiles[Math.floor(l.tiles.length / 2)]);
    tag(p.x, p.z, 0.7, `${FILTER_LABEL(c.filter)}${c.status === 'full' || l.to < 0 ? ` · ${STATUS_LABEL[l.to < 0 ? 'broken' : c.status].toLowerCase()}` : ''}`, `chute ${c.filter.mode}`);
  }
  for (let i = 0; i < lab.s.tiles.length; i++) {
    if (lab.s.tiles[i].part !== 'storehouse') continue;
    const p = point(i), n = network(lab.run, i).length;
    tag(p.x, p.z, 1.6, `Storehouse · ${n} chest${n === 1 ? '' : 's'}`, 'house');
  }
  const firstRate = n;
  for (const f of findFarms(lab.s)) {
    const p = point(f.origin);
    const pips = '●'.repeat(f.pips) + '○'.repeat(3 - f.pips);
    const rate = f.tag.perMinute === undefined ? '' : ` · ${f.tag.perMinute}/min`;
    tag(p.x, p.z, 2.4, `${goodName(f.good)}${rate} · ${pips}${f.handsFree ? ' · hands-free' : ''}`, 'farm');
  }
  placeRates(tagPool, firstChest, firstRate, n, rect);
  // The gold arrow is the next thing to click: a tag over it moves the short way out.
  const marker = view.guideBox();
  if (marker) {
    // A DOMRect's sides are getters, so copy them out.
    const boxes = tagPool.slice(0, n).map((el) => {
      const { left, right, top, bottom } = el.getBoundingClientRect();
      return { left, right, top, bottom };
    });
    const dy = clearOfMarker(boxes, marker);
    for (let k = 0; k < n; k++) if (dy[k]) tagPool[k].style.top = `${Number.parseFloat(tagPool[k].style.top) + dy[k]}px`;
  }
  for (let k = n; k < tagPool.length; k++) tagPool[k].hidden = true;
}

function hud() {
  const meadow = PLACES[place];
  $('objective').textContent = `${meadow.name}${build === 'none' ? '' : ` · ${build}`}`;
  const lesson = place in MEADOWS ? MEADOWS[place as keyof typeof MEADOWS] : null;
  const left = steps.length - stepAt;
  const got = lesson ? counted(place as keyof typeof MEADOWS, lab.s.got) || 0 : 0;
  hint = left > 0 || !lesson ? null : waitHint(lab.run, lesson.good, got, goodName(lesson.good).toLowerCase());
  $('instruction').textContent = left > 0
    ? guideText(steps[stepAt], left, labelOf)
    : hint
      ? hint.text
      : lesson
      ? watchText(goodName(lesson.good).toLowerCase(), build)
      : place === 'sorting'
        ? 'Two chutes sort the furrow’s chest: wheat to the big chest, the rest to the small one. Click a chute or the storehouse.'
        : 'Every creature and part on one hillside. Build what you like.';
  const { x, z } = inspected,
    i = cell(x, z),
    t = lab.s.tiles[i],
    land = lab.run.land;
  const subject = t.part !== 'none' ? t.part : t.plant !== 'none' ? t.plant : t.surface;
  $('subject').textContent = `${subject[0].toUpperCase()}${subject.slice(1)} (${x}, ${z})`;
  const states = [
    land.water[i] ? (land.flow[i] >= 0 ? 'Flowing water' : 'Still water') : land.damp[i] ? 'Damp' : 'Dry',
    land.light[i] === LIGHT_SUN ? 'Sun' : land.light[i] === LIGHT_LAMP ? 'Lamp light' : 'No light',
    `Height ${t.h}`,
  ];
  if (t.soil !== 'plain') states.push(t.soil === 'churned' ? 'Churned' : 'Stubble');
  if (hasMoss(t)) states.push('Moss');
  if (t.plant === 'wheat') states.push(t.stage >= 3 ? 'Ripe' : `Growing ${t.stage}/3`);
  if (t.part === 'clock') states.push(`Every ${t.set} s`);
  if (t.part === 'chute') {
    const line = chuteLines(lab.run).find((l) => l.tiles.includes(i)),
      c = line && lab.s.chutes[line.tiles[0]];
    states.push(c ? `${FILTER_LABEL(c.filter)} · ${STATUS_LABEL[line.to < 0 ? 'broken' : c.status]}` : 'No chest behind it');
  }
  if (t.part === 'storehouse') states.push(`${network(lab.run, i).length} chests linked`);
  if (isChest(t.part) || t.part === 'table') {
    const bin = lab.s.stores[i];
    states.push((bin && bin.stacks.map((k) => `${k.count} ${goodName(k.good)}`).join(', ')) || 'Empty');
  }
  $('conditions').textContent = states.join(' · ');
  if (lesson) {
    const made = counted(place as keyof typeof MEADOWS, lab.s.made);
    $('counts').textContent = `${goodName(lesson.good)} · ${made} made · ${got} in the bag or a chest · ${lab.s.strokes} strokes`;
  } else $('counts').textContent = `${lab.s.strokes} strokes`;
  const time = Math.floor(lab.s.tick * STEP);
  $('thought').textContent = `${lab.run.land.night ? 'Night' : 'Day'} · ${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`;
  tags();
}

// Arrow keys move the inspected tile; Enter uses the tool there.
const scene = $('scene');
scene.addEventListener('keydown', (e) => {
  // Keys typed in a storage panel are the panel's.
  if ((e.target as HTMLElement).closest('#storage-panel')) return;
  const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const move = moves[e.key];
  if (move) {
    e.preventDefault();
    focused = true;
    inspected = {
      x: Math.max(0, Math.min(WIDTH - 1, inspected.x + move[0])),
      z: Math.max(0, Math.min(DEPTH - 1, inspected.z + move[1])),
    };
    nextRender = 0;
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    pick(inspected.x, inspected.z);
  }
});
scene.addEventListener('pointerdown', () => {
  focused = false;
});
const marker = $('focus-tile');
let before = performance.now(),
  debt = 0,
  lastSave = before;
function frame(now: number) {
  if (!document.hidden && !confirm.open) {
    debt += Math.min((now - before) / 1000, 0.25) * (fast ? 4 : 1);
    while (debt >= STEP) {
      lab.step();
      debt -= STEP;
    }
    view.draw(lab, now / 1000, guide());
    if (now >= nextRender) {
      hud();
      panel.update();
      nextRender = now + 100;
    }
    marker.hidden = !focused;
    if (focused) {
      const where = view.screenAt(inspected.x, inspected.z),
        rect = scene.getBoundingClientRect();
      marker.style.left = `${where.x - rect.left}px`;
      marker.style.top = `${where.y - rect.top}px`;
    }
    if (now > messageUntil) $('feedback').hidden = true;
    if (now - lastSave > 2000) {
      persist();
      lastSave = now;
    }
  }
  before = now;
  requestAnimationFrame(frame);
}
window.addEventListener('pagehide', persist);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) persist();
});
// The play scripts read the lab through this, and load a build without the dialog.
Object.assign(window, {
  __lab: {
    screenAt: (x: number, z: number, lift: number) => view.screenAt(x, z, lift),
    get lab() {
      return lab;
    },
    open: (id: PlaceId, tier: Tier | 'none' = 'none') => open(id, tier, false),
    /** Opens the chute filter or storehouse panel of a tile, as a click does. */
    panel: (x: number, z: number) => panel.show(cell(x, z)),
    fast(on: boolean) {
      fast = on;
    },
  },
});
// A reload opens the saved meadow, unless the address names another build or is a `skip` replay.
open(place, build, restoreOnLoad(savedOf(place), asked.get('build'), asked.has('skip')));
// `?skip=200` runs the meadow 200 lab seconds before the first picture, for screenshots and replays.
const skip = Number(asked.get('skip') ?? 0);
if (skip > 0) lab.step(Math.round(skip / STEP));
$('speed').setAttribute('aria-pressed', String(fast));
requestAnimationFrame(frame);
