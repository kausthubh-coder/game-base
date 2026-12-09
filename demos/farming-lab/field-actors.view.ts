import * as THREE from 'three';
import { WIDTH } from '../../src/game/farming-lab/board.sim.ts';
import type { Lab } from '../../src/game/farming-lab/lab.sim.ts';
import { MOSSLING, steps } from '../../src/game/farming-lab/numbers.sim.ts';
import type { Actor, Item, Mood, Species } from '../../src/game/farming-lab/state.sim.ts';
import { NEEDS, OWN_GOOD, bubbleFor } from './creature-cues.view.ts';
import { floorAt } from './ground.view.ts';

// One atlas of 16 x 16 cells. A species row holds its idle strip (cells 0-3), its walk strip (4-7) and, for a
// creature, the six held farm poses (8-13). Row 13 holds the need bubbles and action marks, the Hobb row's
// spare cells the quill and vine meter pieces, and the last two rows the goods and the crop paintings.
const SPECIES: Record<Species, string> = {
  mossling: 'mossling',
  thistlehog: 'thistlehog-calmed',
  bramble: 'boar-calmed',
  rootsnare: 'rootsnare-calmed',
  lanternfly: 'lanternfly-world',
  burrower: 'burrower',
  gearling: 'gearling',
  fox: 'fox',
  bee: 'bee',
  frog: 'frog',
  hobb: 'hobb',
  wren: 'wren',
  dax: 'dax',
};
/** The farm pose sheets (assets-src/fc-sprites): one column, rows in POSE order. Bramble walks in Wren's
 * steps with no mood of its own, so it keeps its idle and walk strips. */
const FARM: Partial<Record<Species, string>> = {
  mossling: 'mossling-farm',
  thistlehog: 'thistlehog-farm',
  rootsnare: 'rootsnare-farm',
  lanternfly: 'lanternfly-farm',
  burrower: 'burrower-farm',
  gearling: 'gearling-farm',
  fox: 'fox-farm',
  bee: 'bee-farm',
  frog: 'frog-farm',
};
const POSE: Record<Mood, number> = {
  seek: 0,
  settle: 1,
  give: 2,
  rest: 3,
  startled: 4,
  blocked: 5,
  go: -1,
};
const kinds = Object.keys(SPECIES) as Species[];
const cells = 16,
  side = 64;
const CUES = 13 * cells,
  BUBBLE = CUES,
  EMPTY_BUBBLE = CUES + 7,
  HAND = CUES + 8,
  STARTLE = CUES + 9,
  PUFF = CUES + 10,
  KEY = CUES + 13,
  QUILL = kinds.indexOf('hobb') * cells + 8,
  VINE = QUILL + 3,
  /** A sleep mark drawn here in code: Hobb's row has no farm poses, so its cell 14 is free. */
  SLEEP = QUILL + 6,
  GOODS = 14 * cells,
  CROPS = 15 * cells;
const ICON: Record<Item, number> = {
  wheat: GOODS,
  carrot_seeds: CUES + 11,
  sunroot_seeds: CUES + 12,
  moss_fiber: GOODS + 4,
  quill: GOODS + 5,
  copper: GOODS + 6,
  gear_spring: GOODS + 7,
  frog_slick: GOODS + 8,
  honey: GOODS + 9,
  wax: GOODS + 10,
  glow_dust: GOODS + 11,
  vine_rope: GOODS + 12,
  tusk_tip: GOODS + 13,
  old_brass: GOODS + 14,
  bread: GOODS + 15,
};
// Quill pieces round the Thistlehog's coat, in the contact sheet's pixels at a 70 px pose: piece, dx, dy, size.
// Up to three use the inner fan; four to six the wide one, inner pieces first.
const INNER = [
  [1, 0, -11, 17],
  [0, -13, -5, 16],
  [2, 13, -5, 16],
] as const;
const WIDE = [
  [1, -6, -12, 17],
  [1, 6, -12, 17],
  [0, -15, -6, 16],
  [2, 15, -6, 16],
  [0, -25, 4, 16],
  [2, 25, 4, 16],
] as const;
/** The winding key at the collar: sideways, then diagonal as it rolls, upright when wound. */
const KEYS = [
  [2, 6, -7],
  [1, 4, -13],
  [0, 0, -10],
] as const;
/** The tile step of each heading: east, south, west, north. */
const HEADING = [1, WIDTH, -1, -WIDTH] as const;
/** Seconds a new good bounces with a puff beside it. */
const POP = 0.6;

export function fieldActors(scene: THREE.Scene, camera: THREE.Camera, mosslingReady: () => void) {
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = cells * side;
  const ctx = atlas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  const texture = new THREE.CanvasTexture(atlas);
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  // Where each cell's painting starts from the top, and how much of the cell it fills, measured once on load.
  const top = new Float32Array(cells * cells).fill(0.3),
    fill = new Float32Array(cells * cells).fill(1);
  let disposed = false;
  function read(path: string, paint: (img: HTMLImageElement) => void) {
    const img = new Image();
    img.onload = () => {
      if (!disposed) {
        paint(img);
        texture.needsUpdate = true;
      }
    };
    img.src = './assets/' + path + '.png';
  }
  function copy(img: HTMLImageElement, cols: number, rows: number, src: number, dst: number) {
    const w = img.width / cols,
      h = img.height / rows;
    const x = (dst % cells) * side,
      y = Math.floor(dst / cells) * side;
    ctx.clearRect(x, y, side, side);
    ctx.drawImage(img, (src % cols) * w, Math.floor(src / cols) * h, w, h, x, y, side, side);
    measure(dst);
  }
  function measure(cell: number) {
    const x = (cell % cells) * side,
      y = Math.floor(cell / cells) * side;
    const { data } = ctx.getImageData(x, y, side, side);
    let first = side,
      last = -1,
      left = side,
      right = -1;
    for (let py = 0; py < side; py++)
      for (let px = 0; px < side; px++)
        if (data[(py * side + px) * 4 + 3] >= 82) {
          if (first === side) first = py;
          last = py;
          left = Math.min(left, px);
          right = Math.max(right, px);
        }
    if (last < 0) return;
    top[cell] = first / side;
    fill[cell] = Math.max(last - first + 1, right - left + 1) / side;
  }
  // A speech bubble drawn once into a cell: a dark rim, a cream face and a tail down to the left.
  function bubble(cell: number) {
    const x = (cell % cells) * side,
      y = Math.floor(cell / cells) * side;
    ctx.clearRect(x, y, side, side);
    ctx.fillStyle = '#3b2a1e';
    ctx.beginPath();
    ctx.roundRect(x + 3, y + 2, 58, 49, 14);
    ctx.moveTo(x + 13, y + 46);
    ctx.lineTo(x + 28, y + 46);
    ctx.lineTo(x + 7, y + 62);
    ctx.fill();
    ctx.fillStyle = '#fff6dd';
    ctx.beginPath();
    ctx.roundRect(x + 6, y + 5, 52, 43, 11);
    ctx.moveTo(x + 15, y + 44);
    ctx.lineTo(x + 25, y + 44);
    ctx.lineTo(x + 11, y + 56);
    ctx.fill();
  }
  // A small "z" over a larger one, cream in a dark rim, for a resting creature: its closed eyes are a few pixels
  // at board size, and a blind player read rest as settle.
  {
    const x = (SLEEP % cells) * side,
      y = Math.floor(SLEEP / cells) * side;
    ctx.clearRect(x, y, side, side);
    ctx.font = 'bold 34px Georgia';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#3b2a1e';
    ctx.fillStyle = '#fff6dd';
    for (const [text, size, zx, zy] of [['z', 34, 8, 58], ['z', 24, 36, 30]] as const) {
      ctx.font = `bold ${size}px Georgia`;
      ctx.strokeText(text, x + zx, y + zy);
      ctx.fillText(text, x + zx, y + zy);
    }
    measure(SLEEP);
  }
  read('icons/act1-farm', (img) => {
    for (let i = 0; i < 14; i++) copy(img, 5, 3, i, GOODS + i);
  });
  read('icons/act1-found', (img) => {
    copy(img, 4, 2, 0, GOODS + 14);
    copy(img, 4, 2, 5, GOODS + 15);
  });
  read('crops/crops', (img) => {
    for (let i = 0; i < 16; i++) copy(img, 4, 4, i, CROPS + i);
  });
  read('icons/farm-cues', (img) => {
    for (let i = 0; i < NEEDS.length; i++) {
      bubble(BUBBLE + i);
      const x = ((BUBBLE + i) % cells) * side,
        y = Math.floor((BUBBLE + i) / cells) * side;
      ctx.drawImage(img, (i % 4) * 32, Math.floor(i / 4) * 32, 32, 32, x + 12, y + 6, 40, 40);
    }
    bubble(EMPTY_BUBBLE);
    // The cream hand gets a dark outline so it shows on the cream bubble.
    const piece = document.createElement('canvas');
    piece.width = piece.height = 32;
    const pen2d = piece.getContext('2d')!;
    pen2d.drawImage(img, 96, 32, 32, 32, 0, 0, 32, 32);
    pen2d.globalCompositeOperation = 'source-in';
    pen2d.fillStyle = '#3b2a1e';
    pen2d.fillRect(0, 0, 32, 32);
    const hx = (HAND % cells) * side,
      hy = Math.floor(HAND / cells) * side;
    ctx.clearRect(hx, hy, side, side);
    for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]])
      ctx.drawImage(piece, 0, 0, 32, 32, hx + 4 + dx, hy + 4 + dy, 56, 56);
    ctx.drawImage(img, 96, 32, 32, 32, hx + 4, hy + 4, 56, 56);
    measure(HAND);
    copy(img, 4, 3, 10, STARTLE);
    copy(img, 4, 3, 11, PUFF);
    copy(img, 4, 3, 8, CUES + 11);
    copy(img, 4, 3, 9, CUES + 12);
  });
  read('icons/farm-meters', (img) => {
    for (let i = 0; i < 3; i++) copy(img, 3, 3, i, KEY + i);
    for (let i = 0; i < 6; i++) copy(img, 3, 3, 3 + i, QUILL + i);
  });
  const loaded = new Set<Species>();
  function load(kind: Species) {
    loaded.add(kind);
    const row = kinds.indexOf(kind) * cells;
    read('sprites/' + SPECIES[kind], (img) => {
      const rows = Math.round(img.height / (img.width / 4));
      for (let f = 0; f < 4; f++) {
        copy(img, 4, rows, f, row + f);
        copy(img, 4, rows, 5 * 4 + f, row + 4 + f);
      }
      if (kind === 'mossling') mosslingReady();
    });
    const farm = FARM[kind];
    if (farm)
      read('sprites/' + farm, (img) => {
        for (let p = 0; p < 6; p++) copy(img, 1, 6, p, row + 8 + p);
      });
  }
  // The lab replay waits for this sheet on every meadow before reading the renderer.
  load('mossling');

  const vertexShader = `attribute float frame;varying vec2 at;
      void main(){at=(vec2(mod(frame,16.),15.-floor(frame/16.))+uv)/16.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`;
  const fragmentShader = `uniform sampler2D atlas; uniform float night; varying vec2 at;
      void main(){vec4 paint=texture2D(atlas,at);if(paint.a<.32)discard;
        gl_FragColor=vec4(paint.rgb*mix(vec3(1.),vec3(.70,.76,.92),night),1.);
        #include <colorspace_fragment>
      }`;
  /** One instanced layer of atlas sprites: the creatures and goods in the scene, or the cues drawn over it. */
  function layer(limit: number, over: boolean) {
    const geometry = new THREE.PlaneGeometry();
    geometry.translate(0, 0.4, 0);
    const frames = new THREE.InstancedBufferAttribute(new Float32Array(limit), 1);
    geometry.setAttribute('frame', frames);
    const material = new THREE.ShaderMaterial({
      uniforms: { atlas: { value: texture }, night: { value: 0 } },
      side: THREE.DoubleSide,
      vertexShader,
      fragmentShader,
      // Bubbles and marks are read over roofs and faded trees, as the guide arrow is: they draw in the
      // transparent pass, after the veiled roofs and trees, with no depth test.
      transparent: over,
      depthTest: !over,
      depthWrite: !over,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, limit);
    mesh.frustumCulled = false;
    if (over) mesh.renderOrder = 12;
    scene.add(mesh);
    return { mesh, frames, geometry, material, limit };
  }
  type Layer = ReturnType<typeof layer>;
  const body = layer(2048, false),
    cue = layer(256, true);
  const pen = new THREE.Object3D(),
    right = new THREE.Vector3(),
    up = new THREE.Vector3(),
    forward = new THREE.Vector3();
  function sprite(
    to: Layer,
    frame: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    angle = 0,
    flat = false,
  ) {
    const { mesh } = to;
    if (mesh.count >= to.limit) return;
    pen.position.set(x, y, z);
    pen.quaternion.copy(camera.quaternion);
    if (flat) pen.rotateX(-Math.PI * 0.34);
    pen.rotateZ(angle);
    pen.scale.set(w, h, 1);
    pen.updateMatrix();
    to.frames.setX(mesh.count, frame);
    mesh.setMatrixAt(mesh.count++, pen.matrix);
  }
  /** A sprite centred on a point that lies `side` right, `lift` up and `near` toward the camera from x, y, z. */
  function beside(
    to: Layer,
    frame: number,
    x: number,
    y: number,
    z: number,
    across: number,
    lift: number,
    near: number,
    size: number,
    mirror = false,
  ) {
    const down = lift - 0.4 * size;
    sprite(
      to,
      frame,
      x + right.x * across + up.x * down + forward.x * near,
      y + right.y * across + up.y * down + forward.y * near,
      z + right.z * across + up.z * down + forward.z * near,
      mirror ? -size : size,
      size,
    );
  }
  /** Screen left or right of a move from the actor to a tile: -1, 0 or 1. */
  function facing(a: Actor, toward: number) {
    if (toward < 0) return 0;
    const dx = (toward % WIDTH) - a.x,
      dz = Math.floor(toward / WIDTH) - a.z,
      across = right.x * dx + right.z * dz;
    return across > 0.05 ? 1 : across < -0.05 ? -1 : 0;
  }
  const turned = new Int8Array(4096),
    lastX = new Float32Array(4096),
    lastZ = new Float32Array(4096),
    movedAt = new Float64Array(4096).fill(-Infinity);
  const restSteps = steps(MOSSLING.rest);
  // Goods seen for the first time, by id, to bounce them with a puff as they pop out.
  const seenId = new Int32Array(1024).fill(-1),
    seenAt = new Float64Array(1024);
  let seenLab: Lab | null = null;

  function creature(lab: Lab, a: Actor, time: number) {
    const { tiles } = lab.s,
      { water } = lab.run.land;
    const slot = a.id & 4095;
    // Bramble has no loop of its own: it walks in Wren's steps, so it walks while it has just moved.
    if (lastX[slot] !== a.x || lastZ[slot] !== a.z) {
      lastX[slot] = a.x;
      lastZ[slot] = a.z;
      movedAt[slot] = time;
    }
    const bramble = a.kind === 'bramble';
    const row = kinds.indexOf(a.kind) * cells,
      held = FARM[a.kind] !== undefined && a.mood !== 'go';
    const fly = a.kind === 'bee' || a.kind === 'lanternfly';
    const person = a.kind === 'hobb' || a.kind === 'wren' || a.kind === 'dax';
    const moving = a.mood === 'go' || (bramble && time - movedAt[slot] < 0.5);
    const size = a.kind === 'bramble' ? 1.68 : person ? 1.4 : 1.2;
    const y =
      floorAt(tiles[a.at]) +
      water[a.at] * 0.15 +
      0.035 +
      (tiles[a.at].surface === 'stone' ? 0.21 : 0) +
      (fly ? 0.5 + Math.sin(time * 5 + a.id) * 0.055 : 0);
    // On a part's tile (a jammed wheel, a box) it is drawn in front of the part, never inside it.
    const part = tiles[a.at].part,
      near = part !== 'none' && part !== 'bridge' && part !== 'jobpost' ? 0.8 : 0;
    const ax = a.x + forward.x * near,
      ay = y + forward.y * near,
      az = a.z + forward.z * near;
    // Face the way it moves, or what it looks at; a seeking creature turns its head slowly from side to side.
    const toward =
      a.kind === 'gearling' && a.mood === 'go'
        ? a.at + HEADING[a.dir & 3]
        : a.path.length
          ? a.path[0]
          : a.mood === 'blocked'
            ? a.target
            : -1;
    const way = facing(a, toward);
    if (way) turned[slot] = way;
    const flip =
      held && a.mood === 'seek'
        ? Math.floor(time / 1.7 + a.id * 0.37) % 2 === 1
        : turned[slot] < 0;
    const m = flip ? -1 : 1;
    let frame: number,
      w = size,
      h = size,
      lift = 0,
      angle = 0;
    if (held) {
      frame = row + 8 + POSE[a.mood];
      if (a.mood === 'rest') {
        // Slow breathing. A resting Mossling fluffs up as its next shed comes near.
        h *= 1 + 0.025 * Math.sin(time * 2.2 + a.id);
        if (a.kind === 'mossling') w *= 1 + 0.16 * Math.min(1, a.t / restSteps);
      } else if (a.mood === 'settle') angle = 0.07 * Math.sin(time * 10 + a.id);
      else if (a.mood === 'startled') lift = 0.14 * Math.abs(Math.sin(time * 9 + a.id));
      else if (a.mood === 'give') lift = 0.1;
    } else {
      const f = Math.floor(time * (moving ? 8 : 4) + a.id) % 4;
      frame = row + (moving ? 4 : 0) + (moving || !person ? f : f % 2);
      if (a.kind === 'burrower' && moving) h *= 0.6;
    }
    sprite(body, frame, ax, ay + lift, az, m * w, h, angle);
    const head = size * (0.9 - top[frame]),
      px = size / 70;
    if (a.kind === 'thistlehog' && a.n > 0) {
      const fan = a.n <= 3 ? INNER : WIDE;
      for (let q = 0; q < Math.min(a.n, fan.length); q++) {
        const quill = fan[q],
          s = quill[3];
        const cell = QUILL + (m < 0 ? 2 - quill[0] : quill[0]);
        beside(body, cell, ax, ay + lift, az, quill[1] * px * m, head - (quill[2] + s / 2) * px, 0.06, (s * px) / fill[cell]);
      }
    }
    if (a.kind === 'gearling' && held) {
      const key = KEYS[a.n ? 2 : a.m >= 3 ? 1 : 0],
        cell = KEY + key[0];
      beside(body, cell, ax, ay + lift, az, key[1] * px * m, head - (key[2] + 7.5) * px, 0.06, (15 * px) / fill[cell], m < 0);
    }
    if (a.kind === 'rootsnare')
      for (const v of a.marks) {
        // Each length lies on the ground toward the tile it grew onto, so the count reads and the tile shows.
        const dx = (v % WIDTH) - a.x,
          dz = Math.floor(v / WIDTH) - a.z,
          across = right.x * dx + right.z * dz;
        const cell = VINE + (across < -0.3 ? 0 : across > 0.3 ? 2 : 1);
        beside(body, cell, a.x + dx * 0.5, y, a.z + dz * 0.5, 0, 0.12, 0.04, 0.62 / fill[cell]);
      }
    if (a.mood === 'startled') beside(cue, STARTLE, ax, ay + lift, az, 0, head + 0.12, 0, 0.6 / fill[STARTLE]);
    // Resting: a sleep mark drifts up beside the head every 2.4 s, slower than any other cue.
    if (held && a.mood === 'rest') {
      const drift = ((time + a.id * 0.7) % 2.4) / 2.4;
      beside(cue, SLEEP, ax, ay, az, (0.3 + 0.1 * drift) * m, head + 0.12 + 0.22 * drift, 0, 0.5 / fill[SLEEP]);
    }
    const need = bubbleFor(lab, a);
    if (need) {
      const bob = 0.03 * Math.sin(time * 2.4 + a.id),
        bx = 0.34,
        by = head + 0.42 + bob;
      if (need === 'take') {
        const good = OWN_GOOD[a.kind];
        beside(cue, EMPTY_BUBBLE, ax, ay, az, bx, by, 0, 1);
        if (good) beside(cue, ICON[good], ax, ay, az, bx - 0.04, by + 0.05, 0, 0.6);
        beside(cue, HAND, ax, ay, az, bx + 0.27, by - 0.2, 0, 0.5);
      } else beside(cue, BUBBLE + NEEDS.indexOf(need), ax, ay, az, bx, by, 0, 1);
    }
    const cargo =
      a.kind === 'dax' && a.marks.length
        ? 'wheat'
        : a.kind === 'fox' && a.n
          ? 'carrot_seeds'
          : a.kind === 'bee' && a.n
            ? 'honey'
            : null;
    if (cargo) sprite(body, ICON[cargo], a.x + 0.23, y + 0.42, a.z + 0.19, 0.43, 0.43);
  }

  function draw(lab: Lab, time: number) {
    body.mesh.count = cue.mesh.count = 0;
    body.material.uniforms.night.value = Number(lab.run.land.night);
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    forward.set(0, 0, 1).applyQuaternion(camera.quaternion);
    const { tiles } = lab.s,
      { water } = lab.run.land;
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      if (t.plant !== 'wheat' && t.plant !== 'carrot') continue;
      const flat = water[i] !== 0;
      sprite(
        body,
        CROPS + (t.plant === 'wheat' ? t.stage : 11),
        i % WIDTH,
        floorAt(t) + (flat ? 0.17 : 0.05),
        Math.floor(i / WIDTH),
        1.02,
        flat ? 0.72 : 1.02,
        flat ? -0.82 : 0,
        flat,
      );
    }
    for (const a of lab.s.actors) {
      if (a.at < 0) continue;
      if (!loaded.has(a.kind)) load(a.kind);
      creature(lab, a, time);
    }
    // Goods already on the board when a lab opens do not pop.
    const fresh = seenLab !== lab;
    seenLab = lab;
    for (const g of lab.s.goods) {
      if (g.at < 0) continue;
      const slot = g.id & 1023;
      if (seenId[slot] !== g.id) {
        seenId[slot] = g.id;
        seenAt[slot] = fresh ? -Infinity : time;
      }
      if (g.held) {
        // A Rootsnare grips what it grabbed at its foot until it sleeps.
        for (const a of lab.s.actors)
          if (a.id === g.held && a.at >= 0) {
            const y = floorAt(tiles[a.at]) + water[a.at] * 0.15;
            beside(body, ICON[g.item], a.x, y, a.z, 0.36, 0.2, 0.08, 0.46);
          }
        continue;
      }
      const t = tiles[g.at],
        floating = water[g.at] !== 0,
        age = time - seenAt[slot];
      const pop = age < POP ? 1 - age / POP : 0;
      const x = (g.at % WIDTH) + 0.13,
        z = Math.floor(g.at / WIDTH) + 0.13;
      const y =
        floorAt(t) +
        (t.surface === 'stone' ? 0.25 : 0.035) +
        (floating ? 0.16 + 0.026 * Math.sin(time * 3 + g.id) : 0) +
        0.3 * pop * Math.abs(Math.sin(age * 10));
      sprite(body, ICON[g.item], x, y, z, 0.59, 0.59, g.rolling ? time * 5 : 0);
      if (pop > 0) beside(cue, PUFF, x, y, z, -0.28, 0.2, 0, (0.3 + 0.35 * pop) / fill[PUFF]);
    }
    body.frames.needsUpdate = body.mesh.instanceMatrix.needsUpdate = true;
    cue.frames.needsUpdate = cue.mesh.instanceMatrix.needsUpdate = true;
    cue.mesh.visible = cue.mesh.count > 0;
  }
  return {
    draw,
    dispose() {
      disposed = true;
      for (const l of [body, cue]) {
        l.mesh.dispose();
        l.geometry.dispose();
        l.material.dispose();
      }
      texture.dispose();
    },
  };
}
