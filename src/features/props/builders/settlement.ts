// act1-kit-settlement. Metres, +z front. Runtime placement supplies collision and effects.
import { P, RAMP } from '../palette.ts';
import { Shape } from '../shape.ts';
import { STONE, softBox, WALL, plank, beam, WOOD, drawTent, finishTent } from './home-camp.ts';
export { homeTent, homeBedroll, homeFire } from './home-camp.ts';

function stone(s: Shape, x: number, y: number, z: number, w: number, h: number, d: number) {
  if (s.detail < .75) s.box(x, y, z, w, h, d, STONE, { bevel: .04, skin: 'stone' });
  else softBox(s, x, y, z, w, h, d, STONE, { round: .06, skin: 'stone', wobble: .015 });
}
function lamp(s: Shape, x: number, y: number, z: number) {
  s.lathe(x, y, z, [[.12, 0], [.17, .08], [.17, .34], [.1, .4]], [P.lamp, P.lampHot], { sides: 6, glow: 1, skin: 'flat' });
  for (const dy of [0, .36]) s.box(x, y + dy, z, .34, .05, .34, P.timber, { skin: 'grain' });
  s.light(x, y + .2, z);
}
// A curved gable surface, with gently dipped ridge and ragged eaves. Seams live in the skin.
function roof(s: Shape, w: number, d: number, eave: number, rise: number, cloth = false) {
  const nx = s.detail < .75 ? 4 : 8, nz = s.detail < .75 ? 3 : 6, points: number[] = [], tris: number[] = [], hints: number[] = [], uv: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = (i / nx - .5) * w, z = (j / nz - .5) * d;
    const slope = 1 - Math.abs(2 * i / nx - 1);
    const y = eave + rise * slope ** 1.3 - .1 * Math.sin(Math.PI * j / nz) + .025 * Math.cos(i * 3 + j * 2);
    points.push(x, y, z); hints.push(Math.sign(x) * .6, 1, 0); uv.push(z, Math.abs(x));
    if (i < nx && j < nz) { const a = j * (nx + 1) + i; tris.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); }
  }
  s.mesh(points, tris, cloth ? WALL : RAMP.hay, { hints, uvs: uv, skin: cloth ? 'flat' : 'thatch', cavity: .2, mottle: .24 });
  // Downward-facing underside and thick curved eave edges.
  s.mesh(points.map((v, i) => i % 3 === 1 ? v - .1 : v), tris, cloth ? WALL : RAMP.hay, { hints: hints.map(v => -v), skin: cloth ? 'flat' : 'thatch' });
  if (!cloth) {
    // Thick thatch edges follow the roof surface; no round timber-like border.
    for (const j of [0, nz]) for (let i = 0; i < nx; i++) {
      const a = (j * (nx + 1) + i) * 3, b = a + 3;
      s.poly([[points[a], points[a + 1], points[a + 2]], [points[b], points[b + 1], points[b + 2]], [points[b], points[b + 1] - .22, points[b + 2]], [points[a], points[a + 1] - .22, points[a + 2]]], RAMP.hay, { two: true, skin: 'thatch' });
    }
    for (const i of [0, nx]) for (let j = 0; j < nz; j++) {
      const a = (j * (nx + 1) + i) * 3, b = a + (nx + 1) * 3;
      s.poly([[points[a], points[a + 1], points[a + 2]], [points[b], points[b + 1], points[b + 2]], [points[b], points[b + 1] - .22, points[b + 2]], [points[a], points[a + 1] - .22, points[a + 2]]], RAMP.hay, { two: true, skin: 'thatch' });
    }
  }
  if (!cloth) s.sweep([[0, eave + rise, -d / 2], [0, eave + rise - .08, 0], [0, eave + rise, d / 2]], [.16, .18, .16], RAMP.hay, { sides: 8, steps: 2, skin: 'thatch' });
  s.shadowBox(0, eave, 0, w, rise, d);
}
function window(s: Shape, x: number, y: number, z: number, w = .85) {
  s.box(x, y, z, w, .85, .06, P.lamp, { glow: 1, skin: 'flat' });
  for (const dx of [-w / 2, 0, w / 2]) plank(s, x + dx, y - .06, z + .06, .08, .97, .13);
  for (const dy of [-.06, .42, .85]) plank(s, x, y + dy, z + .06, w + .16, .08, .13);
  s.light(x, y + .4, z + .15);
}
// Front opening is exactly 1 x 2 above the .15 floor. No door leaf blocks it.
function room(s: Shape, w: number, d: number, base: number, h: number, open = false, northWindow = false) {
  if (base > 0) { stone(s, -.65, base, 0, w - 1.3, .15, d); stone(s, w / 2 - .65, base, -1.85, 1.3, .15, 1.3); }
  else stone(s, 0, base, 0, w, .15, d);
  const y = base + .15, wallH = h - .15;
  if (base > 0) softBox(s, 0, y, d / 2 - .13, 1, 2, .26, WALL, { skin: 'plaster', round: .04 });
  if (!open) {
    for (const sign of [-1, 1]) {
      s.box(sign * (w / 4 + .25), y, d / 2 - .1, w / 2 - .5, .3, .3, STONE, { bevel: .04, skin: 'stone' });
      plank(s, sign * (w / 4 + .25), y + .65, d / 2 + .03, w / 2 - .5, .14, .16);
      s.box(sign * (w / 2 - .1), y, 0, .3, .3, d, STONE, { bevel: .04, skin: 'stone' });
    }
    s.box(0, y, -d / 2 + .1, w, .3, .3, STONE, { bevel: .04, skin: 'stone' });
    for (const x of [-1, 1]) softBox(s, x * (w / 4 + .25), y, d / 2 - .13, w / 2 - .5, wallH, .26, WALL, { skin: 'plaster', round: .04 });
    softBox(s, 0, y + 2, d / 2 - .13, 1, wallH - 2, .26, WALL, { skin: 'plaster', round: .04 });
    softBox(s, 0, y, -d / 2 + .13, w, wallH, .26, WALL, { skin: 'plaster', round: .04 });
    for (const x of [-w / 2 + .13, w / 2 - .13]) softBox(s, x, y, 0, .26, wallH, d, WALL, { skin: 'plaster', round: .04 });
    for (const x of [-w * .31, w * .31]) window(s, x, y + .9, d / 2 + .015);
    if (northWindow) s.at(0, 0, -d / 2 - .04, Math.PI, () => window(s, 0, y + 1, 0, w - 1));
  }
  for (const x of [-w / 2 + .1, w / 2 - .1]) for (const z of [-d / 2 + .1, d / 2 - .1]) plank(s, x, y, z, .3, wallH, .3);
  if (!open) for (const sign of [-1, 1]) s.at(sign * (w / 2 + .045), 0, 0, sign * Math.PI / 2, () => {
    plank(s, 0, y, .01, .16, wallH, .15);
    plank(s, 0, y + .65, .01, d, .14, .15);
    window(s, -d * .26, y + .95, .03, .7);
  });
  for (const z of [-d / 2, d / 2]) {
    plank(s, 0, base + h - .16, z, w, .18, .22);
    for (const x of [-w / 2 + .2, w / 2 - .2]) beam(s, [x, base + h - .7, z], [x - Math.sign(x) * .6, base + h - .18, z]);
  }
  s.shadowBox(0, base, 0, w, h, d);
}
function gables(s: Shape, w: number, d: number, y: number, rise: number) {
  for (const z of [-d / 2, d / 2]) {
    s.poly([[-w / 2, y, z], [0, y + rise, z], [w / 2, y, z]], WALL, { two: true, skin: 'plaster' });
    beam(s, [-w / 2, y, z], [0, y + rise, z]); beam(s, [0, y + rise, z], [w / 2, y, z]);
    plank(s, 0, y, z + .02, .15, rise, .16);
  }
}
function bed(s: Shape) {
  for (const x of [-.41, .41]) for (const z of [-.87, .87]) s.box(x, 0, z, .16, .4, .16, WOOD, { skin: 'grain' });
  s.box(0, .22, 0, 1, .13, 2, WOOD, { skin: 'grain' });
  if (s.detail < .75) s.box(0, .35, 0, .96, .15, 1.96, WALL, { bevel: .04, skin: 'flat' });
  else softBox(s, 0, .35, 0, .96, .15, 1.96, WALL, { round: .06, skin: 'flat' });
  s.box(0, .5, -.65, .75, .07, .4, P.plasterLight, { skin: 'flat' });
  s.box(0, .5, .35, .97, .035, .65, P.rust, { skin: 'flat' });
  s.shadowBox(0, 0, 0, 1, .5, 2);
}
export function homeBed(_v: number, _def: unknown, detail = 1) { const s = new Shape(9100, detail); bed(s); return s.done(); }
/** Construction pieces share the tent's local origin; do not also draw the registry model. */
export function homeTentParts(detail = 1) {
  const frame = new Shape(9110, detail), cloth = new Shape(9110, detail), furniture = new Shape(9110, detail);
  drawTent(frame, 'frame'); drawTent(cloth, 'cloth'); drawTent(furniture, 'furniture');
  return { frame: finishTent(frame), cloth: finishTent(cloth), furniture: finishTent(furniture) };
}
function table(s: Shape, w: number, d: number) {
  for (let i = 0; i < 4; i++) s.box(0, .7, (i - 1.5) * d / 4, w, .1, d / 4 - .015, WOOD, { skin: 'grain' });
  for (const x of [-w / 2 + .25, w / 2 - .25]) { for (const z of [-d * .32, d * .32]) s.box(x, 0, z, .14, .7, .14, WOOD, { skin: 'grain' }); s.box(x, .2, 0, .14, .12, d * .8, WOOD, { skin: 'grain' }); }
  s.shadowBox(0, .7, 0, w, .1, d);
}
export function homeTable(_v: number, _def: unknown, detail = 1) { const s = new Shape(9130, detail); table(s, 3, 1); return s.done(); }
export function homeDinnerTable(_v: number, _def: unknown, detail = 1) { const s = new Shape(9131, detail); table(s, 2, 2); return s.done(); }
export function homeBench(_v: number, _def: unknown, detail = 1) {
  const s = new Shape(9132, detail); plank(s, 0, .4, 0, 2, .1, .45); for (const x of [-.7, .7]) plank(s, x, 0, 0, .15, .4, .4); s.shadowBox(0, 0, 0, 2, .5, .45); return s.done();
}
export function homeLamp(_v: number, _def: unknown, detail = 1) {
  const s = new Shape(9133, detail); stone(s, 0, 0, 0, .45, .25, .45); plank(s, 0, .2, 0, .16, 2.6, .16); plank(s, .25, 2.65, 0, .6, .12, .14); lamp(s, .45, 2.1, 0); return s.done();
}
function oven(s: Shape) {
  for (const x of [-.78, .78]) stone(s, x, 0, 0, .44, .8, 2);
  stone(s, 0, .75, 0, 2, .2, 2);
  s.sweep([[0, .95, -.65], [0, .95, .7]], [.92, .88], STONE, { sides: 16, steps: 1, bore: .62, gap: Math.PI, cap: 'none', skin: 'stone', floor: .94 });
  s.box(0, .97, .3, .9, .04, 1, P.lamp, { glow: 1, skin: 'flat' }); s.light(0, 1.1, .6);
  s.lathe(0, 1.7, -.5, [[.22, 0], [.18, .1], [.18, 1.15], [.26, 1.2]], [P.iron, P.pewter], { sides: 8, skin: 'flat' });
  s.shadowBox(0, 0, 0, 2, 1.8, 2);
}
export function homeOven(_v: number, _def: unknown, detail = 1) { const s = new Shape(9140, detail); oven(s); return s.done(); }
export function homeKitchen(v: number, _def: unknown, detail = 1) {
  const s = new Shape(9150, detail); room(s, 6, 5, 0, 2.6, true);
  // North and west enclosures leave the east counter open toward the river.
  if (v) {
    for (const x of [-1.75, 1.75]) softBox(s, x, .15, 2.37, 2.5, 2.3, .26, WALL, { skin: 'plaster' });
    softBox(s, 0, 2.15, 2.37, 1, .3, .26, WALL, { skin: 'plaster' });
    softBox(s, 2.87, .15, 0, .26, .75, 5, WALL, { skin: 'plaster' });
    softBox(s, 2.87, 2.2, 0, .26, .25, 5, WALL, { skin: 'plaster' });
    s.at(3.01, 0, 0, Math.PI / 2, () => window(s, 0, 1.1, 0, 3.8));
    softBox(s, 0, .15, -2.37, 5.7, 2.3, .26, WALL, { skin: 'plaster' }); softBox(s, -2.87, .15, -1, .26, 2.3, 2.7, WALL, { skin: 'plaster' }); gables(s, 6, 5, 2.6, 1.3); }
  roof(s, 6.6, 5.6, 2.6, v ? 1.3 : .4, !v);
  s.at(-1.8, .15, -1.2, 0, () => oven(s));
  if (v) { stone(s, -1.8, 2.8, -1.2, .55, 1.6, .55); s.box(-1.8, 4.4, -1.2, .65, .12, .65, P.iron, { skin: 'flat' }); } s.at(0, .15, .5, 0, () => table(s, 3, 1));
  plank(s, 2.55, .15, 0, .5, .7, 4.3); plank(s, 2.55, .85, 0, .8, .1, 4.5); lamp(s, 2.6, 1.8, 2.2);
  return s.done();
}
export function homeSmall(v: number, _def: unknown, detail = 1) {
  const s = new Shape(9160, detail); const y = v === 2 ? 5 : 2.5;
  room(s, 5, 5, 0, 2.5); if (v === 2) room(s, 5, 5, 2.5, 2.5);
  gables(s, 5, 5, y, 1.3); roof(s, 5.6, 5.6, y, 1.3);
  // Shared sleeping room: three beds, an open centre aisle and unobstructed south entry.
  for (const [x, z] of (v === 2 ? [[-1.6, -.9], [-1.6, 1.2], [0, -.9]] : [[-1.6, -.9], [1.6, -.9], [-1.6, 1.2]])) s.at(x, .15, z, 0, () => bed(s));
  if (v === 2) for (let i = 0; i < 10; i++) plank(s, 1.65, .15 + i * .25, 1.65 - i * .3, 1, .25, .32);
  if (v) s.at(0, 0, 3.5, 0, () => { stone(s, 0, 0, 0, 5, .15, 2); for (const x of [-2.35, 2.35]) plank(s, x, .15, .85, .24, 2.15, .24); roof(s, 5.5, 2.3, 2.25, .25); });
  return s.done();
}
export function homeMapRoom(_v: number, _def: unknown, detail = 1) {
  const s = new Shape(9170, detail); room(s, 7, 6, 0, 2.8, false, true); gables(s, 7, 6, 2.8, 1.5); roof(s, 7.6, 6.6, 2.8, 1.5);
  s.at(0, .15, -.4, 0, () => table(s, 3, 2)); s.box(0, .96, -.4, 2.6, .015, 1.6, P.sand, { skin: 'flat' });
  s.at(2.5, .15, 0, 0, () => bed(s));
  for (let i = 0; i < 3; i++) s.box(-2.8 + i * .55, 1.65, 3.07, .45, .65, .025, WALL, { skin: 'flat' });
  return s.done();
}
export function homeSmokehouse(_v: number, _def: unknown, detail = 1) {
  const s = new Shape(9180, detail); room(s, 3, 4, 0, 2.6, true); roof(s, 3.6, 4.6, 2.6, 1.5);
  softBox(s, 0, .15, -1.85, 3, 2.4, .3, WOOD, { skin: 'grain' });
  s.at(-.5, .15, -.8, 0, () => oven(s)); stone(s, -.5, 2.5, -.9, .55, 2, .55);
  for (const y of [1, 1.6, 2.15]) plank(s, 1.05, y, -.7, .45, .08, 2.2);
  for (let i = 0; i < 5; i++) s.sweep([[.8, 2.2, -1.4 + i * .4], [.8, 1.85, -1.4 + i * .4]], [.07, .12], RAMP.hay, { sides: 6, steps: 1, skin: 'thatch' });
  lamp(s, 1.3, 1.65, 1.8); return s.done();
}
export function homeSeedShed(_v: number, _def: unknown, detail = 1) {
  const s = new Shape(9190, detail); room(s, 3, 3, 0, 2.5, true); roof(s, 3.6, 3.6, 2.5, 1.3);
  softBox(s, 0, .15, -1.35, 3, 2.3, .3, WOOD, { skin: 'grain' });
  for (const y of [.35, 1.05]) for (const x of [-.85, 0, .85]) {
    plank(s, x, y, -.9, .8, .4, .6); s.box(x, y + .4, -.9, .65, .04, .45, RAMP.hay, { skin: 'thatch' });
  }
  lamp(s, 1.25, 1.7, 1.2); return s.done();
}
function fence(s: Shape, length: number) {
  const n = Math.ceil(length / 2); for (let i = 0; i <= n; i++) plank(s, -length / 2 + i * length / n, 0, 0, .15, 1, .15);
  for (const y of [.35, .8]) plank(s, 0, y, 0, length, .12, .1);
}
export function homeBeastYard(_v: number, _def: unknown, detail = 1) {
  const s = new Shape(9200, detail);
  for (const x of [-3.9, 3.9]) s.at(x, 0, 0, Math.PI / 2, () => fence(s, 5.8));
  s.at(0, 0, -2.9, 0, () => fence(s, 7.8));
  for (const x of [-2.5, 2.5]) s.at(x, 0, 2.9, 0, () => fence(s, 2.8)); // 2.2 m open gate, no leaf.
  s.at(-2.1, 0, -1.7, 0, () => { room(s, 3, 2, 0, 2.3, true); roof(s, 3.5, 2.5, 2.3, 1); });
  stone(s, 2.8, 0, -1.5, .9, .25, 2); for (const x of [2.38, 3.22]) plank(s, x, .25, -1.5, .08, .3, 2);
  for (const z of [-2.45, -.55]) plank(s, 2.8, .25, z, .9, .3, .08);
  return s.done();
}
export function homeWatchPost(_v: number, _def: unknown, detail = 1) {
  const s = new Shape(9210, detail); stone(s, 0, 0, 0, 3, .5, 3);
  for (const x of [-1.35, 1.35]) for (const z of [-1.35, 1.35]) plank(s, x, .5, z, .18, 2, .18);
  roof(s, 3, 3, 2.5, .2, true); lamp(s, 1, 1.75, 1.1);
  for (let i = 0; i < 2; i++) stone(s, 0, i * .2, 1.7 - i * .15, 1, .2, .5);
  plank(s, -1, 1.2, .5, .6, .65, .08); beam(s, [-1, 1.85, .5], [-1, 2.5, .5], .025);
  return s.done();
}
export function homeHeartstone(v: number, _def: unknown, detail = 1) {
  const s = new Shape(9220, detail);
  stone(s, 0, 0, 0, 10, .03, 10);
  for (const x of [-3, 3]) stone(s, x, .03, 4.8, 4, .65, .4);
  for (const x of [-4.8, 4.8]) stone(s, x, .03, 0, .4, .65, 9.6);
  s.lathe(0, 0, 0, [[1.9, 0], [2, .12], [2, .3], [1.9, .38]], STONE, { sides: 32, skin: 'stone' });
  s.lathe(0, .38, 0, [[.55, 0], [.55, .2], [.45, .26]], STONE, { sides: 16, skin: 'stone' });
  // Twin lobes and a tapering lower point form the heart, all states keep identical geometry.
  s.sweep([[0, .72, 0], [-.4, 1.45, 0], [-.4, 1.8, 0]], [.12, .48, .35], STONE, { sides: 10, steps: 2, skin: 'stone' });
  s.sweep([[0, .72, 0], [.4, 1.45, 0], [.4, 1.8, 0]], [.12, .48, .35], STONE, { sides: 10, steps: 2, skin: 'stone' });
  for (let i = 0; i < 6; i++) s.at(0, 0, 0, i * Math.PI / 3, () => {
    s.poly([[0, .04, 2], [-.5, .04, 3], [0, .04, 4], [.5, .04, 3]], STONE, { two: true, skin: 'stone' });
    const tone = i < v ? P.lumeLight : P.tealDeep;
    s.poly([[0, .05, 2.15], [-.36, .05, 3], [0, .05, 3.85], [.36, .05, 3]], tone, { two: true, glow: i < v ? 2 : 0, skin: 'flat' });
    if (i < v) s.light(0, .1, 3);
  });
  s.sweep([[0, .8, .14], [-.1, 1.2, .43], [.1, 1.5, .45], [0, 1.8, .4]], [.025, .025, .025, .025], v ? P.lumeLight : P.tealDeep, { sides: 6, steps: 1, glow: v ? 2 : 0, skin: 'flat' });
  return s.done();
}

/** Optional door leaf for the caller. Origin is the lower left hinge; rotate around Y.
 * Place at [-.5, .15, depth/2 + .08] for a south-facing entry. The registry models leave
 * their 1 x 2 openings clear. Attach this only once, with collision following its angle. */
export function homeDoorParts(detail = 1) {
  const s = new Shape(9230, detail);
  for (let i = 0; i < 5; i++) plank(s, .1 + i * .2, 0, 0, .195, 1.98, .08);
  for (const y of [.3, 1.5]) s.box(.5, y, .05, .95, .09, .04, P.timber, { skin: 'grain' });
  s.box(.85, .9, .08, .07, .12, .08, P.iron, { skin: 'flat' });
  return { leaf: s.done(), hinge: [0, 0, 0] as const };
}

/** Chairs at the ends of the dinner table; benches seat the other six people. */
export function homeChair(_v: number, _def: unknown, detail = 1) {
  const s = new Shape(9240, detail);
  plank(s, 0, .42, 0, .6, .08, .6);
  for (const x of [-.23, .23]) for (const z of [-.23, .23]) plank(s, x, 0, z, .1, z < 0 ? 1.05 : .42, .1);
  for (const y of [.68, .92]) plank(s, 0, y, -.23, .56, .12, .1);
  s.shadowBox(0, 0, 0, .6, 1.05, .6); return s.done();
}
/** Outbound and return chests use different carved marks, not generated lettering. */
export function homeCarryingChest(v: number, _def: unknown, detail = 1) {
  const s = new Shape(9250, detail);
  s.box(0, 0, 0, 1, .55, .65, WOOD, { bevel: .04, skin: 'grain' });
  s.box(0, .55, 0, 1.02, .1, .67, WOOD, { bevel: .025, skin: 'grain' });
  for (const x of [-.35, .35]) s.box(x, .01, .333, .07, .63, .025, P.iron, { skin: 'flat' });
  s.box(0, .42, .347, .1, .18, .04, P.iron, { skin: 'flat' });
  for (let i = 0; i <= v; i++) s.box(-.08 + i * .16, .16, .334, .06, .14, .02, P.sand, { skin: 'flat' });
  s.shadowBox(0, 0, 0, 1, .65, .67); return s.done();
}
/** Bell origin is its suspension, for rocking around Z. Place at [2.7, 2.2, 2.7]. */
export function homeKitchenBellParts(detail = 1) {
  const s = new Shape(9260, detail);
  s.lathe(0, -.4, 0, [[.2, 0], [.2, .06], [.12, .18], [.1, .32], [.035, .4]], [P.ochre, P.gold, P.butter], { sides: 12, skin: 'flat' });
  s.sweep([[0, -.45, 0], [0, -.25, 0]], [.035, .035], [P.iron, P.pewter], { sides: 6, steps: 1, cap: 'none', skin: 'flat' });
  return { bell: s.done(), pivot: [2.7, 2.2, 2.7] as const };
}
