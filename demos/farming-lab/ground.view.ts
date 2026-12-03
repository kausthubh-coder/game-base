import * as THREE from 'three';
import { SIZE, WIDTH, type Tile } from '../../src/game/farming-lab/board.sim.ts';
import type { Lab } from '../../src/game/farming-lab/lab.sim.ts';

export const elevation = (height: number) => height * 0.38;
export const floorAt = (t: Tile) =>
  elevation(t.h) - (t.surface === 'ditch' || t.surface === 'spring' ? 0.26 : 0);

const surfaces = { grass: 0, soil: 1, ditch: 2, spring: 2, stone: 3 };

// A continuous painting across the plot. Its tile-local masks show the editable cells,
// the damp coming in over their edges and the narrow sod lip above a cut earth face.
export function fieldGround(scene: THREE.Scene) {
  const loader = new THREE.TextureLoader();
  function painting(name: string) {
    const map = loader.load('./assets/painted/' + name + '.webp');
    map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }
  const meadow = painting('meadow'),
    mud = painting('mud'),
    rock = painting('rock');
  const geometry = new THREE.BoxGeometry();
  const state = new THREE.InstancedBufferAttribute(new Float32Array(SIZE * 4), 4);
  const banks = new THREE.InstancedBufferAttribute(new Float32Array(SIZE * 4), 4);
  geometry.setAttribute('field', state);
  geometry.setAttribute('bank', banks);
  const uniforms = {
    meadow: { value: meadow },
    mud: { value: mud },
    rock: { value: rock },
    night: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute vec4 field, bank;
      varying vec3 world, local, normalDir;
      varying vec4 tile, wetEdge;
      void main(){
        tile=field; wetEdge=bank; local=position; normalDir=normal;
        world=(instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      uniform sampler2D meadow, mud, rock;
      uniform float night;
      varying vec3 world,local,normalDir;
      varying vec4 tile,wetEdge;
      void main(){
        vec2 p=world.xz;
        vec3 turf=texture2D(meadow,p*.17).rgb, earth=texture2D(mud,p*.38).rgb;
        float brush=texture2D(mud,p*.12+0.37).g;
        vec3 ground;
        if(normalDir.y>.5){
          vec4 edges=vec4(.5-local.x,.5-local.z,.5+local.x,.5+local.z);
          vec4 stain=wetEdge*(1.-smoothstep(vec4(.08),vec4(.38+brush*.14),edges));
          float damp=max(max(stain.x,stain.y),max(stain.z,stain.w));
          float sunlight=.5+.5*sin(p.x*.42+p.y*.29+sin(p.y*.56));
          vec3 grass=mix(vec3(.079,.164,.055),vec3(.34,.40,.111),clamp(turf.g*1.45+sunlight*.23,0.,1.));
          vec3 soil=mix(vec3(.28,.17,.073),vec3(.65,.48,.23),clamp(earth.g*2.8,0.,1.));
          ground=grass;
          if(tile.x>.5) ground=tile.x<1.5?soil:tile.x<2.5?soil*vec3(.49,.52,.49):texture2D(rock,p*.37).rgb*.77;
          if(tile.z>.5) ground=soil*.60;
          float edge=min(min(edges.x,edges.y),min(edges.z,edges.w));
          // Damp: dark brown soil, dark wet turf, and a darker rim inside the tile so each damp tile
          // reads on its own beside a dry one. Dry ground stays pale.
          vec3 wet=vec3(.095,.076,.042)+earth*vec3(.33,.25,.14);
          vec3 wetTurf=mix(vec3(.05,.085,.03),vec3(.15,.17,.06),turf.g*1.4);
          if(tile.x<.5) wet=mix(wetTurf,wet,.35);
          ground=mix(ground,wet,max(damp,tile.y*(tile.x>.5?.8:.62)));
          float rim=tile.y*(1.-smoothstep(.05,.15,edge+.03*brush));
          ground=mix(ground,wet*.5,rim*.75);
          float fleck=smoothstep(.49,.60,texture2D(rock,p*1.3).g);
          ground+=vec3(.13,.12,.08)*fleck*tile.y;
          // A faint grid, about one pixel wide at any size, to count tiles by.
          float px=fwidth(edge);
          ground*=mix(.85,1.,smoothstep(px*.35,px*1.1+.004,edge));
        }else{
          vec2 face=vec2(world.x+world.z,world.y);
          float grain=texture2D(mud,face*vec2(.37,.8)).g;
          float depth=tile.w-world.y;
          float seam=sin(depth*25.+grain*3.+sin(face.x*1.4)*.7);
          ground=mix(vec3(.18,.108,.061),vec3(.46,.30,.16),clamp(grain*2.2+.10*seam,0.,1.));
          if(tile.x<.5 && depth<.075+brush*.12)ground=mix(vec3(.12,.18,.065),turf,.35);
          ground*=normalDir.x>.5?.80:.94;
        }
        gl_FragColor=vec4(ground*mix(vec3(1.),vec3(.30,.40,.62),night),1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, SIZE);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const pen = new THREE.Object3D();
  const stamps = new Int32Array(SIZE).fill(-1);
  function update(lab: Lab) {
    let changed = false;
    const { tiles } = lab.s,
      { damp, water } = lab.run.land;
    for (let i = 0; i < SIZE; i++) {
      const t = tiles[i],
        x = i % WIDTH,
        z = Math.floor(i / WIDTH),
        y = floorAt(t);
      const east = x + 1 < WIDTH ? water[i + 1] : 0,
        south = water[i + WIDTH] ?? 0;
      const west = x ? water[i - 1] : 0,
        north = water[i - WIDTH] ?? 0;
      const stamp =
        (((t.h + 3) * 4 + surfaces[t.surface]) * 4 + damp[i] * 2 + Number(t.soil === 'churned')) *
          16 +
        east +
        south * 2 +
        west * 4 +
        north * 8;
      if (stamps[i] === stamp) continue;
      stamps[i] = stamp;
      changed = true;
      pen.position.set(x, (y - 1.63) / 2, z);
      pen.scale.set(1, y + 1.63, 1);
      pen.updateMatrix();
      mesh.setMatrixAt(i, pen.matrix);
      state.setXYZW(i, surfaces[t.surface], damp[i], Number(t.soil === 'churned'), y);
      banks.setXYZW(i, east, south, west, north);
    }
    if (changed) {
      state.needsUpdate = banks.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    uniforms.night.value = Number(lab.run.land.night);
  }
  return {
    mesh,
    update,
    dispose() {
      mesh.dispose();
      geometry.dispose();
      material.dispose();
      meadow.dispose();
      mud.dispose();
      rock.dispose();
    },
  };
}
