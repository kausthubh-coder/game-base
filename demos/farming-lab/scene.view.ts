import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { chest as chestGeometry } from '../../src/features/props/builders/stations.ts';
import { fence as fenceGeometry } from '../../src/features/props/builders/town.ts';
import { grassTuft, flower } from '../../src/features/props/builders/plants.ts';
import { Shape } from '../../src/features/props/shape.ts';
import { P, RAMP } from '../../src/features/props/palette.ts';
import { WIDTH, DEPTH, type createLab } from '../../src/game/farming-lab/lab.sim.ts';

type Lab = ReturnType<typeof createLab>;
type Batch = THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;

/** A small, real-art garden. The lab owns every rule; this module only reads and draws it. */
export function createLabView(host: HTMLElement, pick: (x: number, z: number) => void, hover: (x: number, z: number) => void) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d6dfcb');
  const camera = new THREE.OrthographicCamera(-7, 7, 5, -5, 0.1, 80);
  camera.position.set(15, 15, 19);
  camera.lookAt(4.5, 0, 3);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;';
  canvas.setAttribute('aria-label', 'Editable garden: click a square to use the selected tool.');
  host.append(canvas);
  scene.add(new THREE.HemisphereLight('#fff8d5', '#566650', 2.4));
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
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let current: Lab | null = null;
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
  geometries.add(box); geometries.add(plane); geometries.add(disc);
  function batch(geometry: THREE.BufferGeometry, mat: THREE.Material, capacity = WIDTH * DEPTH * 4): Batch {
    geometries.add(geometry);
    const mesh = new THREE.InstancedMesh(geometry, mat, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    batches.push(mesh); scene.add(mesh);
    return mesh;
  }
  function put(mesh: Batch, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, turn = 0, color?: number) {
    pen.position.set(x, y, z); pen.scale.set(sx, sy, sz); pen.rotation.set(0, turn, 0);
    pen.updateMatrix(); mesh.setMatrixAt(mesh.count, pen.matrix);
    if (color !== undefined) mesh.setColorAt(mesh.count, tint.setHex(color));
    mesh.count++;
  }
  function flat(mesh: Batch, x: number, y: number, z: number, sx: number, sz: number, turn = 0) {
    pen.position.set(x, y, z); pen.scale.set(sx, sz, 1); pen.rotation.set(-Math.PI / 2, 0, turn);
    pen.updateMatrix(); mesh.setMatrixAt(mesh.count++, pen.matrix);
  }

  const earth = batch(box, material('#8d7150'));
  const top = batch(box, material('#ffffff'));
  const wetBank = batch(disc, material('#394f37', { transparent: true, opacity: 0.42, depthWrite: false }));
  const water = batch(box, material('#589fa6', { roughness: 0.22, metalness: 0.08, transparent: true, opacity: 0.85 }));
  const ripples = batch(box, material('#b9e7d9', { transparent: true, opacity: 0.55 }));
  const rockShape = new Shape(377);
  rockShape.rock(0, 0, 0, 0.85, 0.33, 0.8, [P.iron, P.pewter, P.ash], { level: 2, planes: 7, key: 0.6, mottle: 0.3 });
  const rock = batch(rockShape.done(), prop);
  const mossShape = new Shape(381);
  for (let i = 0; i < 6; i++) mossShape.rock(mossShape.rr(-0.3, 0.3), 0.25, mossShape.rr(-0.25, 0.25), 0.24, 0.13, 0.23, RAMP.grass, { level: 1, seat: false });
  const moss = batch(mossShape.done(), prop);
  const grasses = batch(grassTuft(1), prop);
  const flowers = batch(flower(0), prop);
  const chests = batch(chestGeometry(0), prop);
  const fences = batch(fenceGeometry(0), prop);
  const posts = batch(fenceGeometry(1), prop);
  const cover = batch(box, material('#55846c', { transparent: true, opacity: 0.19, depthWrite: false }));
  const coverBeam = batch(box, material('#94774c', { transparent: true, opacity: 0.53, depthWrite: false }));
  const shade = batch(disc, material('#283f37', { transparent: true, opacity: 0.17, depthWrite: false }));
  const leavesShape = new Shape(484);
  for (let i = 0; i < 5; i++) leavesShape.rock(Math.cos(i * 2.4) * 0.23, Math.sin(i) * 0.06, Math.sin(i * 2.4) * 0.2, 0.7, 0.24, 0.65, RAMP.oakLeaf, { level: 1, seat: false });
  const leaves = batch(leavesShape.done(), material('#ffffff', { vertexColors: true, transparent: true, opacity: 0.27, depthWrite: false }));
  const trunks = batch(box, material(P.bark, { transparent: true, opacity: 0.7 }));
  const fiber = batch(grassTuft(2), material('#d1daa0', { vertexColors: true }));
  const grainShape = new Shape(501);
  for (let i = 0; i < 4; i++) {
    const x = grainShape.rr(-0.12, 0.12), z = grainShape.rr(-0.08, 0.08);
    grainShape.tube([[x, 0, z], [x + 0.08, 0.2, z]], [0.022, 0.017], 4, RAMP.grassDry);
    grainShape.rock(x + 0.08, 0.12, z, 0.1, 0.16, 0.1, [P.gold, P.butter, P.lemon], { level: 1 });
  }
  const grain = batch(grainShape.done(), prop);
  const dropShadows = batch(disc, material('#2c3b2c', { transparent: true, opacity: 0.2, depthWrite: false }));

  // Use the same painted four-stage wheat sheet as the campaign.
  const cropTexture = new THREE.TextureLoader().load(new URL('../../public/assets/crops/crops.png', import.meta.url).href);
  cropTexture.colorSpace = THREE.SRGBColorSpace;
  cropTexture.magFilter = THREE.NearestFilter;
  cropTexture.minFilter = THREE.NearestFilter;
  textures.add(cropTexture);
  const crops: Batch[] = [];
  for (let stage = 0; stage < 4; stage++) {
    const geometry = new THREE.PlaneGeometry(0.95, 0.95);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + stage) / 4, 0.75 + uv.getY(i) / 4);
    const cropMaterial = new THREE.MeshBasicMaterial({ map: cropTexture, alphaTest: 0.4, side: THREE.DoubleSide });
    materials.add(cropMaterial);
    crops.push(batch(geometry, cropMaterial));
  }

  // The creature is the game's authored, rigged Mossling, including its walk and special clips.
  const mob = new THREE.Group();
  scene.add(mob);
  let mixer: THREE.AnimationMixer | null = null;
  let idle: THREE.AnimationAction | null = null;
  let walk: THREE.AnimationAction | null = null;
  let special: THREE.AnimationAction | null = null;
  let action: THREE.AnimationAction | null = null;
  let lastTime = 0;
  let previousX = 0, previousZ = 0;
  new GLTFLoader().load(new URL('../../public/assets/models/cast-mossling.glb', import.meta.url).href, (gltf) => {
    if (disposed) {
      gltf.scene.traverse((object) => { if (object instanceof THREE.Mesh) { object.geometry.dispose(); const ms = Array.isArray(object.material) ? object.material : [object.material]; for (const m of ms) m.dispose(); } });
      return;
    }
    const bounds = new THREE.Box3().setFromObject(gltf.scene);
    const height = bounds.max.y - bounds.min.y;
    gltf.scene.scale.setScalar(0.87 / height);
    gltf.scene.position.y = -bounds.min.y * 0.87 / height;
    gltf.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      const ms = Array.isArray(object.material) ? object.material : [object.material];
      for (const m of ms) materials.add(m);
    });
    mob.add(gltf.scene);
    mixer = new THREE.AnimationMixer(gltf.scene);
    for (const clip of gltf.animations) {
      const a = mixer.clipAction(clip);
      if (clip.name === 'walk') walk = a;
      else if (clip.name === 'special') special = a;
      else idle = a;
    }
    canvas.dataset.mossling = 'loaded';
  });

  const ringMaterial = new THREE.MeshBasicMaterial({ color: '#fff0a8', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
  materials.add(ringMaterial);
  const ringGeometry = new THREE.RingGeometry(0.46, 0.49, 4, 1, Math.PI / 4);
  geometries.add(ringGeometry);
  const selection = new THREE.Mesh(ringGeometry, ringMaterial);
  selection.rotation.x = -Math.PI / 2; selection.scale.setScalar(1.38);
  selection.visible = false; scene.add(selection);
  const emoteMaterial = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
  materials.add(emoteMaterial);
  const emoteCanvas = document.createElement('canvas');
  emoteCanvas.width = 128; emoteCanvas.height = 64;
  const ctx = emoteCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#fff7d8'; ctx.beginPath(); ctx.roundRect(4, 6, 119, 50, 22); ctx.fill();
    ctx.fillStyle = '#4f6741'; ctx.font = 'bold 28px Georgia'; ctx.textAlign = 'center'; ctx.fillText('z z z', 64, 41);
  }
  const emoteTexture = new THREE.CanvasTexture(emoteCanvas); textures.add(emoteTexture);
  emoteMaterial.map = emoteTexture;
  const emote = new THREE.Sprite(emoteMaterial); emote.scale.set(0.8, 0.4, 1); scene.add(emote);
  const motes = batch(new THREE.SphereGeometry(0.04, 5, 4), material('#e8dfa2', { emissive: '#8d9a4a', emissiveIntensity: 0.5 }), 12);

  function resize() {
    const w = Math.max(host.clientWidth, 1), h = Math.max(host.clientHeight, 1);
    renderer.setSize(w, h, false);
    const aspect = w / h;
    // Fit the full patch, also on a portrait touch screen.
    const halfHeight = Math.max(4.85, 7.25 / aspect);
    camera.left = -halfHeight * aspect; camera.right = halfHeight * aspect;
    camera.top = halfHeight; camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize); observer.observe(host); resize();
  function tileAt(clientX: number, clientY: number) {
    const rect = canvas.getBoundingClientRect();
    mouse.set((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObject(earth, false)[0];
    if (!hit) return null;
    const x = Math.round(hit.point.x), z = Math.round(hit.point.z);
    return x >= 0 && x < WIDTH && z >= 0 && z < DEPTH ? { x, z } : null;
  }
  let downX = 0, downY = 0;
  const onDown = (event: PointerEvent) => { downX = event.clientX; downY = event.clientY; canvas.setPointerCapture(event.pointerId); };
  const onMove = (event: PointerEvent) => { const t = tileAt(event.clientX, event.clientY); if (t) hover(t.x, t.z); canvas.style.cursor = t ? 'pointer' : 'default'; };
  const onUp = (event: PointerEvent) => {
    if (Math.hypot(event.clientX - downX, event.clientY - downY) > 9) return;
    const t = tileAt(event.clientX, event.clientY); if (t) { hover(t.x, t.z); pick(t.x, t.z); }
  };
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onUp);

  function draw(lab: Lab, time: number, hint: { x: number; z: number } | null) {
    current = lab;
    for (const b of batches) b.count = 0;
    for (let z = 0; z < DEPTH; z++) for (let x = 0; x < WIDTH; x++) {
      const tile = lab.tile(x, z);
      const y = tile.height;
      const ditch = tile.surface === 'ditch' || tile.surface === 'spring';
      const floor = y - (ditch ? 0.22 : 0);
      const bottom = Math.min(-1.65, floor - 0.45);
      put(earth, x, (bottom + floor) / 2, z, 0.99, floor - bottom, 0.99, 0, ((x + z) % 3 === 0 ? 0x94754e : 0x826548));
      const grassColor = ((x * 7 + z * 3) % 4 === 0) ? 0x81914e : ((x + z) % 2 ? 0x75864c : 0x7d8b50);
      put(top, x, floor + 0.025, z, 0.97, 0.05, 0.97, 0, ditch ? 0x564e38 : tile.surface === 'stone' ? 0x797d75 : grassColor);
      if (tile.damp && !ditch) flat(wetBank, x, y + 0.055, z, 0.95, 0.9);
      if (tile.wet) {
        put(water, x, floor + 0.085, z, 0.97, 0.08, 0.97);
        const dx = tile.flow ? tile.flow.x - x : 1, dz = tile.flow ? tile.flow.z - z : 0;
        const length = Math.hypot(dx, dz) || 1;
        for (let n = 0; n < 3; n++) {
          const progress = ((time * 0.65 + n / 3 + x * 0.17) % 1) - 0.5;
          const side = Math.sin(n * 5.7 + x + z) * 0.24;
          put(ripples, x + dx / length * progress - dz / length * side, floor + 0.135, z + dz / length * progress + dx / length * side, 0.14, 0.012, 0.035, -Math.atan2(dz, dx));
        }
      }
      if (tile.surface === 'stone') {
        put(rock, x, y + 0.04, z, 1, 1, 1, 0, tile.damp ? 0x697d73 : 0xb8b4a6);
        if (tile.moss) put(moss, x, y + 0.055, z, 1, 1, 1);
      }
      if (!ditch && tile.surface === 'grass' && tile.crop < 0 && tile.fixture === 'none') {
        put(grasses, x - 0.31, y + 0.05, z - 0.28, 0.6, 0.65, 0.6, x * 1.3 + z);
        if ((x * 3 + z * 7) % 11 === 0) put(flowers, x + 0.25, y + 0.05, z + 0.2, 0.7, 0.7, 0.7);
      }
      if (tile.crop >= 0) {
        const crop = crops[Math.min(3, tile.crop)];
        put(crop, x, y + 0.51, z, 1, 1, 1, camera.rotation.y);
      }
      if (tile.fixture === 'chest') put(chests, x, y + 0.05, z, 0.9, 0.9, 0.9);
      if (tile.fixture === 'fence') { put(fences, x, y + 0.05, z); put(posts, x + 0.45, y + 0.05, z); }
      if (tile.cover !== 'none') {
        flat(shade, x, y + 0.06, z, 0.97, 0.94);
        if (tile.cover === 'roof') {
          put(cover, x, y + 1.7, z, 1.02, 0.07, 1.02);
          put(coverBeam, x, y + 1.76, z - 0.48, 1.03, 0.045, 0.04);
          put(coverBeam, x - 0.46, y + 0.85, z - 0.45, 0.055, 1.7, 0.055);
        } else {
          put(trunks, x - 0.38, y + 0.88, z - 0.38, 0.1, 1.75, 0.1);
          put(leaves, x, y + 1.77, z, 1.12, 1.1, 1.12, x + z);
        }
      }
    }
    for (const drop of lab.drops) {
      const tile = lab.tile(Math.max(0, Math.min(WIDTH - 1, Math.round(drop.x))), Math.max(0, Math.min(DEPTH - 1, Math.round(drop.z))));
      const y = tile.height + (tile.wet ? -0.02 : 0.16);
      flat(dropShadows, drop.x, tile.height + 0.065, drop.z, 0.42, 0.3);
      put(drop.item === 'wheat' ? grain : fiber, drop.x, y + Math.sin(time * 3 + drop.id) * 0.025, drop.z, 0.85, 0.85, 0.85, time * 0.08);
    }
    const mx = Math.max(0, Math.min(WIDTH - 1, Math.round(lab.mob.x))), mz = Math.max(0, Math.min(DEPTH - 1, Math.round(lab.mob.z)));
    const my = lab.tile(mx, mz).height;
    const moving = lab.mob.state === 'walking' || lab.mob.state === 'searching';
    const resting = lab.mob.state === 'settling' || lab.mob.state === 'resting';
    const shedding = lab.mob.state === 'shedding';
    const bob = moving ? Math.abs(Math.sin(time * 9)) * 0.055 : 0;
    const dx = lab.mob.x - previousX, dz = lab.mob.z - previousZ;
    if (moving && Math.hypot(dx, dz) > 0.001) mob.rotation.y = Math.atan2(dx, dz);
    previousX = lab.mob.x; previousZ = lab.mob.z;
    mob.position.set(lab.mob.x, my + 0.08 + bob, lab.mob.z);
    mob.scale.set(1, resting ? 0.78 : 1, 1);
    if (shedding) mob.rotation.z = Math.sin(time * 23) * 0.075; else mob.rotation.z = 0;
    const next = moving ? walk : shedding ? special : idle;
    if (next && next !== action) { action?.fadeOut(0.15); next.reset().fadeIn(0.15).play(); action = next; }
    mixer?.update(Math.min(Math.max(0, time - lastTime), 0.1));
    lastTime = time;
    flat(dropShadows, lab.mob.x, my + 0.065, lab.mob.z, 0.73, 0.48);
    emote.visible = resting; emote.position.set(lab.mob.x + 0.35, my + 1.3 + Math.sin(time * 2) * 0.03, lab.mob.z);
    if (shedding) for (let n = 0; n < 9; n++) {
      const a = n * 2.4 + time * 1.1, r = 0.3 + 0.12 * Math.sin(time * 3 + n);
      put(motes, lab.mob.x + Math.cos(a) * r, my + 0.5 + (n % 3) * 0.18, lab.mob.z + Math.sin(a) * r);
    }
    selection.visible = hint !== null;
    if (hint) selection.position.set(hint.x, lab.tile(hint.x, hint.z).height + 0.09, hint.z);
    for (const b of batches) { b.instanceMatrix.needsUpdate = true; if (b.instanceColor) b.instanceColor.needsUpdate = true; }
    renderer.render(scene, camera);
    canvas.dataset.calls = String(renderer.info.render.calls);
    canvas.dataset.triangles = String(renderer.info.render.triangles);
  }

  return {
    draw,
    screenAt(x: number, z: number) {
      const y = current?.tile(x, z).height ?? 0;
      vector.set(x, y + 0.05, z).project(camera);
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + (vector.x + 1) * rect.width / 2, y: rect.top + (1 - vector.y) * rect.height / 2 };
    },
    dispose() {
      disposed = true; observer.disconnect(); mixer?.stopAllAction();
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerup', onUp);
      for (const b of batches) b.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      renderer.dispose(); canvas.remove();
    },
  };
}
