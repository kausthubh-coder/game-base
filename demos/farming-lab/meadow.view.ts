import * as THREE from 'three';
import type { QualityValues } from '../../src/content/quality.ts';
import { fbm } from '../../src/features/painted/noise.ts';
import { buildTree } from '../../src/features/painted/trees.ts';
import type { Lab } from '../../src/game/farming-lab/lab.sim.ts';
import { WIDTH } from '../../src/game/farming-lab/board.sim.ts';
import { grassTuft, flower } from '../../src/features/props/builders/plants.ts';
import { elevation } from './ground.view.ts';

// The wild ground starts just beyond the editable square. It dips at the footpath
// and rises behind the animals' entrance. Nothing outside the field is pickable.
export function meadowEdge(scene: THREE.Scene, quality: QualityValues) {
  const loader = new THREE.TextureLoader(),
    meadow = loader.load('./assets/painted/meadow.webp');
  meadow.colorSpace = THREE.SRGBColorSpace;
  meadow.wrapS = meadow.wrapT = THREE.MirroredRepeatWrapping;
  const ground = new THREE.PlaneGeometry(80, 64, 80, 64);
  ground.rotateX(-Math.PI / 2);
  ground.translate(7.5, 0, 5.5);
  const coords = ground.getAttribute('position'),
    colors = new THREE.Float32BufferAttribute(new Float32Array(coords.count * 3), 3);
  const earth = new THREE.MeshLambertMaterial({ map: meadow, vertexColors: true });
  earth.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      'diffuseColor.rgb *= vec3(.79) + .62 * texture2D(map, vMapUv).rgb;',
    );
  };
  // The opening is fixed while the ground inside it changes height.
  const indices = ground.index!,
    kept = [];
  for (let j = 0; j < indices.count; j += 3) {
    let x = 0,
      z = 0;
    for (let k = 0; k < 3; k++) {
      const v = indices.getX(j + k);
      x += coords.getX(v) / 3;
      z += coords.getZ(v) / 3;
    }
    if (x < -0.5 || x > 15.5 || z < -0.5 || z > 11.5)
      kept.push(indices.getX(j), indices.getX(j + 1), indices.getX(j + 2));
  }
  ground.setIndex(kept);
  ground.setAttribute('color', colors);
  const land = new THREE.Mesh(ground, earth);
  scene.add(land);
  const shape = buildTree({
    seed: 79,
    height: 2.9,
    trunk: 0.14,
    crown: 1.16,
    blobs: 7,
    card: 0.53,
    cover: quality.plants * 1.6,
    squash: 0.78,
    lean: 0.18,
    roots: 3,
    limbs: 5,
    core: 0.72,
  });
  const mask = loader.load('./assets/painted/leaves-old.webp');
  const foliage = new THREE.ShaderMaterial({
    uniforms: { mask: { value: mask }, night: { value: 0 } },
    side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aCard;varying vec2 at;varying float light;
      void main(){at=uv;vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
        float a=aCard.y;vec2 corner=(uv-.5)*aCard.x*length(instanceMatrix[0].xyz)*1.6;
        p.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*corner;
        light=dot(normalize(mat3(instanceMatrix)*normal),normalize(vec3(-.5,1.,.3)))*.43+.52+aCard.z*.12;
        gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform sampler2D mask;uniform float night;varying vec2 at;varying float light;
      void main(){vec4 leaf=texture2D(mask,at);if(leaf.a<.43)discard;
        vec3 c=mix(vec3(.027,.075,.041),vec3(.25,.34,.080),smoothstep(.12,1.,light))*(.76+.40*leaf.g);
        gl_FragColor=vec4(c*mix(vec3(1.),vec3(.30,.40,.62),night),1.);
        #include <colorspace_fragment>
      }`,
  });
  const colored = new THREE.MeshLambertMaterial({ vertexColors: true });
  function stand(g: THREE.BufferGeometry, m: THREE.Material, capacity: number) {
    const b = new THREE.InstancedMesh(g, m, capacity);
    b.frustumCulled = false;
    b.count = 0;
    scene.add(b);
    return b;
  }
  const trunks = stand(shape.wood, colored, 30),
    leaves = stand(shape.leaves, foliage, 30),
    tufts = stand(grassTuft(0), colored, 600),
    blooms = stand(flower(1), colored, 100);
  const pen = new THREE.Object3D(),
    tint = new THREE.Color(),
    brown = new THREE.Color('#baaa79'),
    green = new THREE.Color('#779254');
  const uv = ground.getAttribute('uv');
  let seed = 0,
    hill = 0,
    trail = 0;
  const distance = (x: number, z: number) => Math.max(-0.5 - x, x - 15.5, -0.5 - z, z - 11.5, 0);
  function height(x: number, z: number) {
    const d = distance(x, z);
    return (
      -0.27 +
      Math.min(1, d * 0.4) * (fbm(x * 0.12, z * 0.13, 3, seed) * 1.65 - 0.86) +
      Math.exp(-((z + 3) ** 2) / 10) * hill * Math.min(1, d * 0.45)
    );
  }
  function place(batch: THREE.InstancedMesh, x: number, z: number, s: number, turn: number) {
    pen.position.set(x, height(x, z) - 0.025, z);
    pen.scale.setScalar(s);
    pen.rotation.set(0, turn, 0);
    pen.updateMatrix();
    batch.setMatrixAt(batch.count++, pen.matrix);
  }
  function grove(x: number, z: number, s: number, turn: number) {
    place(trunks, x, z, s, turn);
    place(leaves, x, z, s, turn);
  }
  function rebuild(lab: Lab) {
    seed = 1;
    for (let j = 0; j < lab.s.meadow.length; j++)
      seed = (seed * 31 + lab.s.meadow.charCodeAt(j)) % 823;
    hill = elevation(lab.s.tiles[2].h) * 1.9;
    trail = seed * 0.017;
    let random = seed;
    const next = () => {
      random = (Math.imul(1664525, random) + 1013904223) >>> 0;
      return random / 4294967296;
    };
    trunks.count = leaves.count = tufts.count = blooms.count = 0;
    const treePlaces: { x: number; z: number; s: number }[] = [];
    function plantTree(x: number, z: number, s: number) {
      treePlaces.push({ x, z, s });
      grove(x, z, s, next() * 6.28);
    }
    const entrance =
      lab.s.spawns.mossling ??
      lab.s.spawns.gearling ??
      lab.s.spawns.burrower ??
      lab.s.spawns.lanternfly ??
      5;
    const groveX = entrance % WIDTH;
    for (let i = 0; i < 17; i++) {
      const x = i < 7 ? groveX + (next() - 0.5) * 6 : next() * 31 - 8;
      const z = i < 7 ? -2.4 - next() * 3 : -4.2 - next() * 3.2;
      plantTree(x, z, 0.72 + next() * 0.67);
    }
    for (let j = 0; j < 7; j++) plantTree(-3.3 - next() * 4, next() * 17 - 1, 0.62 + next() * 0.61);
    for (let j = 0; j < coords.count; j++) {
      const x = coords.getX(j),
        z = coords.getZ(j),
        d = distance(x, z);
      coords.setY(j, height(x, z));
      const path = Math.abs(d - 1.1 - 0.37 * Math.sin(x * 0.56 + z * 0.32 + trail));
      tint
        .copy(green)
        .lerp(brown, Math.max(0, 1 - path * 0.88) * 0.94)
        .multiplyScalar(0.91 + 0.37 * fbm(x * 0.38, z * 0.34, 3, seed));
      let shade = 1;
      for (const tree of treePlaces) {
        const dx = (x - tree.x) / tree.s - 0.35,
          dz = (z - tree.z) / tree.s + 0.25;
        shade = Math.min(shade, 0.53 + 0.47 * Math.min(1, (dx * dx * 0.58 + dz * dz * 0.73) / 2.3));
      }
      colors.setXYZ(j, tint.r * shade, tint.g * shade, tint.b * (0.23 + 0.77 * shade));
      uv.setXY(j, x * 0.115, z * 0.115);
    }
    coords.needsUpdate = colors.needsUpdate = uv.needsUpdate = true;
    ground.computeVertexNormals();
    for (let j = 0; j < 950; j++) {
      const x = next() * 35 - 10,
        z = next() * 27 - 8,
        d = distance(x, z);
      if (
        d < 0.15 ||
        next() > quality.plants * 0.76 ||
        Math.abs(d - 1.0 - 0.37 * Math.sin(x * 0.56 + z * 0.32 + trail)) < 0.44
      )
        continue;
      if (tufts.count < 600) place(tufts, x, z, 0.55 + next() * 1.5, next() * 6.28);
      if (j % 8 === 0 && blooms.count < 100)
        place(blooms, x + 0.13, z + 0.12, 0.54 + next() * 0.4, next() * 6.28);
    }
    for (const b of [trunks, leaves, tufts, blooms]) b.instanceMatrix.needsUpdate = true;
  }
  return {
    rebuild,
    night(on: boolean) {
      foliage.uniforms.night.value = Number(on);
    },
    dispose() {
      for (const b of [trunks, leaves, tufts, blooms]) {
        b.dispose();
        b.geometry.dispose();
      }
      ground.dispose();
      earth.dispose();
      colored.dispose();
      foliage.dispose();
      mask.dispose();
      meadow.dispose();
    },
  };
}
