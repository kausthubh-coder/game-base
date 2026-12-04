import * as THREE from 'three';
import { LEVELS, QUALITY, levelOf } from '../../src/content/quality.ts';
import { calmNoon } from '../../src/engine/types.ts';
import type { ViewContext } from '../../src/engine/system.ts';
import { flatWorld } from '../../src/engine/world-query.ts';
import { createFarmland } from '../../src/features/farmland/index.ts';
import { createFarmPartBatch } from '../../src/features/props/builders/farm/batch.ts';
import { createPropMaterial } from '../../src/features/props/material.view.ts';
import { loadSkins } from '../../src/features/props/skins.view.ts';
import { MOSS, WATER, steps } from '../../src/game/farming-lab/numbers.sim.ts';
import { fixture, groundStates, partStates } from './fixtures.ts';

const params = new URLSearchParams(location.search);
const scenes = ['homestead', ...groundStates, ...Object.keys(partStates)];
const selected = params.get('state') ?? '';
const state = scenes.includes(selected) ? selected : 'homestead';
const quality = levelOf(params.get('quality')) ?? 'high';
const renderer = new THREE.WebGLRenderer({canvas: document.querySelector('canvas')!, antialias:true});
renderer.setSize(innerWidth,innerHeight);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#bcc7a7');
const camera = new THREE.OrthographicCamera(-1,1,1,-1,.01,200);
const ctx: ViewContext = {scene,camera,renderer,ambient:calmNoon(),time:0,quality,world:flatWorld};
const fill = new THREE.HemisphereLight(0xfff2db,0xceba97,1.65);
const sun = new THREE.DirectionalLight(0xffe3bc,1.65);
sun.position.set(-4,8,3);
scene.add(fill,sun);
const board = fixture(state);
const {grid,tiles,land} = board;
const groundAt = (x: number,z: number) => {
  const t = tiles[Math.floor(z)*grid.width+Math.floor(x)];
  return t ? t.h+(t.surface === 'grass' || t.surface === 'soil' || t.surface === 'stone' ? 1 : 0) : 1;
};
const field = createFarmland(ctx, {groundAt, reach:WATER.reach, mossGrowSteps:steps(MOSS.grow), mossFadeSteps:steps(MOSS.fade)});
const prop = createPropMaterial();
prop.uniforms.uSkinOn.value = Number(QUALITY[quality].propTextures);
const parts = createFarmPartBatch(board.parts,QUALITY[quality].propDetail,prop.material);
scene.add(parts.group);

// The fixture supplies the painted sod, the cut earth sides and the low ditch bed.
// Separate meshes let the counters subtract both the terrain and the unmodified part batch.
const terrain = new THREE.Group();
const meadow = new THREE.TextureLoader().load('./assets/painted/meadow.webp');
meadow.wrapS = meadow.wrapT = THREE.RepeatWrapping;
meadow.colorSpace = THREE.SRGBColorSpace;
const grass = new THREE.MeshLambertMaterial({map:meadow,color:0xc5c193});
grass.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    vMapUv = (instanceMatrix * vec4(position,1.)).xz * .14;`);
};
const clay = new THREE.TextureLoader().load('./assets/painted/mud.webp');
clay.wrapS = clay.wrapT = THREE.MirroredRepeatWrapping;
clay.colorSpace = THREE.SRGBColorSpace;
const earth = new THREE.MeshLambertMaterial({map:clay,color:0xb69f83});
earth.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    vec3 localEarth=(instanceMatrix*vec4(position,1.)).xyz;
    vMapUv=vec2((localEarth.x+localEarth.z)*.38,localEarth.y*.53);`);
};
const block = new THREE.BoxGeometry(1,1,1);
const sod = new THREE.InstancedMesh(block,[earth,earth,grass,earth,earth,earth],(grid.width+2)*(grid.depth+2));
const pen = new THREE.Object3D();
let groundIndex = 0;
for (let z=-1; z<=grid.depth; z++) for (let x=-1; x<=grid.width; x++) {
  const col = THREE.MathUtils.clamp(x,0,grid.width-1), row = THREE.MathUtils.clamp(z,0,grid.depth-1);
  const top = groundAt(col+.5,row+.5);
  const sx = col === x ? 1 : 30, sz = row === z ? 1 : 30;
  pen.position.set(col+.5+(x-col)*(1+sx)/2,(top-3)/2,row+.5+(z-row)*(1+sz)/2);
  pen.scale.set(sx,top+3,sz);
  pen.updateMatrix();
  sod.setMatrixAt(groundIndex++,pen.matrix);
}
terrain.add(sod);
scene.add(terrain);

let elapsed = 0;
const night = document.querySelector<HTMLInputElement>('#night')!;
let paintedAt = -Infinity;
function frame(dt: number) {
  elapsed += dt;
  ctx.time = elapsed;
  ctx.ambient.timeOfDay = night.checked ? 0 : .5;
  if (elapsed < paintedAt || elapsed - paintedAt >= .10 || params.has('capture')) {
    board.grow(elapsed);
    field.refresh(grid,tiles,land,grid.width/2,grid.depth/2,grid.width);
    paintedAt = elapsed;
  }
  field.update(dt,ctx);
  fill.intensity = night.checked ? .66 : 1.65;
  sun.intensity = night.checked ? .50 : 1.65;
  renderer.render(scene,camera);
}
function resize() {
  renderer.setSize(innerWidth,innerHeight);
  const wide = state === 'homestead' || state === 'reach';
  const span = wide ? grid.width*1.14 : state in partStates ? 3.8 : 4.85;
  const aspect = innerWidth/innerHeight;
  const half = Math.max(span/aspect, wide ? 5 : 2.9)/2;
  camera.left = -half*aspect; camera.right = half*aspect;
  camera.top = half; camera.bottom = -half;
  const focusX = state === 'still' ? 1.35 : state === 'flowing' ? 1.65 : grid.width/2;
  const look = new THREE.Vector3(focusX,state in partStates ? 1.97 : state === 'homestead' ? .54 : .77,grid.depth/2);
  camera.position.copy(look).add(new THREE.Vector3(wide ? 3 : 4,10,10));
  camera.lookAt(look); camera.updateProjectionMatrix();
}
resize();
addEventListener('resize',resize);
const stateSelect = document.querySelector<HTMLSelectElement>('#state')!;
const levelSelect = document.querySelector<HTMLSelectElement>('#quality')!;
for (const s of scenes) stateSelect.add(new Option(s,s,false,s===state));
for (const q of LEVELS) levelSelect.add(new Option(q,q,false,q===quality));
function choose() {
  params.set('state',stateSelect.value); params.set('quality',levelSelect.value);
  location.search = params.toString();
}
stateSelect.onchange = levelSelect.onchange = choose;
document.querySelector<HTMLButtonElement>('#replay')!.onclick = () => { elapsed = 0; };
if (params.has('capture')) document.querySelector('form')!.hidden = true;
const ready = Promise.all([
  field.ready,
  new Promise<void>(resolve => { THREE.DefaultLoadingManager.onLoad=resolve; }),
  QUALITY[quality].propTextures && board.parts.length ? loadSkins('./assets/').then(tex=>{prop.uniforms.uSkinMap.value=tex;}) : Promise.resolve(),
]);
let previous = performance.now();
function tick(now: number) {
  frame(Math.min(.1,(now-previous)/1000));
  previous=now;
  requestAnimationFrame(tick);
}
if (!params.has('capture')) requestAnimationFrame(tick);
Object.assign(window,{ farmDemo: { ready, draw(seconds: number) {elapsed=0; frame(seconds);},
  costs() {
    const draw = () => {
      renderer.render(scene,camera);
      const {calls,triangles}=renderer.info.render;
      return {calls,triangles};
    };
    terrain.visible=false; parts.group.visible=false;
    const ground=draw();
    field.group.visible=false; parts.group.visible=true;
    const partsOnly=draw();
    field.group.visible=terrain.visible=true;
    draw();
    return {ground,parts:partsOnly};
  },
}});
