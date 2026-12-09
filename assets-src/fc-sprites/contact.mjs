import sharp from 'sharp';
import { at, block, cut, frames, label, manifest, measure, pixels, readJSON, scaled, toPng } from '../../tools/art/lib.mjs';

const m = manifest();
const { creatures, cues, meters } = readJSON('assets-src/fc-sprites/sheets.json');
const width = 1098;
const margin = 16;
const headings = ['Current idle', 'Seek', 'Go', 'Settle', 'Give', 'Rest', 'Startled', 'Blocked'];
const column = (i) => 154 + i * 116;
const pixelsPerBlock = 800 / 14;
const layers = [];
let y = 16;

function title(text) {
  layers.push(label(text, margin, y, '#fff1ce', 15));
  y += 30;
}

async function pose(frame, entry, x, floor, size, height = size) {
  const input = await sharp(await toPng(frame)).resize(size, height, { kernel: 'nearest' }).png().toBuffer();
  layers.push({ input, left: Math.round(x - size / 2), top: Math.round(floor - height * entry.anchor[1] / entry.frame[1]) });
}

title('Farm creatures at lab scale   /   1280 × 800 camera');
for (const [i, heading] of headings.entries()) layers.push(label(heading, column(i), y, '#f6e5b6', 12));
y += 22;
for (const spec of creatures) {
  const existing = m.sprites[spec.base], entry = m.sprites[spec.id];
  const before = await frames(existing), after = await frames(entry);
  const cells = new Map(after.map((frame) => [frame.anim, frame]));
  cells.set('current idle', before.find(({ anim, dir }) => anim === 'idle' && dir === 'front'));
  cells.set('go', before.find(({ anim, dir }) => anim === 'walk' && dir === 'side'));
  if (!cells.has('settle')) cells.set('settle', before.find(({ anim, dir }) => anim === 'settle' && dir === 'front'));
  const size = Math.round(pixelsPerBlock * (spec.base === 'boar-calmed' ? 1.75 : spec.base === 'rootsnare-calmed' ? 1.55 : 1.22));
  const height = size + 6;
  layers.push({ input: block(width - margin * 2, height - 2, '#56684c'), left: margin, top: y });
  layers.push(label(spec.base, margin + 8, y + Math.floor(height / 2) - 8));
  for (const [i, heading] of headings.entries()) {
    const frame = cells.get(heading.toLowerCase());
    await pose(frame, entry, column(i) + 39, y + height - 9, size, spec.base === 'burrower' && heading === 'Go' ? Math.round(size * 0.6) : size);
  }
  y += height;
}

const goods = ['act1-moss-fiber', 'act1-wheat', 'act1-quills', 'act1-copper', 'carrot-seeds', 'act1-gear-spring', 'act1-frog-slick',
  'act1-honey', 'act1-wax', 'act1-glow-dust', 'act1-vine-rope', 'act1-tusk-tip', 'act1-old-brass', 'act1-bread', 'sunroot-seeds'];

async function iconRows(ids, ground) {
  const perRow = 8, step = 130;
  for (const [i, id] of ids.entries()) {
    const definition = Object.values(m.icons.sheets).find(({ names }) => names[id]);
    const [col, row] = definition.names[id];
    const tile = definition.tile;
    const frame = cut(await pixels(definition.sheet), col * tile, row * tile, tile, tile);
    const left = margin + (i % perRow) * step;
    if (i % perRow === 0) layers.push({ input: block(step * perRow, 44, ground), left, top: y });
    layers.push({ input: await scaled(frame, 1), left: left + 2, top: y + 6 });
    const caption = id.replace(/^act1-|^farm-need-|^farm-/, '');
    layers.push(label(caption, left + 36, y + 13, ground === '#efe2c4' ? '#302529' : '#fff1ce', 12));
    if (i % perRow === perRow - 1 || i === ids.length - 1) y += 46;
  }
}

y += 16;
title('Need bubbles and action marks');
await iconRows(cues.pieces.map(({ id }) => id).filter((id) => !id.endsWith('-seeds')), '#1f2638');
title('Farm goods');
await iconRows(goods, '#efe2c4');
title('Body meter pieces');
await iconRows(meters.pieces.map(({ id }) => id), '#56684c');

const meterAtlas = m.icons.sheets[meters.id];
const meterPixels = await pixels(meterAtlas.sheet);
async function overlay(id, x, top, size) {
  const [col, row] = meterAtlas.names[id];
  const tile = meterAtlas.tile;
  const cell = cut(meterPixels, col * tile, row * tile, tile, tile);
  const box = measure(cell);
  const art = cut(cell, box.left, box.top, box.width, box.height);
  layers.push({
    input: await scaled(art, size / Math.max(box.width, box.height), 'nearest'),
    left: Math.round(x - box.width * size / Math.max(box.width, box.height) / 2),
    top: Math.round(top),
  });
}

title('Body meters on the creatures');
const samples = [
  {
    id: 'gearling-farm', state: 'seek', size: 70, caption: 'Winding key',
    counts: ['turn 1', 'turn 2', 'wound'],
    marks: [
      [['farm-key-sideways', 6, -7, 15]], [['farm-key-diagonal', 4, -13, 15]], [['farm-key-upright', 0, -10, 15]],
    ],
  },
  {
    id: 'thistlehog-farm', state: 'rest', size: 70, caption: 'Loose quills',
    counts: ['0', '3', '6'],
    marks: [
      [], [['farm-quill-left', -13, -5, 16], ['farm-quill-up', 0, -11, 17], ['farm-quill-right', 13, -5, 16]],
      [['farm-quill-left', -25, 4, 16], ['farm-quill-left', -15, -6, 16], ['farm-quill-up', -6, -12, 17],
        ['farm-quill-up', 6, -12, 17], ['farm-quill-right', 15, -6, 16], ['farm-quill-right', 25, 4, 16]],
    ],
  },
  {
    id: 'rootsnare-farm', state: 'rest', size: 89, caption: 'Loose vines', behind: true,
    counts: ['0', '1', '3'],
    marks: [
      [], [['farm-vine-left', -34, 18, 23]],
      [['farm-vine-left', -35, 18, 28], ['farm-vine-back', 9, 23, 28], ['farm-vine-right', 36, 16, 28]],
    ],
  },
];
for (const sample of samples) {
  const entry = m.sprites[sample.id];
  const frame = (await frames(entry)).find(({ anim }) => anim === sample.state);
  const box = measure(frame);
  const floor = y + 61;
  const top = floor + (box.top - entry.anchor[1]) * sample.size / entry.frame[1];
  layers.push({ input: block(width - margin * 2, 96, '#56684c'), left: margin, top: y });
  layers.push(label(sample.caption, margin + 8, y + 38));
  for (const [i, marks] of sample.marks.entries()) {
    const x = column(i) + 39;
    const showMarks = async () => {
      for (const [id, dx, dy, size] of marks) await overlay(id, x + dx, top + dy, size);
    };
    if (sample.behind) await showMarks();
    await pose(frame, entry, x, floor, sample.size);
    if (!sample.behind) await showMarks();
    layers.push(label(sample.counts[i], x - 10, y + 79, '#fff1ce', 12));
  }
  y += 98;
}
await sharp(block(width, y + margin, '#20231e')).composite(layers).png().toFile(at('.artifacts/fc-sprites/sheet.png'));
