import { farmPart, farmPartParts, farmFenceEnd } from '../../src/features/props/builders/parts.ts';
import { fieldActors, type FieldActor } from './field-actors.view.ts';
import type { Item as Good, Mood } from '../../src/game/farming-lab/state.sim.ts';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { chest as chestGeometry, stove } from '../../src/features/props/builders/stations.ts';
import { fence as fenceGeometry } from '../../src/features/props/builders/town.ts';
import { grassTuft, flower, berryBush } from '../../src/features/props/builders/plants.ts';
import { Shape } from '../../src/features/props/shape.ts';
import { P, RAMP } from '../../src/features/props/palette.ts';
import { DEPTH, LIGHT_SUN, WIDTH, cell, hasMoss, hatchShut, isChest, point } from '../../src/game/farming-lab/board.sim.ts';
import type { Lab } from '../../src/game/farming-lab/lab.sim.ts';


/** What the scene draws for one tile, read from the lab's tiles and worked-out land. */
function look(lab: Lab, x: number, z: number) {
  const i = cell(x, z),
    t = lab.s.tiles[i],
    land = lab.run.land;
  return {
    surface: t.surface === 'soil' ? 'grass' : t.surface,
    cover: t.cover === 'hatch' ? (hatchShut(t) ? 'roof' : 'none') : t.cover,
    hatch: t.cover === 'hatch',
    part: t.part,
    plant: t.plant,
    furrow: t.soil === 'churned',
    stubble: t.soil === 'stubble',
    height: t.h,
    crop: t.plant === 'wheat' ? t.stage : -1,
    wet: land.water[i] === 1,
    damp: land.damp[i] === 1,
    shaded: land.light[i] !== LIGHT_SUN,
    moss: hasMoss(t),
    flow: land.flow[i] >= 0 ? point(land.flow[i]) : null,
  };
}
const SPRITE: Record<string, string> = {
  thistlehog: 'thistlehog-calmed',
  lanternfly: 'lanternfly-world',
  rootsnare: 'rootsnare-calmed',
  bramble: 'boar-calmed',
};
/** The first Mossling is the rigged model; every other creature and person is a sprite. */
const mossling = (lab: Lab) => lab.s.actors.find((a) => a.kind === 'mossling' && a.at >= 0);
type Behavior = 'searching' | 'walking' | 'settling' | 'shedding' | 'resting' | 'startled';
const BEHAVIOR: Record<Mood, Behavior> = {
  seek: 'searching',
  go: 'walking',
  settle: 'settling',
  give: 'shedding',
  rest: 'resting',
  startled: 'startled',
  blocked: 'resting',
};
type Batch = THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;
// Keep each terrace lip, but shorten its display height so the near bank cannot hide the current.
const elevation = (height: number) => height * 0.35;

/** A small, real-art garden. The lab owns every rule; this module only reads and draws it. */
export function createLabView(
  host: HTMLElement,
  pick: (x: number, z: number) => void,
  hover: (x: number, z: number) => void,
) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d6dfcb');
  const camera = new THREE.OrthographicCamera(-7, 7, 5, -5, 0.1, 80);
  camera.position.set(18, 15, 21.5);
  camera.lookAt(7.5, 0, 5.5);
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;';
  canvas.setAttribute('aria-label', 'Editable garden: click a square to use the selected tool.');
  host.append(canvas);
  const skyLight = new THREE.HemisphereLight('#fff8d5', '#566650', 2.4);
  scene.add(skyLight);
  const sun = new THREE.DirectionalLight('#fff0cc', 3);
  sun.position.set(-5, 12, 8);
  scene.add(sun);

  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const batches: Batch[] = [];
  const pen = new THREE.Object3D();
  const tint = new THREE.Color();
  const vector = new THREE.Vector3();
  const pickVector = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let current: Lab | null = null;
  let hintX = -1,
    hintZ = -1;
  let disposed = false;
  const material = (color: number | string, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.94, ...extra });
    materials.add(m);
    return m;
  };
  const prop = material(0xffffff, { vertexColors: true });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const plane = new THREE.PlaneGeometry(1, 1);
  const disc = new THREE.CircleGeometry(0.5, 28);
  geometries.add(box);
  geometries.add(plane);
  geometries.add(disc);
  function batch(
    geometry: THREE.BufferGeometry,
    mat: THREE.Material,
    capacity = WIDTH * DEPTH * 4,
  ): Batch {
    geometries.add(geometry);
    const mesh = new THREE.InstancedMesh(geometry, mat, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    batches.push(mesh);
    scene.add(mesh);
    return mesh;
  }
  function put(
    mesh: Batch,
    x: number,
    y: number,
    z: number,
    sx = 1,
    sy = 1,
    sz = 1,
    turn = 0,
    color?: number,
  ) {
    pen.position.set(x, y, z);
    pen.scale.set(sx, sy, sz);
    pen.rotation.set(0, turn, 0);
    pen.updateMatrix();
    mesh.setMatrixAt(mesh.count, pen.matrix);
    if (color !== undefined) mesh.setColorAt(mesh.count, tint.setHex(color));
    mesh.count++;
  }
  function flat(mesh: Batch, x: number, y: number, z: number, sx: number, sz: number, turn = 0) {
    pen.position.set(x, y, z);
    pen.scale.set(sx, sz, 1);
    pen.rotation.set(-Math.PI / 2, 0, turn);
    pen.updateMatrix();
    mesh.setMatrixAt(mesh.count++, pen.matrix);
  }

  const earth = batch(box, material('#ffffff'));
  const top = batch(box, material('#ffffff'));
  const wetBank = batch(
    disc,
    material('#394f37', { transparent: true, opacity: 0.42, depthWrite: false }),
  );
  const water = batch(
    box,
    material('#589fa6', { roughness: 0.22, metalness: 0.08, transparent: true, opacity: 0.85 }),
  );
  const ripples = batch(box, material('#b9e7d9', { transparent: true, opacity: 0.55 }));
  const rockShape = new Shape(377);
  rockShape.rock(0, 0, 0, 0.85, 0.33, 0.8, [P.iron, P.pewter, P.ash], {
    level: 2,
    planes: 7,
    key: 0.6,
    mottle: 0.3,
  });
  const rock = batch(rockShape.done(), prop);
  const mossShape = new Shape(381);
  for (let i = 0; i < 6; i++)
    mossShape.rock(
      mossShape.rr(-0.3, 0.3),
      0.25,
      mossShape.rr(-0.25, 0.25),
      0.24,
      0.13,
      0.23,
      RAMP.grass,
      { level: 1, seat: false },
    );
  const moss = batch(mossShape.done(), prop);
  const grasses = batch(grassTuft(1), prop);
  const flowers = batch(flower(0), prop);
  const chests = batch(chestGeometry(0), prop);
  const fences = batch(fenceGeometry(0), prop);
  const posts = batch(fenceGeometry(1), prop);
  const cover = batch(
    box,
    material('#55846c', { transparent: true, opacity: 0.19, depthWrite: false }),
  );
  const coverBeam = batch(
    box,
    material('#94774c', { transparent: true, opacity: 0.53, depthWrite: false }),
  );
  const shade = batch(
    disc,
    material('#283f37', { transparent: true, opacity: 0.17, depthWrite: false }),
  );
  const leavesShape = new Shape(484);
  leavesShape.rock(0, 0.1, 0, 0.95, 0.62, 0.9, RAMP.oakLeaf, { level: 2, seat: false });
  for (let i = 0; i < 5; i++)
    leavesShape.rock(
      Math.cos(i * 2.4) * 0.37,
      Math.sin(i) * 0.09,
      Math.sin(i * 2.4) * 0.32,
      0.85,
      0.42,
      0.8,
      RAMP.oakLeaf,
      { level: 1, seat: false },
    );
  const leaves = batch(
    leavesShape.done(),
    material('#ffffff', {
      vertexColors: true,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  );
  const trunks = batch(box, material(P.bark, { transparent: true, opacity: 0.7 }));
  const fiberGeometry = grassTuft(2);
  const fiberPositions = fiberGeometry.getAttribute('position'),
    fiberColors = fiberGeometry.getAttribute('color');
  const fiberBase = new THREE.Color('#a7cdb7'),
    fiberTip = new THREE.Color('#fff3cf');
  for (let i = 0; i < fiberPositions.count; i++) {
    tint.copy(fiberBase).lerp(fiberTip, Math.min(1, fiberPositions.getY(i) * 3));
    fiberColors.setXYZ(i, tint.r, tint.g, tint.b);
  }
  const fiber = batch(fiberGeometry, material('#ffffff', { vertexColors: true }));
  const grainShape = new Shape(501);
  for (let i = 0; i < 4; i++) {
    const x = grainShape.rr(-0.12, 0.12),
      z = grainShape.rr(-0.08, 0.08);
    grainShape.tube(
      [
        [x, 0, z],
        [x + 0.08, 0.2, z],
      ],
      [0.022, 0.017],
      4,
      RAMP.grassDry,
    );
    grainShape.rock(x + 0.08, 0.12, z, 0.1, 0.16, 0.1, [P.gold, P.butter, P.lemon], { level: 1 });
  }
  const grain = batch(grainShape.done(), prop);
  const dropShadows = batch(
    disc,
    material('#2c3b2c', { transparent: true, opacity: 0.2, depthWrite: false }),
  );

  // Use the same painted four-stage wheat sheet as the campaign.
  const cropTexture = new THREE.TextureLoader().load(
    new URL('../../public/assets/crops/crops.png', import.meta.url).href,
  );
  cropTexture.colorSpace = THREE.SRGBColorSpace;
  cropTexture.magFilter = THREE.NearestFilter;
  cropTexture.minFilter = THREE.NearestFilter;
  textures.add(cropTexture);
  const crops: Batch[] = [];
  for (let stage = 0; stage < 4; stage++) {
    const geometry = new THREE.PlaneGeometry(0.95, 0.95);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + stage) / 4, 0.75 + uv.getY(i) / 4);
    const cropMaterial = new THREE.MeshBasicMaterial({
      map: cropTexture,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
    });
    materials.add(cropMaterial);
    crops.push(batch(geometry, cropMaterial));
  }

  const wildlife = fieldActors(scene);
  const pieces = {
    post: batch(farmFenceEnd(), prop),
    pusher: batch(farmPart('partPusher', 0), prop),
    clapper: batch(farmPart('partClapper', 0), prop),
    hive: batch(farmPart('partBeeBox', 0), prop),
    stove: batch(stove(), prop),
    lamp: batch(farmPart('partLamp', 0), prop),
  };
  const PIECE_OF: Partial<Record<string, keyof typeof pieces>> = {
    post: 'post',
    jobpost: 'post',
    beebox: 'hive',
    den: 'hive',
    stove: 'stove',
    table: 'stove',
    lamp: 'lamp',
  };
  const wheelParts = farmPartParts('partWheel', 0);
  const wheelBody = batch(wheelParts.stationary, prop),
    wheelRotor = batch(wheelParts.moving, prop);
  const hedge = batch(berryBush(), prop),
    thistles = batch(flower(1), material('#b29bc6', { vertexColors: true }));
  const glow = batch(
    disc,
    new THREE.MeshBasicMaterial({
      color: '#ffdb78',
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
  );
  materials.add(glow.material);
  const iconTexture = new THREE.TextureLoader().load('./assets/icons/act1-farm.png');
  iconTexture.colorSpace = THREE.SRGBColorSpace;
  iconTexture.magFilter = THREE.NearestFilter;
  textures.add(iconTexture);
  const storyTexture = new THREE.TextureLoader().load('./assets/icons/act1-found.png');
  storyTexture.colorSpace = THREE.SRGBColorSpace;
  storyTexture.magFilter = THREE.NearestFilter;
  textures.add(storyTexture);
  function card(tex: THREE.Texture, col: number, row: number, cols: number, rows: number) {
    const g = new THREE.PlaneGeometry(0.68, 0.68),
      uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (col + uv.getX(i)) / cols, 1 - (row + 1 - uv.getY(i)) / rows);
    const m = new THREE.MeshBasicMaterial({
      map: tex,
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    materials.add(m);
    return batch(g, m);
  }
  const farmIcon = (x: number, z: number) => card(iconTexture, x, z, 5, 3);
  const carrots = card(cropTexture, 3, 2, 4, 4);
  const goods: Record<Good, Batch> = {
    moss_fiber: fiber,
    wheat: grain,
    copper: farmIcon(1, 1),
    quill: farmIcon(0, 1),
    gear_spring: farmIcon(2, 1),
    carrot_seeds: farmIcon(3, 0),
    sunroot_seeds: farmIcon(3, 0),
    old_brass: card(storyTexture, 0, 0, 4, 2),
    honey: farmIcon(4, 1),
    wax: farmIcon(0, 2),
    frog_slick: farmIcon(3, 1),
    glow_dust: farmIcon(1, 2),
    vine_rope: farmIcon(2, 2),
    tusk_tip: farmIcon(3, 2),
    bread: card(storyTexture, 1, 1, 4, 2),
  };
  // The creature is the game's authored, rigged Mossling, including its walk and special clips.
  const mobModel = new THREE.Group();
  scene.add(mobModel);
  let mixer: THREE.AnimationMixer | null = null;
  let idle: THREE.AnimationAction | null = null;
  let walk: THREE.AnimationAction | null = null;
  let special: THREE.AnimationAction | null = null;
  let action: THREE.AnimationAction | null = null;
  let lastTime = 0;
  let previousX = 0,
    previousZ = 0;
  let previousState: Behavior | null = null,
    startledAt = 0;
  new GLTFLoader().load(
    new URL('../../public/assets/models/cast-mossling.glb', import.meta.url).href,
    (gltf) => {
      if (disposed) {
        gltf.scene.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.geometry.dispose();
            const ms = Array.isArray(object.material) ? object.material : [object.material];
            for (const m of ms) m.dispose();
          }
        });
        return;
      }
      const bounds = new THREE.Box3().setFromObject(gltf.scene);
      const height = bounds.max.y - bounds.min.y;
      gltf.scene.scale.setScalar(0.87 / height);
      gltf.scene.position.y = (-bounds.min.y * 0.87) / height;
      gltf.scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        const ms = Array.isArray(object.material) ? object.material : [object.material];
        for (const m of ms) materials.add(m);
      });
      mobModel.add(gltf.scene);
      mixer = new THREE.AnimationMixer(gltf.scene);
      for (const clip of gltf.animations) {
        const a = mixer.clipAction(clip);
        if (clip.name === 'walk') walk = a;
        else if (clip.name === 'special') special = a;
        else idle = a;
      }
      canvas.dataset.mossling = 'loaded';
    },
  );

  const ringMaterial = new THREE.MeshBasicMaterial({
    color: '#ffc43d',
    transparent: true,
    opacity: 0.97,
    side: THREE.DoubleSide,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  materials.add(ringMaterial);
  const ringGeometry = new THREE.RingGeometry(0.43, 0.5, 4, 1, Math.PI / 4);
  geometries.add(ringGeometry);
  const selection = new THREE.Mesh(ringGeometry, ringMaterial);
  selection.rotation.x = -Math.PI / 2;
  selection.scale.setScalar(1.38);
  selection.visible = false;
  scene.add(selection);
  selection.renderOrder = 9;
  const guideFillMaterial = new THREE.MeshBasicMaterial({
    color: '#ffcf59',
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  materials.add(guideFillMaterial);
  const guideFill = new THREE.Mesh(plane, guideFillMaterial);
  guideFill.rotation.x = -Math.PI / 2;
  guideFill.scale.setScalar(0.9);
  guideFill.renderOrder = 8;
  scene.add(guideFill);
  const arrowCanvas = document.createElement('canvas');
  arrowCanvas.width = 96;
  arrowCanvas.height = 112;
  const arrowContext = arrowCanvas.getContext('2d');
  if (arrowContext) {
    arrowContext.fillStyle = '#65482e';
    arrowContext.beginPath();
    arrowContext.roundRect(11, 3, 74, 65, 18);
    arrowContext.fill();
    arrowContext.fillStyle = '#ffdb71';
    arrowContext.beginPath();
    arrowContext.roundRect(15, 7, 66, 57, 14);
    arrowContext.fill();
    arrowContext.fillStyle = '#65482e';
    arrowContext.beginPath();
    arrowContext.moveTo(16, 72);
    arrowContext.lineTo(80, 72);
    arrowContext.lineTo(48, 106);
    arrowContext.closePath();
    arrowContext.fill();
    arrowContext.fillStyle = '#ffdb71';
    arrowContext.beginPath();
    arrowContext.moveTo(26, 76);
    arrowContext.lineTo(70, 76);
    arrowContext.lineTo(48, 99);
    arrowContext.closePath();
    arrowContext.fill();
    arrowContext.fillStyle = '#65482e';
    arrowContext.font = 'bold 42px Georgia';
    arrowContext.textAlign = 'center';
    arrowContext.fillText('!', 48, 49);
  }
  const arrowTexture = new THREE.CanvasTexture(arrowCanvas);
  arrowTexture.colorSpace = THREE.SRGBColorSpace;
  textures.add(arrowTexture);
  const arrowMaterial = new THREE.SpriteMaterial({
    map: arrowTexture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  materials.add(arrowMaterial);
  const guideArrow = new THREE.Sprite(arrowMaterial);
  guideArrow.scale.set(0.7, 0.82, 1);
  // Drawn over creatures, parts and roofs, so the next tile to build on is never hidden.
  arrowMaterial.depthTest = false;
  guideArrow.renderOrder = 20;
  scene.add(guideArrow);
  const emoteMaterial = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
  materials.add(emoteMaterial);
  const emoteCanvas = document.createElement('canvas');
  emoteCanvas.width = 128;
  emoteCanvas.height = 64;
  const ctx = emoteCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#fff7d8';
    ctx.beginPath();
    ctx.roundRect(4, 6, 119, 50, 22);
    ctx.fill();
    ctx.fillStyle = '#4f6741';
    ctx.font = 'bold 28px Georgia';
    ctx.textAlign = 'center';
    ctx.fillText('z z z', 64, 41);
  }
  const emoteTexture = new THREE.CanvasTexture(emoteCanvas);
  textures.add(emoteTexture);
  emoteMaterial.map = emoteTexture;
  const emote = new THREE.Sprite(emoteMaterial);
  emote.scale.set(0.8, 0.4, 1);
  scene.add(emote);
  const motes = batch(
    new THREE.SphereGeometry(0.04, 5, 4),
    material('#e8dfa2', { emissive: '#8d9a4a', emissiveIntensity: 0.5 }),
    12,
  );

  function resize() {
    const w = Math.max(host.clientWidth, 1),
      h = Math.max(host.clientHeight, 1);
    renderer.setSize(w, h, false);
    const aspect = w / h;
    // Fit the full patch, also on a portrait touch screen.
    const halfHeight = Math.max(7, 10.6 / aspect);
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  function tileAt(clientX: number, clientY: number) {
    const rect = canvas.getBoundingClientRect();
    const pixels = rect.height / (camera.top - camera.bottom);
    // Raised goods and the instruction marker belong to their own tile, even when their picture
    // sits above a different tile in this oblique camera. The visible thing is the click target.
    if (guideArrow.visible && hintX >= 0) {
      pickVector.copy(guideArrow.position).project(camera);
      const px = rect.left + ((pickVector.x + 1) * rect.width) / 2,
        py = rect.top + ((1 - pickVector.y) * rect.height) / 2;
      if (
        Math.abs(clientX - px) <= (guideArrow.scale.x * pixels) / 2 + 5 &&
        Math.abs(clientY - py) <= (guideArrow.scale.y * pixels) / 2 + 5
      )
        return { x: hintX, z: hintZ };
    }
    if (current)
      for (const good of current.s.goods) {
        const drop = point(good.at);
        const x = drop.x,
          z = drop.z,
          t = look(current, x, z);
        const y = elevation(t.height) + (t.surface === 'stone' ? 0.31 : t.wet ? -0.02 : 0.12);
        pickVector.set(drop.x + 0.21, y + 0.27, drop.z + 0.3).project(camera);
        const px = rect.left + ((pickVector.x + 1) * rect.width) / 2,
          py = rect.top + ((1 - pickVector.y) * rect.height) / 2;
        if (Math.hypot(clientX - px, clientY - py) <= Math.max(18, 0.3 * pixels)) return { x, z };
      }
    mouse.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((clientY - rect.top) / rect.height) * 2,
    );
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObject(earth, false)[0];
    if (!hit) return null;
    const x = Math.round(hit.point.x),
      z = Math.round(hit.point.z);
    return x >= 0 && x < WIDTH && z >= 0 && z < DEPTH ? { x, z } : null;
  }
  let downX = 0,
    downY = 0;
  const onDown = (event: PointerEvent) => {
    downX = event.clientX;
    downY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent) => {
    const t = tileAt(event.clientX, event.clientY);
    if (t) hover(t.x, t.z);
    canvas.style.cursor = t ? 'pointer' : 'default';
  };
  const onUp = (event: PointerEvent) => {
    if (Math.hypot(event.clientX - downX, event.clientY - downY) > 9) return;
    const t = tileAt(event.clientX, event.clientY);
    if (t) {
      hover(t.x, t.z);
      pick(t.x, t.z);
    }
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);

  function draw(lab: Lab, time: number, hint: { x: number; z: number } | null) {
    current = lab;
    const dusk = lab.run.land.night;
    const first = mossling(lab);
    const mob = { x: first?.x ?? 0, z: first?.z ?? 0, state: first ? BEHAVIOR[first.mood] : ('searching' as Behavior) };
    const actors: FieldActor[] = lab.s.actors
      .filter((a) => a.at >= 0 && a !== first)
      .map((a) => ({
        kind: SPRITE[a.kind] ?? a.kind,
        x: a.x,
        z: a.z,
        next: a.mood === 'go' ? 1 : -1,
        action: BEHAVIOR[a.mood],
        facing: 1,
        cargo: a.kind === 'dax' ? a.marks.length : a.kind === 'fox' || a.kind === 'bee' ? a.n : 0,
      }));
    (scene.background as THREE.Color).set(dusk ? '#838ba2' : '#d6dfcb');
    skyLight.color.set(dusk ? '#bdccff' : '#fff8d5');
    skyLight.intensity = dusk ? 1 : 2.4;
    sun.intensity = dusk ? 0.55 : 3;
    mobModel.visible = !!first;
    wildlife.draw(actors, time, (x, z) => elevation(lab.s.tiles[cell(x, z)].h));
    for (const b of batches) b.count = 0;
    for (let z = 0; z < DEPTH; z++)
      for (let x = 0; x < WIDTH; x++) {
        const tile = look(lab, x, z);
        const y = elevation(tile.height);
        const ditch = tile.surface === 'ditch' || tile.surface === 'spring';
        const floor = y - (ditch ? 0.22 : 0);
        const bottom = Math.min(-1.65, floor - 0.45);
        put(
          earth,
          x,
          (bottom + floor) / 2,
          z,
          1.001,
          floor - bottom,
          1.001,
          0,
          (x + z) % 3 === 0 ? 0xb49a70 : 0xa78d66,
        );
        const grassColor = (x * 7 + z * 3) % 4 === 0 ? 0x81914e : (x + z) % 2 ? 0x75864c : 0x7d8b50;
        put(
          top,
          x,
          floor + 0.025,
          z,
          1.001,
          0.05,
          1.001,
          0,
          ditch ? 0x564e38 : tile.surface === 'stone' ? 0x797d75 : grassColor,
        );
        if (tile.furrow) put(top, x, y + 0.07, z, 0.9, 0.03, 0.84, 0, 0x765137);
        if (tile.plant === 'hedge') put(hedge, x, y + 0.06, z, 0.65, 0.7, 0.65);
        if (tile.plant === 'flower' || tile.plant === 'thistle')
          for (const off of [-0.18, 0.16])
            put(
              tile.plant === 'flower' ? flowers : thistles,
              x + off,
              y + 0.06,
              z - off,
              1.35,
              1.5,
              1.35,
            );
        if (tile.plant === 'carrot')
          put(carrots, x, y + 0.36, z, 1.35, 1.35, 1.35, camera.rotation.y);
        // Parts with no model of their own yet borrow the nearest one; Astra draws them later.
        const piece = PIECE_OF[tile.part];
        if (piece) put(pieces[piece], x, y + 0.06, z, 0.86, 0.86, 0.86, 0, tile.part === 'den' ? 0x6b4a30 : undefined);
        // Storage parts (round/storage): plain placeholders until the lab's world draws them. A chute is a
        // wooden trough with a dark lip at the end it carries toward; the storehouse a crate under a roof.
        if (tile.part === 'chute') {
          const f = lab.s.tiles[cell(x, z)].face,
            ew = f % 2 === 0,
            dx = f === 0 ? 1 : f === 2 ? -1 : 0,
            dz = f === 1 ? 1 : f === 3 ? -1 : 0;
          put(top, x, y + 0.2, z, ew ? 1 : 0.46, 0.12, ew ? 0.46 : 1, 0, 0x9a7347);
          put(top, x, y + 0.27, z, ew ? 0.96 : 0.3, 0.03, ew ? 0.3 : 0.96, 0, 0x5f4229);
          put(top, x + dx * 0.4, y + 0.3, z + dz * 0.4, ew ? 0.12 : 0.5, 0.06, ew ? 0.5 : 0.12, 0, 0x3f2b1b);
        }
        if (tile.part === 'storehouse') {
          put(top, x, y + 0.42, z, 0.86, 0.76, 0.86, 0, 0xa0805a);
          put(top, x, y + 0.88, z, 1.02, 0.16, 1.02, 0, 0x6c4a31);
        }
        if (tile.part === 'lamp') flat(glow, x, y + 0.09, z, 5.2, 5.2);
        if (tile.part === 'bridge') put(top, x, y + 0.06, z, 1.0, 0.08, 0.7, 0, 0x9a7347);
        if (tile.part === 'gate') {
          put(fences, x, y + 0.05, z);
          if (!tile.wet) put(top, x, y + 0.02, z, 0.9, 0.3, 0.12, 0, 0x7a5a36);
        }
        if (tile.part === 'clock') put(wheelBody, x, y + 0.04, z, 0.55, 0.55, 0.55);
        if (tile.part === 'wheel') {
          put(wheelBody, x, y + 0.04, z, 0.75, 0.75, 0.75);
          const [px, py, pz] = wheelParts.pivot;
          pen.position.set(x + px * 0.75, y + 0.04 + py * 0.75, z + pz * 0.75);
          pen.scale.setScalar(0.75);
          pen.rotation.set(0, 0, tile.flow ? time * 2 : 0);
          pen.updateMatrix();
          wheelRotor.setMatrixAt(wheelRotor.count++, pen.matrix);
        }
        if (tile.damp && !ditch) flat(wetBank, x, y + 0.055, z, 0.95, 0.9);
        if (tile.wet) {
          put(water, x, floor + 0.085, z, 0.97, 0.08, 0.97);
          const dx = tile.flow ? tile.flow.x - x : 1,
            dz = tile.flow ? tile.flow.z - z : 0;
          const length = Math.hypot(dx, dz) || 1;
          for (let n = 0; n < 3; n++) {
            const progress = ((time * 0.65 + n / 3 + x * 0.17) % 1) - 0.5;
            const side = Math.sin(n * 5.7 + x + z) * 0.24;
            put(
              ripples,
              x + (dx / length) * progress - (dz / length) * side,
              floor + 0.135,
              z + (dz / length) * progress + (dx / length) * side,
              0.14,
              0.012,
              0.035,
              -Math.atan2(dz, dx),
            );
          }
        }
        if (tile.surface === 'stone') {
          put(rock, x, y + 0.04, z, 1, 1, 1, 0, tile.damp ? 0x697d73 : 0xb8b4a6);
          if (tile.moss) put(moss, x, y + 0.055, z, 1, 1, 1);
        }
        if (tile.stubble && tile.crop <= 0) put(top, x, y + 0.07, z, 0.8, 0.04, 0.8, 0, 0xc9b06a);
        if (!ditch && tile.surface === 'grass' && tile.crop < 0 && tile.part === 'none' && !tile.furrow) {
          put(
            grasses,
            x + Math.sin(x * 9.1 + z * 1.7) * 0.32,
            y + 0.05,
            z + Math.cos(x * 7.3 - z * 2.9) * 0.31,
            0.6,
            0.65,
            0.6,
            x * 1.3 + z,
          );
          if ((x * 3 + z * 7) % 11 === 0) put(flowers, x + 0.25, y + 0.05, z + 0.2, 0.7, 0.7, 0.7);
        }
        if (tile.crop >= 0) {
          const crop = crops[Math.min(3, tile.crop)];
          put(crop, x, y + 0.51, z, 1, 1, 1, camera.rotation.y);
        }
        if (isChest(tile.part)) {
          const s = tile.part === 'bigchest' ? 1.15 : 0.9;
          put(chests, x, y + 0.05, z, s, s, s);
        }
        if (tile.part === 'fence') {
          put(fences, x, y + 0.05, z);
          put(posts, x + 0.45, y + 0.05, z);
        }
        if (tile.hatch && tile.cover === 'none') put(coverBeam, x, y + 1.76, z - 0.48, 1.03, 0.045, 0.04);
        if (tile.cover !== 'none') {
          flat(shade, x, y + 0.06, z, 0.97, 0.94);
          if (tile.cover === 'roof') {
            put(cover, x, y + 1.7, z, 1.02, 0.07, 1.02);
            put(coverBeam, x, y + 1.76, z - 0.48, 1.03, 0.045, 0.04);
            put(coverBeam, x - 0.46, y + 0.85, z - 0.45, 0.055, 1.7, 0.055);
          } else {
            put(trunks, x - 0.38, y + 1.03, z - 0.38, 0.12, 2.06, 0.12);
            put(leaves, x - 0.14, y + 1.94, z - 0.13, 1.05, 1, 1.05, x + z);
          }
        }
      }
    for (const good of lab.s.goods) {
      const drop = { ...point(good.at), item: good.item, id: good.id };
      const tile = look(lab, drop.x, drop.z);
      const y =
        elevation(tile.height) + (tile.surface === 'stone' ? 0.31 : tile.wet ? -0.02 : 0.12);
      flat(dropShadows, drop.x + 0.21, y + 0.015, drop.z + 0.3, 0.45, 0.33);
      const scale = drop.item === 'wheat' ? 1 : 1.25;
      const icon = drop.item !== 'wheat' && drop.item !== 'moss_fiber';
      const offset = drop.item === 'wax' ? -0.28 : 0.21;
      put(
        goods[drop.item],
        drop.x + offset,
        y + (icon ? 0.37 : 0) + Math.sin(time * 3 + drop.id) * 0.025,
        drop.z + 0.3,
        scale,
        scale,
        scale,
        icon ? camera.rotation.y : -0.25,
      );
    }
    for (const a of actors)
      if (a.cargo > 0 && (a.kind === 'dax' || a.kind === 'fox' || a.kind === 'bee')) {
        const y = elevation(lab.s.tiles[cell(Math.round(a.x), Math.round(a.z))].h);
        put(
          a.kind === 'dax' ? grain : a.kind === 'fox' ? goods.carrot_seeds : goods.honey,
          a.x + 0.22,
          y + 0.55,
          a.z + 0.2,
          0.5,
          0.5,
          0.5,
          camera.rotation.y,
        );
      }
    const mx = Math.max(0, Math.min(WIDTH - 1, Math.round(mob.x))),
      mz = Math.max(0, Math.min(DEPTH - 1, Math.round(mob.z)));
    const my = elevation(lab.s.tiles[cell(mx, mz)].h);
    const moving = mob.state === 'walking';
    const resting = mob.state === 'settling' || mob.state === 'resting';
    const shedding = mob.state === 'shedding';
    if (mob.state === 'startled' && previousState !== 'startled') startledAt = time;
    previousState = mob.state;
    const flinch = mob.state === 'startled' ? Math.max(0, 1 - (time - startledAt) / 0.35) : 0;
    const bob = moving ? Math.abs(Math.sin(time * 9)) * 0.055 : 0;
    const dx = mob.x - previousX,
      dz = mob.z - previousZ;
    if (moving && Math.hypot(dx, dz) > 0.001) mobModel.rotation.y = Math.atan2(dx, dz);
    previousX = mob.x;
    previousZ = mob.z;
    mobModel.position.set(mob.x, my + 0.08 + bob, mob.z);
    mobModel.scale.set(1 + flinch * 0.1, resting ? 0.78 : 1 - flinch * 0.12, 1 + flinch * 0.1);
    mobModel.rotation.x = flinch * -0.16;
    if (shedding) mobModel.rotation.z = Math.sin(time * 23) * 0.075;
    else mobModel.rotation.z = flinch * 0.08;
    const next = moving ? walk : shedding ? special : idle;
    if (next && next !== action) {
      action?.fadeOut(0.15);
      next.reset().fadeIn(0.15).play();
      action = next;
    }
    mixer?.update(Math.min(Math.max(0, time - lastTime), 0.1));
    lastTime = time;
    if (!!first) flat(dropShadows, mob.x, my + 0.065, mob.z, 0.73, 0.48);
    emote.visible = !!first && resting;
    emote.position.set(mob.x + 0.35, my + 1.3 + Math.sin(time * 2) * 0.03, mob.z);
    if (shedding)
      for (let n = 0; n < 9; n++) {
        const a = n * 2.4 + time * 1.1,
          r = 0.3 + 0.12 * Math.sin(time * 3 + n);
        put(
          motes,
          mob.x + Math.cos(a) * r,
          my + 0.5 + (n % 3) * 0.18,
          mob.z + Math.sin(a) * r,
        );
      }
    selection.visible = hint !== null;
    hintX = hint?.x ?? -1;
    hintZ = hint?.z ?? -1;
    guideFill.visible = guideArrow.visible = hint !== null;
    if (hint) {
      const hy = elevation(lab.s.tiles[cell(hint.x, hint.z)].h);
      selection.position.set(hint.x, hy + 0.09, hint.z);
      guideFill.position.set(hint.x, hy + 0.08, hint.z);
      // Over a roof or a tree the arrow stands above it, where it can be seen and clicked.
      const over = lab.s.tiles[cell(hint.x, hint.z)].cover !== 'none' ? 2.25 : 0.94;
      guideArrow.position.set(hint.x, hy + over + Math.sin(time * 3.8) * 0.1, hint.z);
      guideFillMaterial.opacity = 0.22 + Math.sin(time * 3.8) * 0.06;
    }
    for (const b of batches) {
      b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    }
    renderer.render(scene, camera);
    canvas.dataset.calls = String(renderer.info.render.calls);
    canvas.dataset.triangles = String(renderer.info.render.triangles);
  }

  return {
    draw,
    /** Where a point over the board shows on screen, `lift` tiles above the ground. */
    screenAt(x: number, z: number, lift = 0.05) {
      const y = elevation(current ? current.s.tiles[cell(Math.round(x), Math.round(z))].h : 0);
      vector.set(x, y + lift, z).project(camera);
      const rect = canvas.getBoundingClientRect();
      return {
        x: rect.left + ((vector.x + 1) * rect.width) / 2,
        y: rect.top + ((1 - vector.y) * rect.height) / 2,
      };
    },
    dispose() {
      wildlife.dispose();
      disposed = true;
      observer.disconnect();
      mixer?.stopAllAction();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      for (const b of batches) b.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
