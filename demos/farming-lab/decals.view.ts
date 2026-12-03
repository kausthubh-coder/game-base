import * as THREE from 'three';
import { DEPTH, SIZE, WIDTH, LIGHT_LAMP, hatchShut } from '../../src/game/farming-lab/board.sim.ts';
import type { Lab } from '../../src/game/farming-lab/lab.sim.ts';
import { LIGHT } from '../../src/game/farming-lab/numbers.sim.ts';
import type { Sound } from '../../src/game/farming-lab/state.sim.ts';
import { floorAt } from './ground.view.ts';

// A patch stays on its own terrace. UV offsets join the patches of a pool or a
// sound ring even across a step. Signs of overlapping lamps use the nearest one.
export function fieldDecals(scene: THREE.Scene) {
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI / 2);
  const limit = SIZE * 8;
  const style = new THREE.InstancedBufferAttribute(new Float32Array(limit * 4), 4);
  geometry.setAttribute('mark', style);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { night: { value: 0 } },
    vertexShader: `attribute vec4 mark;varying vec4 ink;varying vec2 offset;
      void main(){ink=mark;offset=position.xz;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform float night; varying vec4 ink;varying vec2 offset;
      void main(){
        vec2 p=offset+ink.yz;float r=length(p);float a;vec3 c;
        if(ink.x<.5){c=vec3(.065,.12,.20);a=.54;}
        else if(ink.x<1.5){c=vec3(.062,.11,.18);a=.50*(1.-smoothstep(.35,1.52,r+.09*sin(p.x*12.)*sin(p.y*13.)));}
        else if(ink.x<2.5){c=vec3(1.,.59,.15);
          float edge=pow(pow(abs(p.x),4.)+pow(abs(p.y),4.),.25);
          a=(.07+.93*(1.-smoothstep(.1,ink.w+.5,edge)))*mix(.24,.64,night);}
        else if(ink.x<3.5){c=vec3(1.,.84,.52);a=(1.-smoothstep(.025,.075,abs(r-ink.w)))*.86;}
        else if(ink.x<4.5){c=vec3(.07,.11,.17);a=.26*smoothstep(.1,.8,sin(p.y*32.));}
        else{c=vec3(.055,.084,.06);a=.29*(1.-smoothstep(.15,.50,r));}
        gl_FragColor=vec4(c,a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, limit);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const pen = new THREE.Object3D();
  const recent = new Array<Sound | undefined>(32),
    since = new Float64Array(recent.length);
  let slot = 0,
    lastLab: Lab | undefined;
  function mark(
    x: number,
    y: number,
    z: number,
    type: number,
    dx = 0,
    dz = 0,
    r = 0,
    width = 1,
    depth = 1,
  ) {
    if (mesh.count >= limit) return;
    pen.position.set(x, y + 0.009 + type * 0.001, z);
    pen.scale.set(width, 1, depth);
    pen.updateMatrix();
    style.setXYZW(mesh.count, type, dx, dz, r);
    mesh.setMatrixAt(mesh.count++, pen.matrix);
  }
  function remember(list: readonly Sound[], time: number) {
    for (let k = 0; k < list.length; k++) {
      const sound = list[k];
      if (recent.includes(sound)) continue;
      recent[slot] = sound;
      since[slot] = time;
      slot = (slot + 1) % recent.length;
    }
  }
  function draw(lab: Lab, time: number) {
    if (lastLab !== lab) {
      recent.fill(undefined);
      lastLab = lab;
    }
    remember(lab.run.heard, time);
    remember(lab.s.sounds, time);
    mesh.count = 0;
    material.uniforms.night.value = Number(lab.run.land.night);
    for (let i = 0; i < SIZE; i++) {
      const t = lab.s.tiles[i],
        x = i % WIDTH,
        z = Math.floor(i / WIDTH);
      const y = floorAt(t) + (lab.run.land.water[i] ? 0.15 : 0);
      if (t.part !== 'none' || t.surface === 'stone')
        mark(x + 0.05, y, z + 0.055, 5, 0, 0, 0, 1, 0.86);
      if (t.cover === 'roof' || hatchShut(t)) mark(x, y, z, 0);
      else if (t.cover === 'hatch') mark(x, y, z, 4);
      if (lab.run.land.shade[i] || lab.run.land.lamp[i]) {
        let lamp = -1,
          tree = -1,
          ld = Infinity,
          td = Infinity;
        for (
          let jz = Math.max(0, z - LIGHT.lampRadius);
          jz <= Math.min(DEPTH - 1, z + LIGHT.lampRadius);
          jz++
        )
          for (
            let jx = Math.max(0, x - LIGHT.lampRadius);
            jx <= Math.min(WIDTH - 1, x + LIGHT.lampRadius);
            jx++
          ) {
            const j = jz * WIDTH + jx,
              n = lab.s.tiles[j],
              d = (x - jx) ** 2 + (z - jz) ** 2;
            if (n.part === 'lamp' && d < ld) {
              lamp = j;
              ld = d;
            }
            if (n.cover === 'tree' && d <= 1 && d < td) {
              tree = j;
              td = d;
            }
          }
        if (tree >= 0) mark(x, y, z, 1, x - (tree % WIDTH), z - Math.floor(tree / WIDTH));
        if (lamp >= 0 && lab.run.land.light[i] === LIGHT_LAMP)
          mark(x, y, z, 2, x - (lamp % WIDTH), z - Math.floor(lamp / WIDTH), LIGHT.lampRadius);
      }
    }
    for (let k = 0; k < recent.length; k++) {
      const sound = recent[k],
        age = time - since[k];
      if (!sound || age >= 0.4) continue;
      const sx = sound.at % WIDTH,
        sz = Math.floor(sound.at / WIDTH),
        r = (sound.radius * age) / 0.4;
      for (
        let z = Math.max(0, Math.floor(sz - r - 0.5));
        z <= Math.min(DEPTH - 1, Math.ceil(sz + r + 0.5));
        z++
      )
        for (
          let x = Math.max(0, Math.floor(sx - r - 0.5));
          x <= Math.min(WIDTH - 1, Math.ceil(sx + r + 0.5));
          x++
        ) {
          if (Math.abs(Math.hypot(x - sx, z - sz) - r) > 0.8) continue;
          const i = z * WIDTH + x;
          mark(x, floorAt(lab.s.tiles[i]) + 0.15 * lab.run.land.water[i], z, 3, x - sx, z - sz, r);
        }
    }
    for (const a of lab.s.actors)
      if (a.at >= 0)
        mark(
          a.x,
          floorAt(lab.s.tiles[a.at]) + 0.15 * lab.run.land.water[a.at],
          a.z,
          5,
          0,
          0,
          0,
          0.89,
          0.58,
        );
    for (const g of lab.s.goods)
      if (!g.held) {
        const t = lab.s.tiles[g.at];
        mark(
          (g.at % WIDTH) + 0.13,
          floorAt(t) + (t.surface === 'stone' ? 0.23 : 0) + 0.15 * lab.run.land.water[g.at],
          Math.floor(g.at / WIDTH) + 0.13,
          5,
          0,
          0,
          0,
          0.48,
          0.32,
        );
      }
    style.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
  }
  return {
    draw,
    dispose() {
      mesh.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
