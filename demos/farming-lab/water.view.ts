import * as THREE from 'three';
import { PAINTED_WATER } from '../../src/content/painted.ts';
import type { QualityValues } from '../../src/content/quality.ts';
import { SIZE, WIDTH, toward } from '../../src/game/farming-lab/board.sim.ts';
import type { Lab } from '../../src/game/farming-lab/lab.sim.ts';
import { WATER } from '../../src/game/farming-lab/numbers.sim.ts';
import { floorAt } from './ground.view.ts';

// Four strips meet a centre square. At a junction their edge widths agree with the
// next tile. The same mesh folds over a drop, so the lip and fall cannot overlap.
export function channel(scene: THREE.Scene, quality: QualityValues) {
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(new Float32Array(SIZE * 12 * 6 * 3), 3);
  const paint = new THREE.Float32BufferAttribute(new Float32Array(SIZE * 12 * 6 * 4), 4);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('stream', paint);
  const uniforms = {
    time: { value: 0 },
    night: { value: 0 },
    foam: { value: Number(quality.rainRings > 1) },
    deep: { value: new THREE.Color(PAINTED_WATER.deep) },
    shallow: { value: new THREE.Color(PAINTED_WATER.shallow) },
    ivory: { value: new THREE.Color(PAINTED_WATER.foam) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: `attribute vec4 stream; varying vec4 water; varying vec3 p;
      void main(){water=stream;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec4 water; varying vec3 p;
      uniform vec3 deep,shallow,ivory; uniform float time,night,foam;
      void main(){
        vec2 at=p.xz, flow=water.xy;
        float brush=sin(at.x*3.+sin(at.y*3.4))*.5+.5;
        vec3 color=mix(deep*.82,shallow,clamp(.19+brush*.16+mod(water.z,2.)*.49,0.,1.));
        float across=dot(at,vec2(-flow.y,flow.x)), along=dot(at,flow);
        float wave=sin(across*32.+2.1*sin(along*3.1-time*1.6)+.6*sin(along*7.-time*3.));
        float stroke=smoothstep(.79,.98,wave)*smoothstep(.05,.87,sin(along*8.-time*4.8+across*13.));
        // A tapered wake leaves its fork upstream and its point downstream.
        // Each screen still shows the direction, even at the slower low-quality beat.
        float crest=fract(along-time*.46)-.5;
        float lane=fract(across+.5)-.5;
        float fork=abs(abs(lane)-(.22-crest)*.32);
        float wake=(1.-smoothstep(.012,.044,fork))*smoothstep(-.30,-.17,crest)*(1.-smoothstep(.17,.24,crest));
        color=mix(color,ivory,max(.40*stroke,.83*wake)*min(1.,length(flow)));
        // Still water lies darker and greener than a running stream, so the two differ even in a still.
        float still=1.-min(1.,length(flow));
        color=mix(color,deep*.6+vec3(.01,.06,.03),still*.55);
        float source=step(1.5,water.z);
        vec2 vent=fract(at+.5)-.5;
        float ring=1.-smoothstep(.009,.033,abs(length(vent)-(.05+.24*fract(time*.72))));
        color=mix(color,ivory,source*ring*(1.-fract(time*.72))*.60);
        float spray=water.w*smoothstep(-.75,.6,sin(at.x*24.+at.y*17.+p.y*27.+time*6.));
        color=mix(color,ivory,spray*foam*.94);
        gl_FragColor=vec4(color*mix(vec3(1.),vec3(.31,.42,.65),night),1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const snapshot = new Int32Array(SIZE).fill(-1);
  let used = 0,
    dx = 0,
    dz = 0,
    spring = 0;
  function vertex(x: number, y: number, z: number, edge: number, foam: number) {
    positions.setXYZ(used, x, y, z);
    paint.setXYZW(used++, dx, dz, edge + spring * 2, foam);
  }
  const halfWidth = (reach: number) => 0.435 - Math.max(0, reach - WATER.reach + 2) * 0.105;
  function update(lab: Lab) {
    const { land } = lab.run,
      { tiles } = lab.s;
    let changed = false;
    for (let i = 0; i < SIZE; i++) {
      const stamp = land.water[i]
        ? 1 +
          Number(tiles[i].surface === 'spring') * 65536 +
          ((tiles[i].h + 3) * 12 + land.reach[i]) * 256 +
          land.flow[i] +
          1
        : 0;
      if (stamp !== snapshot[i]) {
        snapshot[i] = stamp;
        changed = true;
      }
    }
    uniforms.night.value = Number(land.night);
    if (!changed) return;
    used = 0;
    for (let i = 0; i < SIZE; i++) {
      if (!land.water[i]) continue;
      const x = i % WIDTH,
        z = Math.floor(i / WIDTH),
        y = floorAt(tiles[i]) + 0.145;
      const to = land.flow[i],
        radius = halfWidth(land.reach[i]);
      spring = Number(tiles[i].surface === 'spring');
      dx = to < 0 ? 0 : (to % WIDTH) - x;
      dz = to < 0 ? 0 : Math.floor(to / WIDTH) - z;
      for (let d = 0; d < 4; d++) {
        const n = toward(i, d),
          joins = n >= 0 && land.water[n] !== 0;
        const nx = d === 0 ? 1 : d === 2 ? -1 : 0,
          nz = d === 1 ? 1 : d === 3 ? -1 : 0;
        const w = joins ? Math.min(radius, halfWidth(land.reach[n])) : radius * 0.65;
        const extent = joins ? 0.5 : radius;
        const ax = x + nx * extent - nz * w,
          az = z + nz * extent + nx * w;
        const bx = x + nx * extent + nz * w,
          bz = z + nz * extent - nx * w;
        const drop = joins && tiles[n].h < tiles[i].h;
        vertex(x, y, z, 0, 0);
        vertex(ax, y, az, 1, 0);
        vertex(bx, y, bz, 1, Number(drop));
        // Fill the corner between two successive sides. Shared-edge mouth endpoints
        // still coincide even where a thin stream turns a corner.
        const next = toward(i, (d + 1) % 4),
          joined = next >= 0 && land.water[next] !== 0;
        const nw = joined ? Math.min(radius, halfWidth(land.reach[next])) : radius * 0.65;
        const ne = joined ? 0.5 : radius;
        vertex(x, y, z, 0, 0);
        vertex(ax, y, az, 1, 0);
        vertex(x - nz * ne + nx * nw, y, z + nx * ne + nz * nw, 1, 0);
        if (drop) {
          const low = floorAt(tiles[n]) + 0.145;
          vertex(ax, y, az, 0, 0.24);
          vertex(ax + nx * 0.012, low + 0.008, az + nz * 0.012, 0, 1);
          vertex(bx, y, bz, 0, 0.24);
          vertex(bx, y, bz, 0, 0.24);
          vertex(ax + nx * 0.012, low + 0.008, az + nz * 0.012, 0, 1);
          vertex(bx + nx * 0.012, low + 0.008, bz + nz * 0.012, 0, 1);
          if (quality.rainRings > 1) {
            // Broken white water spreads downstream at the foot of the lip.
            const fx = nx * 0.19,
              fz = nz * 0.19;
            vertex(ax + nx * 0.012, low + 0.008, az + nz * 0.012, 0, 1);
            vertex(bx + nx * 0.012, low + 0.008, bz + nz * 0.012, 0, 1);
            vertex(bx + fx, low + 0.01, bz + fz, 0, 0);
            vertex(ax + nx * 0.012, low + 0.008, az + nz * 0.012, 0, 1);
            vertex(bx + fx, low + 0.01, bz + fz, 0, 0);
            vertex(ax + fx, low + 0.01, az + fz, 0, 0);
          }
        }
      }
    }
    geometry.setDrawRange(0, used);
    positions.needsUpdate = paint.needsUpdate = true;
  }
  return {
    update,
    animate(time: number) {
      uniforms.time.value = time * quality.particles;
    },
    dispose() {
      geometry.dispose();
      mat.dispose();
    },
  };
}
