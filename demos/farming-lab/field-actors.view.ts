import * as THREE from 'three';
import { WIDTH } from '../../src/game/farming-lab/board.sim.ts';
import type { Lab } from '../../src/game/farming-lab/lab.sim.ts';
import type { Item, Species } from '../../src/game/farming-lab/state.sim.ts';
import { floorAt } from './ground.view.ts';

// One row per species. Copy only the camera-facing strips used in the meadow.
// Cells in the last two rows are small goods and the campaign's crop paintings.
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
const kinds = Object.keys(SPECIES) as Species[];
const ICON: Record<Item, number> = {
  wheat: 0,
  carrot_seeds: 3,
  sunroot_seeds: 3,
  moss_fiber: 4,
  quill: 5,
  copper: 6,
  gear_spring: 7,
  frog_slick: 8,
  honey: 9,
  wax: 10,
  glow_dust: 11,
  vine_rope: 12,
  tusk_tip: 13,
  old_brass: 14,
  bread: 15,
};
export function fieldActors(scene: THREE.Scene, camera: THREE.Camera, mosslingReady: () => void) {
  const cells = 16,
    side = 64;
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = cells * side;
  const ctx = atlas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const texture = new THREE.CanvasTexture(atlas);
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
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
    ctx.drawImage(
      img,
      (src % cols) * w,
      Math.floor(src / cols) * h,
      w,
      h,
      (dst % cells) * side,
      Math.floor(dst / cells) * side,
      side,
      side,
    );
  }
  read('icons/act1-farm', (img) => {
    for (let i = 0; i < 14; i++) copy(img, 5, 3, i, 14 * cells + i);
  });
  read('icons/act1-found', (img) => {
    copy(img, 4, 2, 0, 14 * cells + 14);
    copy(img, 4, 2, 5, 14 * cells + 15);
  });
  read('crops/crops', (img) => {
    for (let i = 0; i < 16; i++) copy(img, 4, 4, i, 15 * cells + i);
  });
  const loaded = new Set<Species>();
  function load(kind: Species) {
    loaded.add(kind);
    const row = kinds.indexOf(kind);
    read('sprites/' + SPECIES[kind], (img) => {
      const rows = Math.round(img.height / (img.width / 4));
      for (let strip = 0; strip < 4; strip++)
        for (let f = 0; f < 4; f++) {
          const r = strip === 0 ? 0 : strip === 1 ? 5 : Math.min(rows - 1, strip === 2 ? 6 : 9);
          copy(img, 4, rows, r * 4 + f, row * cells + strip * 4 + f);
        }
      if (kind === 'mossling') mosslingReady();
    });
  }
  // The lab replay waits for this sheet on every meadow before reading the renderer.
  load('mossling');
  const geometry = new THREE.PlaneGeometry();
  geometry.translate(0, 0.4, 0);
  const limit = 2048,
    frames = new THREE.InstancedBufferAttribute(new Float32Array(limit), 1);
  geometry.setAttribute('frame', frames);
  const material = new THREE.ShaderMaterial({
    uniforms: { atlas: { value: texture }, night: { value: 0 } },
    side: THREE.DoubleSide,
    vertexShader: `attribute float frame;varying vec2 at;
      void main(){at=(vec2(mod(frame,16.),15.-floor(frame/16.))+uv)/16.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform sampler2D atlas; uniform float night; varying vec2 at;
      void main(){vec4 paint=texture2D(atlas,at);if(paint.a<.32)discard;
        gl_FragColor=vec4(paint.rgb*mix(vec3(1.),vec3(.70,.76,.92),night),1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, limit);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const pen = new THREE.Object3D();
  function sprite(
    frame: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    angle = 0,
    flat = false,
  ) {
    if (mesh.count >= limit) return;
    pen.position.set(x, y, z);
    pen.quaternion.copy(camera.quaternion);
    if (flat) pen.rotateX(-Math.PI * 0.34);
    pen.rotateZ(angle);
    pen.scale.set(w, h, 1);
    pen.updateMatrix();
    frames.setX(mesh.count, frame);
    mesh.setMatrixAt(mesh.count++, pen.matrix);
  }
  function draw(lab: Lab, time: number) {
    mesh.count = 0;
    material.uniforms.night.value = Number(lab.run.land.night);
    const { tiles } = lab.s,
      { water } = lab.run.land;
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      if (t.plant !== 'wheat' && t.plant !== 'carrot') continue;
      const flat = water[i] !== 0;
      sprite(
        15 * cells + (t.plant === 'wheat' ? t.stage : 11),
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
      const moving = a.mood === 'go',
        fly = a.kind === 'bee' || a.kind === 'lanternfly';
      const four = fly || a.kind === 'mossling' || a.kind === 'burrower' || a.kind === 'frog';
      const special =
        (a.kind === 'mossling' && (a.mood === 'settle' || a.mood === 'rest')) ||
        ((a.kind === 'frog' || a.kind === 'burrower') && a.mood === 'give');
      const strip = moving ? 1 : special ? 2 : 0;
      const f = Math.floor(time * (moving ? 8 : 4) + a.id) % (moving || four ? 4 : 2);
      const size =
        a.kind === 'bramble'
          ? 1.68
          : a.kind === 'hobb' || a.kind === 'wren' || a.kind === 'dax'
            ? 1.4
            : 1.2;
      const y =
        floorAt(tiles[a.at]) +
        water[a.at] * 0.15 +
        0.035 +
        (fly ? 0.5 + Math.sin(time * 5 + a.id) * 0.055 : 0);
      sprite(kinds.indexOf(a.kind) * cells + strip * 4 + f, a.x, y, a.z, size, size);
      const cargo =
        a.kind === 'dax' && a.marks.length
          ? 'wheat'
          : a.kind === 'fox' && a.n
            ? 'carrot_seeds'
            : a.kind === 'bee' && a.n
              ? 'honey'
              : null;
      if (cargo) sprite(14 * cells + ICON[cargo], a.x + 0.23, y + 0.42, a.z + 0.19, 0.43, 0.43);
    }
    for (const g of lab.s.goods) {
      if (g.held || g.at < 0) continue;
      const t = tiles[g.at],
        floating = water[g.at] !== 0;
      const y =
        floorAt(t) +
        (t.surface === 'stone' ? 0.25 : 0.035) +
        (floating ? 0.16 + 0.026 * Math.sin(time * 3 + g.id) : 0);
      sprite(
        14 * cells + ICON[g.item],
        (g.at % WIDTH) + 0.13,
        y,
        Math.floor(g.at / WIDTH) + 0.13,
        0.59,
        0.59,
        g.rolling ? time * 5 : 0,
      );
    }
    frames.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
  }
  return {
    draw,
    dispose() {
      disposed = true;
      mesh.dispose();
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
