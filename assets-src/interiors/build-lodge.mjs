// Run with bun from the checkout. Register generated artwork to the lodge's 80 px collision grid.
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const source = fileURLToPath(new URL('raw-01.png', import.meta.url));
const plate = fileURLToPath(new URL('raw-02.png', import.meta.url));
const output = fileURLToPath(new URL('../../public/assets/interiors/lodge-2d.png', import.meta.url));

// Coordinates are in the 1430 × 1100 source and matching work canvas.
// Stretch strips independently so the floorboards stay straight. The stops mark the inner
// faces of the wall caps, the hearth's footprint, and the edges of the door opening.
const columns = [[0, 0], [57, 110], [94, 112], [478, 440], [643, 660], [787, 770], [1373, 1320], [1430, 1430]];
const rows = [[0, 0], [133, 110], [255, 220], [725, 725], [1016, 990], [1100, 1100]];
const tiles = [];
for (let y = 1; y < rows.length; y++) {
  const [top, targetTop] = rows[y - 1];
  const [bottom, targetBottom] = rows[y];
  for (let x = 1; x < columns.length; x++) {
    const [left, targetLeft] = columns[x - 1];
    const [right, targetRight] = columns[x];
    const input = await sharp(plate)
      .extract({ left, top, width: right - left, height: bottom - top })
      .resize(targetRight - targetLeft, targetBottom - targetTop, { fit: 'fill' })
      .png()
      .toBuffer();
    tiles.push({ input, left: targetLeft, top: targetTop });
  }
}

const background = await sharp({ create: { width: 1430, height: 1100, channels: 3, background: '#493335' } })
  .composite(tiles)
  .png()
  .toBuffer();

// Trace the generated silhouettes so the source floor never comes along with the furniture.
// The destination rectangles are the solid cells in rooms.sim.ts, at 110 source pixels per cell.
const pieces = [
  {
    crop: [765, 97, 215, 130],
    bounds: [770, 110, 220, 110],
    outline: '0,19 14,19 15,5 19,1 28,1 32,5 32,19 184,19 185,5 190,1 198,1 203,5 203,19 214,20 214,41 210,43 209,105 204,110 201,127 195,129 187,129 182,119 38,119 36,128 18,129 12,124 12,113 5,109 3,43 0,42',
  },
  {
    crop: [1094, 98, 244, 260],
    bounds: [1100, 110, 220, 220],
    outline: '1,9 4,3 15,1 20,7 34,8 50,5 102,9 104,2 114,1 121,6 123,12 126,3 138,2 144,10 154,8 174,4 225,10 228,2 238,1 242,6 243,21 239,26 239,193 242,199 242,251 237,256 226,258 222,253 222,243 146,243 143,257 133,259 124,255 123,198 126,194 126,24 121,22 118,25 118,192 122,197 122,253 118,258 105,258 99,251 99,243 21,243 20,255 14,259 5,257 1,252 2,196 5,193 5,24 1,20',
  },
  {
    crop: [298, 390, 245, 260],
    bounds: [330, 440, 220, 220],
    outline: '1,28 8,18 28,15 49,15 53,7 58,2 66,1 72,7 76,15 228,15 238,20 243,30 243,189 239,201 231,206 231,250 224,257 207,258 202,251 202,242 42,242 41,252 35,258 19,258 14,250 13,208 6,202 1,191',
  },
  {
    crop: [844, 468, 493, 183],
    bounds: [880, 550, 440, 110],
    outline: '1,55 3,47 10,43 33,43 35,34 42,24 40,16 43,8 49,3 59,2 67,7 70,15 73,18 79,18 85,25 89,37 89,42 476,41 486,45 490,55 490,103 485,111 483,173 478,178 12,179 8,174 7,112 2,106',
  },
];

const composition = [];
for (const { crop: [left, top, width, height], bounds: [x, y, targetWidth, targetHeight], outline } of pieces) {
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><polygon points="${outline}" fill="white"/></svg>`,
  );
  const isolated = await sharp(source)
    .extract({ left, top, width, height })
    .ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
  const input = await sharp(isolated).resize(targetWidth, targetHeight, { fit: 'fill' }).png().toBuffer();
  composition.push({ input, left: x, top: y });
}

const assembled = await sharp(background).composite(composition).png().toBuffer();
await sharp(assembled).resize(1040, 800).png({ palette: true, colours: 256, dither: 0.45 }).toFile(output);
