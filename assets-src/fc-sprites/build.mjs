import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { bounds, cell, clean, fittedMode, pixels, readJSON, root, snap, writeJSON } from '../../tools/sprites/lib.mjs';

const source = 'assets-src/fc-sprites/sources/';
const assets = 'public/assets/';
const manifestPath = assets + 'manifest.json';
const manifest = await readJSON(manifestPath);
const { colors } = await readJSON('assets-src/palette.json');
const { creatures, cues, meters } = await readJSON('assets-src/fc-sprites/sheets.json');
const output = '.artifacts/fc-sprites/';
await fs.mkdir(root + output, { recursive: true });

const raw = (width, height) => ({ create: { width, height, channels: 4, background: '#0000' } });
const median = (numbers) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];

async function extract(file, index, cols, rows) {
  const sheet = await pixels(source + file + '.webp');
  return clean(await cell(sheet, index % cols, Math.floor(index / cols), cols, rows), 0.02);
}

function colorsIn(frame) {
  const result = new Set();
  for (let i = 0; i < frame.data.length; i += 4) {
    if (frame.data[i + 3]) result.add('#' + frame.data.subarray(i, i + 3).toString('hex'));
  }
  return result;
}

async function creature(spec) {
  const { id, base, file, poses, zoom = 1 } = spec;
  const entry = manifest.sprites[base];
  const [size] = entry.frame;
  const [anchorX, anchorY] = entry.anchor;
  const reference = await pixels(assets + entry.sheet);
  const columns = reference.w / size, rows = reference.h / size;
  const first = await cell(reference, 0, 0, columns, rows);
  const baseDimensions = bounds(first);
  const localColors = new Set();
  for (let row = 0; row < 3; row++) {
    for (const color of colorsIn(await cell(reference, 0, row, columns, rows))) localColors.add(color);
  }
  for (const color of ['#302529', '#493335', '#65453a']) localColors.add(color);
  for (const color of localColors) assert(colors.includes(color), base + ' reference uses ' + color);

  const cuts = await Promise.all(poses.map(async ({ index, file: poseFile = file }) => {
    const frame = await extract(poseFile, index, 3, 2);
    return { frame, box: bounds(frame) };
  }));
  const scale = baseDimensions.height / median(cuts.map(({ box }) => box.height)) * zoom;
  const layers = [], animations = {};
  for (const [row, { name, zoom: poseZoom = 1 }] of poses.entries()) {
    const { frame, box } = cuts[row];
    const factor = Math.min(scale * poseZoom, (size - 8) / box.width, (anchorY - 3) / box.height);
    const fitted = await fittedMode(snap(frame, [...localColors]), box, factor);
    const left = anchorX - Math.floor(fitted.w / 2);
    const top = row * size + anchorY + 1 - fitted.h;
    layers.push({ input: fitted.input, left, top });
    animations[name] = { frames: 1, fps: 1, rows: { front: row } };
  }
  const sheet = 'sprites/' + id + '.png';
  await sharp(raw(size, size * poses.length)).composite(layers).png().toFile(root + assets + sheet);
  manifest.sprites[id] = { sheet, frame: entry.frame, anchor: entry.anchor, worldHeight: entry.worldHeight, animations };
}

async function atlas(spec) {
  const { id, file, columns, rows, tile, pieces } = spec;
  const layers = [], names = {};
  for (const [i, piece] of pieces.entries()) {
    const col = i % columns, row = Math.floor(i / columns);
    const frame = piece.file
      ? await extract(piece.file, 0, 1, 1)
      : await extract(file, i, columns, rows);
    const box = bounds(frame);
    const drawn = piece.size ?? 24;
    const fitting = await fittedMode(snap(frame, colors), box, drawn / Math.max(box.width, box.height));
    layers.push({
      input: fitting.input,
      left: col * tile + Math.floor((tile - fitting.w) / 2),
      top: row * tile + Math.floor((tile - fitting.h) / 2),
    });
    names[piece.id] = [col, row];
  }
  const sheet = 'icons/' + id + '.png';
  await sharp(raw(columns * tile, Math.ceil(pieces.length / columns) * tile)).composite(layers).png().toFile(root + assets + sheet);
  manifest.icons.sheets[id] = { tile, sheet, names };
}

const selected = process.argv.slice(2);
for (const spec of creatures) {
  if (!selected.length || selected.includes(spec.id)) await creature(spec);
}
for (const spec of [cues, meters]) {
  if (!selected.length || selected.includes(spec.id)) await atlas(spec);
}
await writeJSON(manifestPath, manifest);
