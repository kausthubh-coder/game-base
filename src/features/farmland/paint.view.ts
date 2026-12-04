import * as THREE from 'three';
import { PAINTED_WATER } from '../../content/painted.ts';

const vertexShader = /* glsl */ `
attribute vec4 column, heights, field, edges, stream, mouths;
varying vec2 at, worldXZ;
varying vec4 tile, banks, current, joins;
varying float surface, face;
void main() {
  at = position.xz;
  surface = column.z;
  face = column.w;
  tile = field; banks = edges; current = stream; joins = mouths;
  worldXZ = column.xy + at;
  float y = mix(mix(heights.x, heights.y, at.x), mix(heights.z, heights.w, at.x), at.y);
  if (face >= 0.) {
    vec2 dir = face == 0. ? vec2(1,0) : face == 1. ? vec2(0,1) : face == 2. ? vec2(-1,0) : vec2(0,-1);
    float halfWidth = dot(mouths, vec4(equal(vec4(face),vec4(0,1,2,3))));
    worldXZ = column.xy + .5 + dir*.503 + vec2(-dir.y,dir.x)*(at.x-.5)*2.*halfWidth;
    y = mix(heights.x, mix(heights.z, heights.w, at.x), at.y);
  }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(worldXZ.x,y,worldXZ.y,1);
}`;

const fragmentShader = /* glsl */ `
uniform sampler2D mudMap, rockMap, mossMap;
uniform vec3 deep, shallow, ivory;
uniform vec3 fieldFrame; // animation time, darkness, foam strength
varying vec2 at, worldXZ;
varying vec4 tile, banks, current, joins;
varying float surface, face;

// Distance to the nearest marked neighbour's edge, including corners with two feeders.
float edgeDistance(float bits) {
  vec4 d = vec4(1.-at.x, 1.-at.y, at.x, at.y);
  d += 2.*(1.-mod(floor(bits/vec4(1,2,4,8)),2.));
  return min(min(d.x,d.y),min(d.z,d.w));
}
float hash(vec2 p) { return fract(sin(dot(mod(p,512.),vec2(37.13,17.79)))*4375.83); }
float stroke(vec2 p,vec2 a,vec2 b,float r) {
  vec2 v=b-a;
  float t=clamp(dot(p-a,v)/dot(v,v),0.,1.);
  return 1.-smoothstep(r,r+.018,length(p-a-t*v));
}
// Handfuls of furrow clods with lit crowns, dark contact shadows and a little space between them.
vec3 clods(vec3 dirt, vec2 p) {
  vec2 cell=floor(p), q=fract(p)-.5;
  float seed=hash(cell);
  q+=vec2(seed-.5,hash(cell+2.)-.5)*.31;
  q.y+=q.x*(seed-.5)*.8;
  float r=length(q*vec2(1.,1.28+.31*seed))+.035*sin(atan(q.y,q.x)*5.+seed*6.);
  r+=.031*sin(q.x*31.+q.y*17.);
  float clod=1.-smoothstep(.28,.34,r);
  float crown=1.-smoothstep(.01,.33,length((q+vec2(.09,.09))*vec2(.95,1.4)));
  dirt*=mix(1.,.54,1.-smoothstep(.19,.45,length(q-vec2(.05,.05))));
  return mix(dirt,mix(vec3(.085,.042,.022),vec3(.27,.14,.060),crown*.80+.18*seed),clod);
}
// Cut straw stands in little pairs. In a flushed furrow long ears lie along the current.
vec3 straw(vec3 base, vec2 p, bool flatStraw) {
  vec2 cell=floor(p), q=fract(p)-.5;
  float seed=hash(cell);
  q+=vec2(seed-.5,hash(cell+4.)-.5)*.28;
  vec2 end=flatStraw ? vec2(.32,.08) : vec2(-.21+.18*seed,-.17-.16*seed);
  vec2 root=vec2(-.12,.14);
  base*=1.-.32*stroke(q,root,root+vec2(.13,.12),.040);
  float stems=max(stroke(q,root,end,.034),stroke(q,root+vec2(.04,.02),end+vec2(.20+.06*seed,.06),.030));
  base=mix(base,vec3(.86,.63,.28),stems);
  if(flatStraw){
    for(int j=0;j<3;j++){
      vec2 a=end-vec2(.12*float(j),.02*float(j));
      float grain=max(stroke(q,a,a+vec2(-.06,.07),.034),stroke(q,a,a+vec2(-.04,-.08),.033));
      base=mix(base,vec3(.74,.46,.13),grain);
    }
  } else {
    base=mix(base,vec3(.98,.83,.47),stroke(q,end,end+vec2(.025,.035),.041));
  }
  return base;
}
vec3 lily(vec3 pond,vec2 p,float radius) {
  vec2 q=p/radius;
  float disk=length(q*vec2(1.,1.14));
  float notch=smoothstep(-.05,.09,abs(q.y+.24*q.x)-max(0.,q.x)*.42);
  float leaf=(1.-smoothstep(.94,1.,disk))*notch;
  pond*=1.-.28*(1.-smoothstep(.85,1.09,length((q-vec2(.05,.10))*vec2(1.,1.14))));
  float veins=smoothstep(.94,.99,cos(atan(q.y,q.x)*7.+disk*.5))*(1.-smoothstep(.35,.9,disk));
  vec3 green=mix(vec3(.12,.28,.081),vec3(.46,.59,.20),clamp(.54-.38*q.y+.17*veins+.14*disk,0.,1.));
  return mix(pond,green,leaf);
}
float channelArm(float along,float across,float mouth){
  if(mouth<=0.) return 1.;
  return max(-along,abs(across)-mix(current.z,mouth,clamp(along*2.,0.,1.)));
}
void main() {
  float time=fieldFrame.x, night=fieldFrame.y, foam=fieldFrame.z;
  vec2 p=worldXZ, q=at-.5;
  float earth=texture2D(mudMap,p*.42).g;
  float rock=texture2D(rockMap,p*.58).g;
  float tuft=texture2D(mossMap,p*.82).g;
  float grain=clamp(earth*2.1,0.,1.);
  float bleed=1.-smoothstep(.05,.334,edgeDistance(banks.x)+.045*(grain-.5));
  float wet=max(tile.x,bleed);
  float ridges=.5+.5*cos(p.y*28.+1.2*sin(p.x*4.+grain)+grain*2.);
  vec3 soil=mix(vec3(.43,.27,.12),vec3(.71,.51,.26),grain)*(.83+.17*ridges);
  vec3 mud=mix(vec3(.095,.055,.033),vec3(.20,.125,.070),grain)*(.88+.12*ridges);
  vec3 color=mix(soil,mud,wet);
  float alpha=1.;
  if(surface<.5) {
    // Short green blades stay visible in wet grass, with dark earth between them.
    vec2 lawn=p*4., clump=fract(lawn)-.5;
    float seed=hash(floor(lawn));
    clump+=vec2(seed-.5,hash(floor(lawn)+2.)-.5)*.3;
    float blades=max(stroke(clump,vec2(-.03,.18),vec2(-.22,-.15),.044),
                     stroke(clump,vec2(-.02,.18),vec2(.12,-.27),.043));
    color=mix(vec3(.048,.085,.030),vec3(.13,.18,.056),grain);
    color=mix(color,vec3(.20,.29,.068),blades*(.36+.60*seed));
    // Water glints through the blades in a few shallow hollows along a soggy bank.
    vec2 hollow=fract(p*1.8)-vec2(.50,.54);
    float lens=length(hollow*vec2(.86,2.4))+.025*sin(p.x*27.);
    float film=1.-smoothstep(.18,.22,lens);
    vec3 reflected=mix(vec3(.085,.18,.14),vec3(.51,.62,.49),smoothstep(.036,.08,-hollow.y));
    color=mix(color,reflected,film*tile.x);
    alpha=.84*wet;
  }
  if(surface>.5 && surface<1.5) {
    if(tile.y==1.) color=clods(color,vec2(p.x*3.7,p.y*3.2+sin(p.x*5.)*.19));
    if(tile.y==2.) color=straw(color,p*3.1,false);
  }
  if(surface==2.) {
    vec3 grey=mix(vec3(.21,.22,.22),vec3(.58,.56,.51),clamp(rock*2.,0.,1.));
    color=mix(grey,grey*vec3(.62,.70,.76),wet);
    float sheen=smoothstep(.80,.93,sin(p.y*31.+rock*13.+p.x*3.))*smoothstep(.26,.41,rock);
    color+=vec3(.12,.15,.15)*wet*sheen;
    float edge=edgeDistance(banks.y)+(.38-tuft)*.23+.018*sin(p.y*24.+p.x*11.);
    float moss=tile.z<=0.?0.:1.-smoothstep(tile.z*1.17-.05,tile.z*1.17+.015,edge);
    // Even a mature mat leaves the bevel and broken corners of its slab exposed.
    vec2 corner=abs(q+vec2(.025,-.018));
    float slab=max(max(corner.x,corner.y),.64*(corner.x+corner.y));
    float cap=slab+.045*(.5-tuft)+.018*sin(p.y*19.+p.x*9.);
    // A moss cushion spreads in lobes. Its shadow and sunlit crowns break up a flat green tile.
    float lobe=.034*sin(atan(q.y,q.x)*7.+.7)+.020*cos(p.x*20.-p.y*8.);
    moss*=1.-smoothstep(.31,.34,cap+lobe);
    color=mix(color,grey*vec3(.82,.91,.99),smoothstep(.33,.41,slab));
    vec2 cushion=fract(p*4.3+.24*sin(p.yx*10.))-.5;
    float tuftLight=1.-smoothstep(.06,.52,length(cushion+vec2(.09,.10)));
    vec3 leaf=mix(vec3(.061,.12,.027),vec3(.29,.41,.079),clamp(.18+tuft*1.3+.50*tuftLight,0.,1.));
    leaf*=1.-.4*smoothstep(.22,.33,cap+lobe);
    // Each slab has a chipped outline and a shaded front face, even in a bed of adjacent stones.
    float outline=slab+.015*sin(p.x*17.+p.y*13.);
    float bevel=smoothstep(.39,.45,outline);
    float litFace=clamp(.48-.65*(q.x+q.y),.18,.77);
    color=mix(color,grey*litFace,bevel);
    color=mix(color,vec3(.075,.079,.060),smoothstep(.45,.49,outline));
    alpha=1.-smoothstep(.49,.53,outline);
    color=mix(color,leaf,moss);
  }
  if(surface<2. && wet>0.) {
    vec2 cell=p*8.;
    vec2 fleck=(fract(cell)-.5)*vec2(1.,2.8);
    color+=wet*vec3(.25,.23,.18)*(1.-smoothstep(.09,.18,length(fleck)))*step(.86,hash(floor(cell)));
  }
  if(banks.w>.5) {
    float waterDist=length(q)-current.z;
    waterDist=min(waterDist,channelArm(q.x,q.y,joins.x));
    waterDist=min(waterDist,channelArm(q.y,q.x,joins.y));
    waterDist=min(waterDist,channelArm(-q.x,q.y,joins.z));
    waterDist=min(waterDist,channelArm(-q.y,q.x,joins.w));
    if(surface==4. || tile.w>.5) waterDist=-.2;
    float shore=1.-smoothstep(-.01,.012,waterDist+.017*(grain-.5));
    float depth=clamp(-waterDist*4.2,0.,1.);
    float ripple=.5+.5*sin(p.x*6.1+sin(p.y*7.)+grain*2.);
    vec3 water=mix(deep*.71,shallow,.67-.44*depth+.23*grain+.09*ripple);
    water=mix(water,vec3(.47,.57,.36),.30*(1.-depth));
    water*=.82+.18*smoothstep(-.48,-.19,q.y+.10*grain);
    vec2 dir=current.xy;
    if(face>=0.) {
      water=mix(deep,shallow,.42+.36*sin(at.x*37.+grain));
      float froth=smoothstep(.61,.97,at.y+.12*sin(at.x*27.+time*3.));
      color=mix(water,ivory,foam*froth);
    } else {
      if(surface==4.) {
        water=mix(deep,shallow,.47+.24*grain);
        float ripple=sin(p.x*13.+1.2*sin(p.y*8.)-time*2.);
        water=mix(water,ivory,.27*smoothstep(.87,.99,ripple)*smoothstep(.55,.86,grain));
        // A pair of expanding foam rings radiates from the rock mouth, visible even in a still.
        if(current.w>.5) {
          float r=length(q*vec2(1.,1.1));
          float band=abs(fract(r*3.8-time*.52)-.5);
          float wave=(1.-smoothstep(.04,.105,band))*(1.-smoothstep(.29,.49,r));
          water=mix(water,ivory,.77*wave);
        }
      } else if(dot(dir,dir)>.5 || tile.w>.5) {
        if(dot(dir,dir)<.5) dir=vec2(1,0);
        vec2 lanes=vec2(dot(p,dir)-time*.49,dot(p,vec2(-dir.y,dir.x)));
        float crosswave=lanes.y*32.+1.5*sin(lanes.x*4.6+lanes.y*3.)+.7*sin(lanes.x*8.-lanes.y);
        float brush=smoothstep(-.35,.76,sin(lanes.x*8.+lanes.y*12.+sin(lanes.y*8.)));
        float dash=smoothstep(.80,.99,cos(crosswave))*brush;
        water=mix(water,ivory,.69*dash);
        // A wake splits at the trailing end. Its point faces downstream in a still frame.
        vec2 wake=fract(lanes*vec2(1.6,1.)+.5)-.5;
        float fork=abs(abs(wake.y)-(.20-wake.x)*.20);
        float curl=(1.-smoothstep(.004,.021,fork))*smoothstep(-.36,-.20,wake.x)*(1.-smoothstep(.16,.23,wake.x));
        water=mix(water,ivory,.63*curl);
        if(tile.w>.5) water=straw(water,lanes*vec2(2.1,2.8)+vec2(time*.49*2.1,0.),true);
      } else {
        water=mix(water,vec3(.058,.18,.15),.52);
        water=lily(water,q+vec2(.12,.05)*current.z/.44,current.z*.42);
        water=lily(water,vec2(-1.,1.)*(q-vec2(.12,.09)*current.z/.44),current.z*.27);
      }
      float inlet=1.-smoothstep(.015,.21,edgeDistance(banks.z)+.045*sin(p.x*30.+p.y*24.+time*4.));
      water=mix(water,ivory,foam*inlet*(.6+.33*sin(p.x*31.+p.y*20.)));
      float rim=1.-smoothstep(.006,.08,abs(waterDist));
      vec3 bed=mix(mud,soil*.67,clamp(waterDist*4.+grain*.23,0.,1.));
      color=mix(bed*(1.-rim*.19),water,shore);
    }
    alpha=1.;
  }
  if(alpha<.012) discard;
  gl_FragColor=vec4(color*mix(vec3(1.),vec3(.34,.42,.59),night),alpha);
  #include <colorspace_fragment>
}`;

export function createFieldMaterial() {
  const uniforms = {
    fieldFrame: { value: new Float32Array([0, 0, 1]) },
    mudMap: { value: null as THREE.Texture | null }, rockMap: { value: null as THREE.Texture | null },
    mossMap: { value: null as THREE.Texture | null },
    deep: { value: new THREE.Color(PAINTED_WATER.deep) }, shallow: { value: new THREE.Color(PAINTED_WATER.shallow) },
    ivory: { value: new THREE.Color(PAINTED_WATER.foam) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
  });
  let disposed = false;
  const base = new URL('./assets/', document.baseURI);
  async function loadPaint() {
    const response = await fetch(new URL('manifest.json', base));
    if (!response.ok) throw new Error('Could not read farm paintings from the asset manifest');
    const manifest: { painted: { textures: Record<string, string> } } = await response.json();
    await Promise.all((['mud', 'rock', 'moss'] as const).map(async name => {
      const file = manifest.painted.textures[name];
      if (!file) throw new Error('Missing farm painting in manifest: ' + name);
      // These same-origin paintings are preloaded as ordinary images in the built page.
      const image = new Image();
      image.src = new URL(file, base).href;
      await image.decode();
      if (disposed) return;
      const map = new THREE.Texture(image);
      map.needsUpdate = true;
      map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
      map.colorSpace = THREE.SRGBColorSpace;
      uniforms[`${name}Map`].value = map;
    }));
  }
  const ready = loadPaint();
  // The earth and water colours still draw if an image fails on a slow connection.
  void ready.catch(error => console.warn('[farmland]', error));
  return { material, uniforms, ready, dispose() {
    disposed = true;
    material.dispose();
    uniforms.mudMap.value?.dispose();
    uniforms.rockMap.value?.dispose();
    uniforms.mossMap.value?.dispose();
  } };
}
