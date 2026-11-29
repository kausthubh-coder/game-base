import {
  LESSONS,
  fieldLabels,
  goodsNames,
  isLesson,
  type FieldTool,
  type Lesson,
} from '../../src/game/farming-lab/legacy/meadows.sim.ts';
import type { Good } from '../../src/game/farming-lab/legacy/outcomes.sim.ts';
import {
  createLab,
  WIDTH,
  DEPTH,
  type Layout,
  type Tool,
} from '../../src/game/farming-lab/legacy/lab.sim.ts';
import { STEP } from '../../src/game/kernel.sim.ts';
import { FONTS, TOKENS } from '../../src/game/uiview/theme.ts';
import { createLabView } from './scene.view.ts';
import './lab.css';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const style = document.createElement('style');
style.textContent = FONTS('./') + TOKENS;
document.head.append(style);
type Brush = Tool | 'inspect';
type ToolInfo = [id: Brush, label: string, hint: string, sheet: number, col: number, row: number];
const brushes: ToolInfo[] = [
  ['dig', 'Dig ditch', 'Cut a channel from water across level or lower ground.', 2, 3, 1],
  ['gather', 'Gather', 'Pick a tuft, harvest ripe wheat or empty a collector.', 2, 2, 0],
  ['inspect', 'Examine', 'Choose a tile to read its surface, light and water.', 1, 2, 3],
  ['stone', 'Lay stone', 'Set a rock beside water. Shade lets moss take hold.', 1, 1, 0],
  ['roof', 'Add shade', 'Build a roof over a tile. Wheat needs sun.', 2, 0, 0],
  ['fence', 'Fence', 'Place a rail to turn a Mossling. Leave it a way in.', 2, 0, 2],
  [
    'seed',
    'Sow wheat',
    'Sow a sunny bank or a dry ditch bed. Flood ripe wheat to release it.',
    2,
    0,
    1,
  ],
  [
    'lower',
    'Lower ground',
    'Lower a ditch below a rock so loose tufts tumble into the water.',
    1,
    2,
    1,
  ],
  [
    'chest',
    'Collector',
    'Set a chest beside the current at the same height as its inlet.',
    2,
    3,
    2,
  ],
  ['clear', 'Clear', 'Lift a fixture or cover, clear a crop, or fill a cut.', 1, 3, 1],
];
const lessonKeys = Object.keys(LESSONS) as Lesson[];
const layouts: Layout[] = ['starter', 'open', 'roofed', 'collector', 'broken', ...lessonKeys];
const extraHints: Record<FieldTool, string> = {
  carrot:
    'Plant roots in dark soil. Enclose the roots to keep the bait while the Burrower digs outside.',
  post: 'Place beside a creature’s route so it can rub against the wood.',
  wheel: 'Put a wheel in the wet ditch to attract a Gearling.',
  pusher: 'Place beside a pit to release a stopped Gearling.',
  clapper: 'Place beside a thistle patch to startle the grazing hog into a run.',
  hedge: 'A berry hedge needs a wet bank.',
  hive: 'Place a box within flying reach of flowers.',
  flower: 'Grow a flower to supply pollen.',
  thistle: 'Plant two patches with a walkable strip between them.',
  lamp: 'Light attracts lanternflies and repels tunneling Burrowers.',
  stove: 'Leave room beside the stove for Dax and Hobb to meet.',
};
for (const id of Object.keys(fieldLabels) as FieldTool[])
  brushes.push([
    id,
    fieldLabels[id],
    extraHints[id],
    2,
    ...(
      {
        carrot: [0, 1],
        post: [0, 0],
        wheel: [1, 2],
        pusher: [0, 2],
        clapper: [0, 2],
        hedge: [0, 1],
        hive: [3, 2],
        flower: [0, 1],
        thistle: [0, 1],
        lamp: [0, 3],
        stove: [1, 2],
      } as const
    )[id],
  ]);
const lessonTools: Record<Lesson, Brush[]> = {
  terrace: ['dig', 'lower', 'seed', 'chest'],
  bait: ['carrot', 'fence', 'lamp'],
  thistle: ['post', 'thistle', 'clapper', 'fence'],
  pit: ['wheel', 'stone', 'lower', 'pusher', 'fence', 'lamp'],
  hedge: ['hedge', 'dig'],
  apiary: ['hive', 'flower', 'fence'],
  pond: ['lamp', 'dig'],
  trap: ['lamp', 'chest'],
  roots: ['clear', 'roof'],
  furrow: ['post', 'thistle', 'fence'],
  kitchen: ['stove', 'seed', 'dig', 'fence'],
};
const storageKey = 'game-base.farming-lab.v1';
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
const last = new URLSearchParams(location.search).get('farm') ?? read(storageKey);
let layout: Layout = layouts.find((name) => name === last) ?? 'starter';
let lab = createLab(layout),
  brush: Brush = 'dig',
  inspected = { x: 3, z: 2 },
  focused = false;
let messageUntil = 0,
  nextRender = 0;
const layoutMenu = $<HTMLSelectElement>('layout'),
  scene = $('scene');
const group = document.createElement('optgroup');
group.label = 'Working farms';
for (const key of lessonKeys) group.append(new Option(LESSONS[key].name, key));
layoutMenu.append(group);
const more = document.createElement('select');
more.setAttribute('aria-label', 'Other building tools');
more.addEventListener('change', () => {
  if (more.value) {
    choose(more.value as Brush);
    more.value = '';
  }
});
const buttons = new Map<Brush, HTMLButtonElement>();
function persist() {
  try {
    localStorage.setItem(storageKey, layout);
    localStorage.setItem(storageKey + '.' + layout, JSON.stringify(lab.save()));
  } catch {
    /* The patch can still be played when browser storage is unavailable. */
  }
}
function open(which: Layout, restore: boolean) {
  layout = which;
  lab = createLab(which);
  if (restore) {
    const raw = read(storageKey + '.' + which);
    if (raw)
      try {
        lab.load(JSON.parse(raw));
      } catch {
        lab = createLab(which);
      }
  }
  layoutMenu.value = which;
  inspected = { x: 3, z: 2 };
  $('feedback').hidden = true;
  more.replaceChildren(new Option('More tools…', ''));
  for (const [id, btn] of buttons) {
    const show = isLesson(which)
      ? [...lessonTools[which], 'gather', 'inspect', 'clear'].includes(id)
      : !Object.hasOwn(fieldLabels, id);
    btn.hidden = !show;
    if (!show) more.append(new Option(btn.textContent ?? id, id));
  }
  choose(isLesson(which) ? LESSONS[which].tool : which === 'starter' ? 'dig' : 'inspect');
  hud();
}
function choose(id: Brush) {
  brush = id;
  for (const [name, button] of buttons) button.setAttribute('aria-pressed', String(id === name));
  const entry = brushes.find((b) => b[0] === id)!;
  $('tool-help').textContent = buttons.get(id)?.hidden ? entry[1] + ' · ' + entry[2] : entry[2];
  nextRender = 0;
}
for (const [id, label, hint, sheet, col, row] of brushes) {
  const button = document.createElement('button'),
    icon = document.createElement('span');
  button.type = 'button';
  button.textContent = label;
  button.title = hint;
  icon.className = 'icon';
  icon.style.backgroundImage =
    'url(./assets/icons/' + (sheet === 1 ? 'icons.png' : 'icons-2.png') + ')';
  icon.style.backgroundPosition = (col * 100) / 3 + '% ' + (row * 100) / 3 + '%';
  button.prepend(icon);
  button.addEventListener('click', () => choose(id));
  buttons.set(id, button);
  $('tools').append(button);
}
$('tools').append(more);
function pick(x: number, z: number) {
  inspected = { x, z };
  if (brush === 'inspect') {
    nextRender = 0;
    return;
  }
  const tool =
    ((layout === 'starter' && brush === 'dig') ||
      (isLesson(layout) && brush === LESSONS[layout].tool)) &&
    lab.drops.some((d) => d.x === x && d.z === z)
      ? 'gather'
      : brush;
  $('feedback').textContent = lab.use(tool, x, z);
  $('feedback').hidden = false;
  messageUntil = performance.now() + 1800;
  nextRender = 0;
  persist();
}
const view = createLabView(scene, pick, (x, z) => {
  if (!focused && x >= 0 && z >= 0 && x < WIDTH && z < DEPTH) {
    inspected = { x, z };
    nextRender = 0;
  }
});
let hint: { x: number; z: number } | null = null;
function guide() {
  hint = null;
  if (isLesson(layout)) {
    const lesson = LESSONS[layout],
      good = goodsNames[lesson.item],
      seen = lab.totals.produced[lesson.item];
    const drop =
      lab.drops.find((d) => d.item === lesson.item) ??
      (seen > 0 ? lab.drops.find((d) => d.item !== 'wheat') : undefined);
    if (drop) {
      hint = drop;
      return [
        lesson.name,
        'Gather ' + goodsNames[drop.item].toLowerCase() + ' from the marked tile.',
      ];
    }
    if (seen > 0)
      return [
        lesson.name,
        lab.totals.chest[lesson.item] > 0
          ? 'The collector received ' + good.toLowerCase() + '.'
          : 'Collected ' + good.toLowerCase() + '. Try moving a piece to change the route.',
      ];
    const target = lab.tile(lesson.x, lesson.z);
    const started =
      lesson.tool === 'clear'
        ? target.cover === 'none'
        : lesson.tool === 'dig'
          ? target.wet
          : target.fixture === lesson.tool || target.plant === lesson.tool;
    if (!started) hint = { x: lesson.x, z: lesson.z };
    const wait: Record<Lesson, string> = {
      terrace: 'Watch the wheat float downstream.',
      bait: 'Watch the Burrower tunnel to the carrot.',
      thistle: 'Watch the hog brush past the post.',
      pit: 'Watch the Gearling roll toward the wheel.',
      hedge: 'Follow the fox back to its den.',
      apiary: 'Follow the pollen back to the box.',
      pond: 'Watch the frog as the lanternfly approaches.',
      trap: 'Follow the lanternfly to the lit collector.',
      roots: 'Watch the sleeping Rootsnare grow a vine.',
      furrow: 'Watch Bramble turn the soil behind Wren.',
      kitchen: 'Follow the grain from the field to the stove.',
    };
    return [lesson.name, started ? wait[layout] : lesson.instruction];
  }
  if (layout === 'starter') {
    if (lab.totals.hand.moss_fiber > 0)
      return [
        'Moss fiber gathered',
        'Try a different layout, or lower the ditch to carry the next tuft away.',
      ];
    const tuft = lab.drops.find((d) => d.item === 'moss_fiber');
    if (tuft) {
      hint = tuft;
      return ['Pick up the tuft', 'Click the loose Moss fiber where the Mossling settled.'];
    }
    if (lab.mob.state === 'walking' || lab.mob.state === 'settling' || lab.mob.state === 'shedding')
      return ['Watch the shaded rock', 'Follow the Mossling as it finds a place to settle.'];
    if (lab.tile(3, 2).moss)
      return ['Watch the moss bed', 'The Mossling needs an open path to reach it.'];
    if (lab.tile(3, 2).surface === 'stone' && lab.tile(3, 2).shaded) {
      const missing = [2, 3].find((x) => lab.tile(x, 3).surface !== 'ditch');
      if (missing !== undefined) {
        hint = { x: missing, z: 3 };
        return [
          missing === 2 ? 'Branch the wheat ditch' : 'Reach the rock',
          'Use Dig ditch on the marked tile.',
        ];
      }
    }
    return [
      'Make a moss bed',
      'Bring a wet ditch alongside a shaded stone and leave a path to it.',
    ];
  }
  if (layout === 'collector')
    return ['Downhill collector', 'Follow a tuft from the mossy bank to the chest.'];
  if (layout === 'roofed')
    return ['Roofed pen', 'Lift the roof to see what sunlight does to the moss bed.'];
  if (layout === 'open') return ['Open riverbank', 'Gather the tuft to make room for another.'];
  return ['Dry fence', 'Bring water to the shaded stone. The Mossling needs a damp bed.'];
}
const thoughts = {
  searching: 'Looking for damp shade',
  walking: 'Following the moss',
  settling: 'Settling into the moss',
  shedding: 'Shedding a tuft',
  resting: 'Resting on the stone',
  startled: 'Startled · habitat changed',
};
function hud() {
  const [heading, instruction] = guide();
  $('objective').textContent = heading;
  $('instruction').textContent = instruction;
  const { x, z } = inspected,
    t = lab.tile(x, z);
  const stages = ['Seed', 'Shoot', 'Green wheat', 'Ripe wheat'];
  $('subject').textContent =
    t.fixture === 'chest'
      ? 'Collector'
      : t.fixture === 'fence'
        ? 'Fence'
        : t.crop >= 0
          ? stages[t.crop]
          : t.moss
            ? 'Mossy stone'
            : { ditch: 'Ditch', stone: 'Stone', spring: 'Spring', grass: 'Grass' }[t.surface];
  const stored = lab.stored(x, z);
  const states = [t.damp ? 'Damp' : 'Dry', t.shaded ? 'Shaded' : 'Sunlit'];
  if (t.lamplit) states.push('Lamplit');
  else if (layout === 'bait' || layout === 'trap' || layout === 'pond') states[1] = 'Dark';
  if (t.wet) states.push(t.flow ? 'Flowing' : 'Pool');
  if (t.height < 0) states.push('Lower bank ' + Math.abs(t.height));
  if (t.plant !== 'none')
    $('subject').textContent = {
      carrot: 'Carrot bait',
      flower: 'Flowers',
      hedge: 'Berry hedge',
      thistle: 'Thistles',
    }[t.plant];
  if (t.fixture !== 'none' && t.fixture !== 'chest' && t.fixture !== 'fence')
    $('subject').textContent = fieldLabels[t.fixture];
  if (t.furrow) states.push('Turned earth');
  if (t.fixture === 'chest')
    states.push(
      (Object.keys(stored) as Good[])
        .filter((k) => stored[k])
        .map((k) => stored[k] + ' ' + goodsNames[k])
        .join(', ') || 'Empty',
    );
  $('conditions').textContent = states.join(' · ');
  const totals = lab.totals;
  $('counts').textContent =
    'Moss fiber   ' +
    totals.produced.moss_fiber +
    ' shed  ·  ' +
    totals.hand.moss_fiber +
    ' picked  ·  ' +
    totals.chest.moss_fiber +
    ' delivered';
  if (totals.produced.wheat)
    $('counts').textContent +=
      '   /   Wheat   ' + totals.hand.wheat + ' picked  ·  ' + totals.chest.wheat + ' delivered';
  if (isLesson(layout)) {
    const id = LESSONS[layout].item;
    $('counts').textContent =
      goodsNames[id] +
      ' · ' +
      totals.produced[id] +
      ' produced · ' +
      totals.hand[id] +
      ' picked · ' +
      totals.chest[id] +
      ' delivered';
    for (const secondary of ['wax', 'old_brass', 'sunroot_seeds'] as const) {
      if (totals.produced[secondary])
        $('counts').textContent +=
          '  /  ' + goodsNames[secondary] + ' · ' + totals.hand[secondary] + ' picked';
    }
    $('thought').textContent = lab.actors
      .map(
        (a) =>
          ((
            ({
              'boar-calmed': 'Bramble',
              'thistlehog-calmed': 'Thistlehog',
              'lanternfly-world': 'Lanternfly',
              'rootsnare-calmed': 'Rootsnare',
            }) as Record<string, string>
          )[a.kind] ?? a.kind[0].toUpperCase() + a.kind.slice(1)) +
          ' · ' +
          a.action,
      )
      .join('  /  ');
  } else $('thought').textContent = 'Mossling · ' + thoughts[lab.mob.state];
}
layoutMenu.addEventListener('change', () => {
  persist();
  open(layoutMenu.value as Layout, true);
  const url = new URL(location.href);
  url.searchParams.set('farm', layout);
  history.replaceState(null, '', url);
  persist();
});
const confirm = $<HTMLDialogElement>('confirm-reset');
$('restart').addEventListener('click', () => confirm.showModal());
confirm.addEventListener('close', () => {
  if (confirm.returnValue === 'reset') {
    open(layout, false);
    persist();
  }
});
scene.addEventListener('keydown', (e) => {
  const moves: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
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
scene.addEventListener('blur', () => {
  focused = false;
});
const marker = $('focus-tile');
let before = performance.now(),
  debt = 0,
  lastSave = before;
function frame(now: number) {
  if (!document.hidden && !confirm.open) {
    debt += Math.min((now - before) / 1000, 0.25);
    while (debt >= STEP) {
      lab.step();
      debt -= STEP;
    }
    if (now >= nextRender) {
      hud();
      nextRender = now + 100;
    }
    view.draw(lab, now / 1000, hint);
    marker.hidden = !focused;
    if (focused) {
      const where = view.screenAt(inspected.x, inspected.z),
        rect = scene.getBoundingClientRect();
      marker.style.left = where.x - rect.left + 'px';
      marker.style.top = where.y - rect.top + 'px';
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
open(layout, true);
requestAnimationFrame(frame);
