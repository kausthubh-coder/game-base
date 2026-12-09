import * as THREE from 'three';
import { QUALITY, type Level } from '../../src/content/quality.ts';
import { farmFenceEnd, farmPart, farmPartParts } from '../../src/features/props/builders/parts.ts';
import { createPropMaterial } from '../../src/features/props/material.view.ts';
import { loadSkins } from '../../src/features/props/skins.view.ts';
import { crate } from '../../src/features/props/builders/clutter.ts';
import {
  berryBush,
  bush,
  flower,
  grassTuft,
  lilyPad,
  reeds,
} from '../../src/features/props/builders/plants.ts';
import { stove } from '../../src/features/props/builders/stations.ts';
import {
  DEPTH,
  SIZE,
  WIDTH,
  cell,
  gateOpen,
  hatchShut,
  point,
  toward,
} from '../../src/game/farming-lab/board.sim.ts';
import { capacity, stored } from '../../src/game/farming-lab/goods.sim.ts';
import type { Lab } from '../../src/game/farming-lab/lab.sim.ts';
import { MOSS, steps } from '../../src/game/farming-lab/numbers.sim.ts';
import { fieldActors } from './field-actors.view.ts';
import { fieldDecals } from './decals.view.ts';
import { elevation, fieldGround, floorAt } from './ground.view.ts';
import { meadowEdge } from './meadow.view.ts';
import { farmModels } from './models.view.ts';
import { channel } from './water.view.ts';

export function createLabView(
  host: HTMLElement,
  pick: (x: number, z: number) => void,
  hover: (x: number, z: number) => void,
  level: Level,
) {
  const scene = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(-7, 7, 5, -5, 0.1, 100);
  camera.position.set(17, 22, 21.4);
  camera.lookAt(7.5, 0.15, 5.5);
  const quality = QUALITY[level];
  const renderer = new THREE.WebGLRenderer({
    antialias: quality.msaa > 0,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, quality.pixelRatio) * quality.renderScale,
  );
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.dataset.quality = level;
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;';
  canvas.setAttribute('aria-label', 'Editable garden: click a square to use the selected tool.');
  host.append(canvas);
  scene.background = new THREE.Color('#bdc8a8');
  const skyLight = new THREE.HemisphereLight('#fff1d4', '#8c917c', 1.65);
  const sun = new THREE.DirectionalLight('#ffefd1', 1.6);
  sun.position.set(-5, 12, 8);
  scene.add(skyLight, sun);
  const ground = fieldGround(scene),
    streams = channel(scene, quality),
    decals = fieldDecals(scene);
  const wildlife = fieldActors(scene, camera, () => {
    canvas.dataset.mossling = 'loaded';
  });
  const margin = meadowEdge(scene, quality);
  const geometries = new Set<THREE.BufferGeometry>(),
    materials = new Set<THREE.Material>(),
    textures = new Set<THREE.Texture>();
  const pen = new THREE.Object3D(),
    tint = new THREE.Color(),
    vector = new THREE.Vector3(),
    pickVector = new THREE.Vector3();
  const ray = new THREE.Raycaster(),
    mouse = new THREE.Vector2();
  let current: Lab | null = null,
    hintX = -1,
    hintZ = -1,
    calls = -1,
    triangles = -1;
  type Batch = THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;
  const batches: Batch[] = [];
  const kit = createPropMaterial(),
    prop = kit.material;
  let disposed = false;
  kit.uniforms.uSkinOn.value = Number(quality.propTextures);
  kit.uniforms.uPropWind.value.set(0.8, 0.6, 0.24);
  if (quality.propTextures)
    void loadSkins('./assets/').then((skins) => {
      if (disposed) {
        skins.dispose();
        return;
      }
      kit.uniforms.uSkinMap.value.dispose();
      kit.uniforms.uSkinMap.value = skins;
    });
  const veiled = new THREE.MeshLambertMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  veiled.forceSinglePass = true;
  // The polished slab catches a narrow highlight before the moss softens it.
  const slick = new THREE.MeshPhongMaterial({
    vertexColors: true,
    color: 0x718185,
    shininess: 58,
    specular: 0x719aab,
  });
  function batch(g: THREE.BufferGeometry, mat: THREE.Material = prop, limit = SIZE) {
    const b = new THREE.InstancedMesh(g, mat, limit);
    b.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    b.frustumCulled = false;
    b.count = 0;
    scene.add(b);
    batches.push(b);
    geometries.add(g);
    materials.add(mat);
    return b;
  }
  function put(
    b: Batch,
    x: number,
    y: number,
    z: number,
    sx = 1,
    sy = sx,
    sz = sx,
    turn = 0,
    tilt = 0,
    roll = 0,
    color?: number,
  ) {
    pen.position.set(x, y, z);
    pen.scale.set(sx, sy, sz);
    pen.rotation.set(tilt, turn, roll, 'YXZ');
    pen.updateMatrix();
    if (color !== undefined) b.setColorAt(b.count, tint.setHex(color));
    b.setMatrixAt(b.count++, pen.matrix);
  }
  const models = farmModels(quality.propDetail);
  const structure = {
    supports: batch(models.supports),
    roof: batch(models.thatch),
    binding: batch(models.binding),
    roofFade: batch(models.thatch, veiled),
    slats: batch(models.slats, prop, SIZE * 5),
    slatsFade: batch(models.slats, veiled, SIZE * 5),
    gate: batch(models.gate),
    shutter: batch(models.shutter),
    clock: batch(models.clock),
    trough: batch(models.trough),
    bridge: batch(models.bridge),
    jobpost: batch(models.jobpost),
    table: batch(models.table),
    den: batch(models.den),
    stone: batch(models.stone),
    wetStone: batch(models.stone, slick),
    moss: batch(models.moss),
    clods: batch(models.clods),
    stubble: batch(models.stubble),
    tree: batch(models.tree, veiled),
    fence: batch(farmPart('partFence', 0, undefined, quality.propDetail)),
    post: batch(farmFenceEnd(), prop, SIZE * 2),
    lamp: batch(farmPart('partLamp', 0)),
    beebox: batch(farmPart('partBeeBox', 0)),
    stove: batch(stove()),
    chute: batch(farmPart('partChute', 1, undefined, quality.propDetail)),
    chuteLip: batch(models.chuteLip),
    crate: batch(crate(0)),
  };
  const plants = {
    grass: batch(grassTuft(1), prop, SIZE * 2),
    flowers: batch(flower(5), prop, SIZE * 2),
    thistle: batch(flower(4)),
    hedge: batch(berryBush()),
    bare: batch(bush(0)),
    reeds: batch(reeds(1), prop, SIZE * 3),
    lilies: batch(lilyPad(1)),
    rock: batch(models.stone, prop, SIZE * 3),
  };
  const collector = farmPartParts('partCollector', 2, quality.propDetail);
  // Use the empty collector body so an unopened chest does not contain painted goods.
  const body = batch(farmPart('partCollector', 0, undefined, quality.propDetail)),
    lid = batch(collector.moving);
  collector.stationary.dispose();
  const wheel = farmPartParts('partWheel', 0, quality.propDetail),
    axle = batch(wheel.stationary),
    rotor = batch(wheel.moving);
  const plane = new THREE.PlaneGeometry();
  geometries.add(plane);
  const occupied = new Uint8Array(SIZE),
    jammed = new Uint8Array(SIZE),
    wheelAngles = new Float32Array(SIZE);
  const wetSide = new Uint8Array(SIZE);
  const grow = steps(MOSS.grow),
    fade = steps(MOSS.fade);
  let lastTime = 0;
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
  function resize() {
    const w = Math.max(host.clientWidth, 1),
      h = Math.max(host.clientHeight, 1);
    renderer.setSize(w, h, false);
    const aspect = w / h;
    // Fit the full patch, also on a portrait touch screen.
    const halfHeight = Math.max(7.65, 10.85 / aspect);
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
        if (good.held || good.at < 0) continue;
        const drop = point(good.at);
        const x = drop.x,
          z = drop.z,
          t = current.tile(x, z);
        const y =
          floorAt(t) + (t.surface === 'stone' ? 0.25 : current.run.land.water[good.at] * 0.15);
        pickVector.set(drop.x + 0.13, y + 0.25, drop.z + 0.13).project(camera);
        const px = rect.left + ((pickVector.x + 1) * rect.width) / 2,
          py = rect.top + ((1 - pickVector.y) * rect.height) / 2;
        if (Math.hypot(clientX - px, clientY - py) <= Math.max(18, 0.3 * pixels)) return { x, z };
      }
    mouse.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((clientY - rect.top) / rect.height) * 2,
    );
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObject(ground.mesh, false)[0];
    return hit?.instanceId === undefined ? null : point(hit.instanceId);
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
    const changed = lab !== current;
    if (changed) {
      margin.rebuild(lab);
      wheelAngles.fill(0);
      wetSide.fill(0);
    }
    current = lab;
    const { land } = lab.run,
      { tiles } = lab.s,
      night = land.night;
    kit.uniforms.uPropTime.value = time;
    kit.uniforms.uPropNight.value = Number(night);
    skyLight.color.set(night ? 0xa5b9fc : 0xfff1d4);
    skyLight.intensity = night ? 0.95 : 1.65;
    sun.color.set(night ? 0xb5cafa : 0xffefd1);
    sun.intensity = night ? 0.57 : 1.6;
    ground.update(lab);
    streams.update(lab);
    streams.animate(time);
    margin.night(night);
    decals.draw(lab, time);
    wildlife.draw(lab, time);
    occupied.fill(0);
    jammed.fill(0);
    for (const a of lab.s.actors)
      if (a.at >= 0) {
        occupied[a.at] = 1;
        if (a.kind === 'gearling' && a.mood === 'blocked' && a.target >= 0) jammed[a.target] = 1;
      }
    for (const g of lab.s.goods) if (g.at >= 0 && !g.held) occupied[g.at] = 1;
    for (const b of batches) b.count = 0;
    const dt = Math.max(0, Math.min(0.1, time - lastTime));
    lastTime = time;
    for (let i = 0; i < SIZE; i++) {
      const t = tiles[i],
        x = i % WIDTH,
        z = Math.floor(i / WIDTH),
        y = floorAt(t),
        wet = land.water[i] !== 0;
      const flow = land.flow[i],
        face = ((1 - t.face) * Math.PI) / 2;
      const ditch = t.surface === 'ditch' || t.surface === 'spring';
      const waterY = y + 0.145;
      if (t.surface === 'stone') {
        put(
          land.damp[i] ? structure.wetStone : structure.stone,
          x,
          y,
          z,
          1,
          1,
          1,
          0.13 * (i % 5),
          0,
          0,
          land.shade[i] ? 0xadbad1 : 0xffffff,
        );
        for (let d = 0; d < 4; d++) {
          const n = toward(i, d);
          if (n >= 0 && land.water[n]) {
            wetSide[i] = d;
            break;
          }
        }
        const amount = (t.moss / grow) * (1 - Math.min(1, t.dry / fade));
        if (amount > 0) {
          const a = (wetSide[i] * Math.PI) / 2,
            offset = (1 - amount) * 0.34;
          put(
            structure.moss,
            x + Math.cos(a) * offset,
            y + 0.205,
            z + Math.sin(a) * offset,
            0.65 + 0.38 * amount,
            0.7,
            1.8 * amount,
            Math.PI / 2 - a,
          );
        }
      }
      if (t.soil === 'churned') put(structure.clods, x, y, z, 1, 1, 1, i * 0.61);
      if (t.soil === 'stubble')
        put(structure.stubble, x, wet ? waterY : y, z, 0.95, wet ? 0.46 : 1, 0.95);
      if (t.surface === 'spring') {
        for (let j = 0; j < 3; j++)
          put(
            plants.rock,
            x - 0.36 + j * 0.27,
            waterY - 0.075,
            z - 0.36 + (j % 2) * 0.05,
            0.32,
            0.66,
            0.25,
            j,
          );
        put(plants.reeds, x - 0.33, y + 0.13, z - 0.24, 0.51);
      }
      if (wet && flow < 0) put(plants.lilies, x - 0.08, waterY + 0.005, z, 0.6, 0.6, 0.6, i * 2.4);
      if (t.plant === 'reeds')
        for (let j = 0; j < 3; j++)
          put(plants.reeds, x + (j - 1) * 0.23, y, z + Math.sin(j * 4) * 0.2, 0.72 + 0.15 * j);
      if (t.plant === 'hedge') put(t.stage ? plants.hedge : plants.bare, x, y, z, 0.72, 0.8, 0.72);
      if (t.plant === 'flower' || t.plant === 'thistle')
        put(
          t.stage && t.timer === 0
            ? t.plant === 'flower'
              ? plants.flowers
              : plants.thistle
            : plants.grass,
          x,
          y,
          z,
          1.63,
          1.45,
          1.63,
          i,
        );
      if (
        t.plant === 'none' &&
        t.part === 'none' &&
        t.cover === 'none' &&
        t.surface === 'grass' &&
        t.soil === 'plain'
      ) {
        const patch = Math.sin(x * 0.81 + z * 0.49) + Math.sin(z * 1.2 - 0.4 * x);
        const hash = Math.abs(Math.sin((i + 1) * 127.1) * 43758.5453) % 1;
        if (hash < quality.plants * (0.26 + 0.17 * patch)) {
          const size = 0.58 + hash * 0.5;
          put(
            plants.grass,
            x + 0.34 * Math.sin(i * 1.7),
            y,
            z + 0.32 * Math.cos(i * 2.1),
            size,
            size * 0.78,
            size,
            i,
          );
          if (patch > 1.1)
            put(plants.grass, x - 0.26 * Math.cos(i), y, z - 0.28 * Math.sin(i), size * 0.61);
        }
      }
      if (t.cover === 'tree') put(structure.tree, x - 0.29, y, z - 0.28, 0.8, 0.87, 0.8, i);
      if (t.cover === 'roof' || t.cover === 'hatch') {
        const see = occupied[i] || t.plant !== 'none' || t.surface === 'stone' || t.part !== 'none';
        put(structure.supports, x, y, z);
        if (t.cover === 'roof') {
          put(see ? structure.roofFade : structure.roof, x, y + 1.17, z);
          if (see) put(structure.binding, x, y + 1.17, z);
        } else {
          const shut = hatchShut(t);
          for (let k = 0; k < 5; k++)
            put(
              see && shut ? structure.slatsFade : structure.slats,
              x,
              y + 1.17,
              z + (k - 2) * 0.186,
              1,
              1,
              1,
              0,
              shut ? 0 : -1.28,
            );
        }
      }
      const part = t.part;
      if (part === 'none') continue;
      const alongX =
        flow >= 0
          ? Math.floor(flow / WIDTH) === z
          : (x > 0 && tiles[i - 1].surface === 'ditch') ||
            (x < WIDTH - 1 && tiles[i + 1].surface === 'ditch');
      const across = alongX ? 0 : Math.PI / 2;
      if (part === 'chest' || part === 'bigchest') {
        const s = part === 'bigchest' ? 1.17 : 0.83,
          fill = Math.min(1, stored(lab.run, i) / capacity(lab.run, i));
        put(body, x, y, z, s, s, s, face);
        put(
          lid,
          x + collector.pivot[2] * s * Math.sin(face),
          y + collector.pivot[1] * s,
          z + collector.pivot[2] * s * Math.cos(face),
          s,
          s,
          s,
          face,
          -fill * 1.55,
        );
      } else if (part === 'gate') {
        const turn = across + Math.PI / 2;
        put(structure.gate, x, y, z, 1, 1, 1, turn);
        put(structure.shutter, x, y + (gateOpen(t) ? 0.48 : 0), z, 1, 1, 1, turn);
      } else if (part === 'clock') {
        put(structure.clock, x, y, z);
        const period = steps(t.set || 12),
          phase = t.timer / period;
        const tilt =
          phase < 0.055 && lab.s.tick >= period ? 0.68 * (1 - phase / 0.055) : 0.12 - 0.48 * phase;
        put(structure.trough, x, y + 0.54, z, 1, 1, 1, 0, 0, tilt);
      } else if (part === 'wheel') {
        const active = flow >= 0;
        if (active && !jammed[i]) wheelAngles[i] += dt * 2;
        const angle = wheelAngles[i] + (jammed[i] ? Math.sin(time * 28) * 0.046 : 0);
        put(axle, x, y, z, 0.81, 0.81, 0.81, across);
        put(rotor, x, y + wheel.pivot[1] * 0.81, z, 0.81, 0.81, 0.81, across, 0, angle);
      } else if (part === 'bridge')
        put(structure.bridge, x, ditch ? elevation(t.h) - 0.065 : y, z, 1, 1, 1, across);
      else if (part === 'fence') {
        const turn =
          (z > 0 && tiles[i - WIDTH].part === 'fence') ||
          (z < DEPTH - 1 && tiles[i + WIDTH].part === 'fence')
            ? Math.PI / 2
            : 0;
        put(structure.fence, x, y, z, 1, 1, 1, turn);
        put(structure.post, x + 0.48 * Math.cos(turn), y, z - 0.48 * Math.sin(turn));
      } else if (
        part === 'post' ||
        part === 'jobpost' ||
        part === 'beebox' ||
        part === 'lamp' ||
        part === 'den' ||
        part === 'stove' ||
        part === 'table'
      ) {
        put(structure[part], x, y, z, 1, 1, 1, face);
      } else if (part === 'chute') {
        put(structure.chute, x, y, z, 0.7, 1, 1, face);
        put(structure.chuteLip, x, y, z, 0.7, 1, 1, face);
      } else if (part === 'storehouse') {
        put(structure.crate, x, y, z, 1, 1.07, 1, face);
        put(structure.roof, x, y + 0.86, z, 0.98, 0.85, 0.98, face);
      } else put(structure.crate, x, y, z, 0.85, 0.85, 0.85, face);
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
      b.visible = b.count > 0;
      b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    }
    renderer.render(scene, camera);
    if (calls !== renderer.info.render.calls)
      canvas.dataset.calls = String((calls = renderer.info.render.calls));
    if (triangles !== renderer.info.render.triangles)
      canvas.dataset.triangles = String((triangles = renderer.info.render.triangles));
  }

  return {
    draw,
    /** The gold arrow's box on screen, in client pixels, or null when no step or hint is up. */
    guideBox() {
      if (!guideArrow.visible) return null;
      pickVector.copy(guideArrow.position).project(camera);
      const rect = canvas.getBoundingClientRect(),
        pixels = rect.height / (camera.top - camera.bottom);
      const x = rect.left + ((pickVector.x + 1) * rect.width) / 2,
        y = rect.top + ((1 - pickVector.y) * rect.height) / 2,
        // Half the sprite, and the 0.1 tile it bobs by.
        w = (guideArrow.scale.x * pixels) / 2,
        h = ((guideArrow.scale.y + 0.2) * pixels) / 2;
      return { left: x - w, right: x + w, top: y - h, bottom: y + h };
    },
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
      disposed = true;
      kit.uniforms.uSkinMap.value.dispose();
      wildlife.dispose();
      ground.dispose();
      streams.dispose();
      decals.dispose();
      margin.dispose();
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      for (const b of batches) b.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
