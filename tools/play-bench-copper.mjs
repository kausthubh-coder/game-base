import { requireBetaHash, chapterRuntime } from './lib/beta-chain.mjs';
// Bench and copper (quests 7 and 8) from an unedited earned grey-wood save, on the farm board's rules
// (docs/round-nov29/farming-campaign.md 2.4 and 2.5). Actions use browser keys and mouse. The replay records each accelerated idle wait.
// PLAY_PORT=5559 bun tools/play-bench-copper.mjs --dist <dist> --no-build --save <earned-greywood.save.json> --out <new-directory>
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { firstnightFrame, firstnightIssues, settleDialogue } from './lib/firstnight-framing.mjs';
import { CAMP, FARM_PLAN } from '../src/game/content/region.ts';
import { flagsAcrossContinue, continueFlagsWhy } from './lib/continue-flags.mjs';
import { campContains, planCampRoute } from './lib/copper-camp-route.mjs';
import { createKeyboardSteering } from './lib/keyboard-steering.mjs';
import { launchChrome } from './lib/chrome.mjs';
import { createHash } from 'node:crypto';

const root = resolve(import.meta.dirname, '..');
const outIndex = process.argv.indexOf('--out');
if (outIndex < 0 || !process.argv[outIndex + 1] || process.argv[outIndex + 1].startsWith('--')) {
  throw new Error('--out requires an evidence directory');
}
const out = resolve(root, process.argv[outIndex + 1]);
if(existsSync(out)&&readdirSync(out).length)throw Error('Choose an empty --out directory to preserve prior evidence');

const port = Number(process.env.PLAY_PORT || 5559);
const dist = chapterRuntime(process.argv, 'dist-bench-copper');
const pumpChoice=process.argv.includes('--running')?'running':'crated';
const saveIndex = process.argv.indexOf('--save');
mustSave();
function mustSave() { if (saveIndex < 0 || !process.argv[saveIndex+1] || process.argv[saveIndex+1].startsWith('--')) throw Error('--save requires an unedited earned stage save'); }
const rawInput = readFileSync(resolve(root, process.argv[saveIndex+1]), 'utf8');
const inputHash = createHash('sha256').update(rawInput).digest('hex');
if (process.env.BETA_PREDECESSOR) requireBetaHash(inputHash, null, 'greywood');
mkdirSync(out, { recursive: true });
const qualityIndex = process.argv.indexOf('--quality');
const quality = qualityIndex < 0 ? 'high' : process.argv[qualityIndex + 1];

const sha = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim();
let browser, server, page, failure, current = 'build';
const inputs = [], captures = [], errors = [], scenes = [], framing = [], restoration = [], entries = [];
async function observeScenes() {
  await page.exposeFunction('grantdayScene', data => scenes.push(data)).catch(e => { if (!String(e).includes('already')) throw e; });
  await page.evaluate(() => window.__game.view.game.events.on('scene.played', data => window.grantdayScene(data)));
}
const must = (ok, why) => { if (!ok) throw new Error(why); };
const record = (action) => { inputs.push({ step: current, time: Date.now(), ...action }); };
const read = () => page.evaluate(() => {
  const g = window.__game, o = g.view.game.systems.opening;
  const state = g.state();
  if (state.talk) state.talk.scene = g.view.game.systems.talk.current()?.scene;
  return { ...state, gear:g.view.game.systems.bench.gear(), health:g.view.game.systems.fights.hero(), farms:g.view.game.systems.farms.found?.()??[], opening: { stage: o.stage(), hero: o.hero(), ask: o.asking(), bout: o.bout() } };
});
async function shot(name) {
  await page.waitForTimeout(120);
  const s = await read();
  await page.screenshot({ path: resolve(out, name + '.png') });
  writeFileSync(resolve(out, name + '.json'), JSON.stringify(s, null, 2));
  captures.push({ name, state: s });
  console.log(`ok ${name} ${s.prompt ?? ''}`);
}
async function wait(test, why, timeout = 15000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const s = await read();
    must(!s.viewErrors.length && !Object.keys(s.failed).length, JSON.stringify(s.viewErrors));
    if (test(s)) return s;
    await page.waitForTimeout(100);
  }
  throw new Error(`Timed out: ${why}`);
}
async function press(key) { record({ type: 'press', key }); await page.keyboard.press(key); await page.waitForTimeout(120); }
async function click(selector) { record({ type: 'click', selector }); await page.locator(selector).click(); }
async function dialogue(name) {
 current=name; await wait(s=>!!s.talk,name+' begins'); await shot(name);
 const expected=({'16-blessing':16,'17-custodian':17,'18-hobb-dax':18,'19-thistlehog-calm':19,'20-wren':20,'21-not-yet':21,'21-boar-before':21})[name];
 const yaw=await page.evaluate(()=>window.__game.view.camera.yaw);
 entries.push({name,frame:await firstnightFrame(page)});
 for(let i=0;i<160;i++) {
  const s=await read();if(!s.talk){await page.waitForTimeout(1000);const back=await read();if(!back.talk)must(!back.player.busy,'controls remain busy');const restored=await page.evaluate(()=>window.__game.view.camera.yaw);must(Math.abs(restored-yaw)<.001,'camera yaw not restored');restoration.push({name,yaw,restored});return;}
  if(expected)must(s.talk.scene===expected,'wrong scene '+s.talk.scene);
  await settleDialogue(page);const frame=await firstnightFrame(page);framing.push({name,i,frame,issues:firstnightIssues(frame)});
  await page.screenshot({path:resolve(out,name+'-line-'+i+'.png')});
  if(s.talk.choices?.length) {record({type:'choice',choice:pumpChoice});await press(pumpChoice==='running'?'Digit1':'Digit2');}
  else await press('KeyE');
  await page.waitForTimeout(150);
 }
 throw Error(name+' never ended');
}
async function followCampRoute(x,z,near){
  const goal={x,z},route=planCampRoute((await read()).player,goal,near,CAMP);
  record({type:'camp-route',goal,near,route});
  for(const point of route){
    if((await read()).talk)return;
    await straightWalk(point.x,point.z,point.near);
  }
  // A key-up can land one simulation tick after the position read. Correct the last step if it drifted.
  for(let attempt=0;attempt<3;attempt++){
    const state=await read();
    if(state.talk || Math.hypot(state.player.x-x,state.player.z-z)<near)return;
    const end=route.at(-1);if(!end)break;
    await straightWalk(end.x,end.z,end.near);
  }
  throw Error('camp route missed original arrival at '+[x,z]);
}
async function walk(x,z,near=.3) {
 try { return await followCampRoute(x,z,near); }
 catch(error) {
  if(!String(error).includes('walking stuck')) throw error;
  const safe=planCampRoute((await read()).player,{x,z},near,CAMP).at(-1);
  if(!safe)return;
  const path=await page.evaluate(([x,z])=>{const g=window.__game.view.game;return g.systems.nav.path(g.player.pos,{x,y:g.world.heightAt(Math.floor(x),Math.floor(z)),z},20000)},[safe.x,safe.z]);
  record({type:'read-only-nav-route',goal:{x,z},path});must(path?.length,'no walkable route');
  // Block nav cannot see the model tent. Interior grid nodes are not player destinations.
  for(const p of path) {if((await read()).talk)return;if(!campContains(p,CAMP))await followCampRoute(p.x,p.z,.2);}
  return followCampRoute(x,z,near);
 }
}
async function straightWalk(x, z, near = 0.3) {
  const goal = { x, z };
  record({ type: 'walk-goal', goal, near });
  let last, stuck = 0, best = Infinity, withoutProgress = 0;
  const held = new Set();
  const steer = createKeyboardSteering();
  try {
    for (let i = 0; i < 1000; i++) {
      const s = await read(), p = s.player;
      if (s.talk || Math.hypot(goal.x - p.x, goal.z - p.z) < near) return;
      must(!p.busy, 'walk blocked by busy state');
      const t = goal;
      const yaw = await page.evaluate(() => window.__game.view.camera.yaw);
      const dx = t.x - p.x, dz = t.z - p.z, len = Math.hypot(dx, dz) || 1;
      const f = (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / len;
      const r = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / len;
      const direction = steer(dx, dz, yaw);
      const want = new Set([...(direction.forward > 0 ? ['KeyW'] : direction.forward < 0 ? ['KeyS'] : []), ...(direction.right > 0 ? ['KeyD'] : direction.right < 0 ? ['KeyA'] : [])]);
      for (const key of held) if (!want.has(key)) { record({ type: 'up', key }); await page.keyboard.up(key); held.delete(key); }
      for (const key of want) if (!held.has(key)) { record({ type: 'down', key }); await page.keyboard.down(key); held.add(key); }
      await page.waitForTimeout(Math.min(50, Math.max(8, len * 60)));
      if (last && Math.hypot(p.x - last.x, p.z - last.z) < .03) stuck++; else stuck = 0;
      const distance = Math.hypot(goal.x-p.x,goal.z-p.z);
      if(distance < best-.03){best=distance;withoutProgress=0;}else withoutProgress++;
      if (stuck > 25 || withoutProgress > 25) throw new Error(`walking stuck at ${p.x},${p.z}, goal ${goal.x},${goal.z}`);
      last = p;
    }
    throw new Error('walking exhausted');
  } finally { for (const key of held) { record({ type: 'up', key }); await page.keyboard.up(key); } }
}
async function save(name) {
  // Public save entry point, explicitly recorded; no serialization edits or supplied fixture.
  record({ type: 'public-save', method: '__game.save' });
  must(await page.evaluate(() => window.__game.save()), 'save failed');
  const raw = await page.evaluate(() => localStorage.getItem('greenhollow.save'));
  must(raw, 'save missing'); writeFileSync(resolve(out, name + '.save.json'), raw);
  record({type:'save-sha256',name,sha256:createHash('sha256').update(raw).digest('hex')});return JSON.parse(raw);
}
const pointer=(x,y,z,height=.99)=>page.evaluate(([x,y,z,height])=>window.__game.view.project(x+.5,y+height,z+.5),[x,y,z,height]);
async function point(x,y,z,height=.99) {
 await page.waitForTimeout(500);
 for(let turn=0;turn<4;turn++) {
  const at=await pointer(x,y,z,height);
  if(at) {
   record({type:'pointer',cell:[x,y,z],height,at});await page.mouse.move(at.x,at.y);await page.waitForTimeout(150);
   const aim=await page.evaluate(()=>{const a=window.__game.view.aim;return a&&[a.x,a.y,a.z]});
   if(JSON.stringify(aim)===JSON.stringify([x,y,z])) return;
  }
  await press('KeyQ');await page.waitForTimeout(800);
 }
 throw Error('pointer cannot reach '+[x,y,z]);
}
async function ownedAll(ids) {
 return page.evaluate(ids=>{const g=window.__game.view.game;return ids.every(id=>g.systems.inventory.count(id)>0||g.systems.placeables.all().some(p=>p.kind===id));},ids);
}
async function equip(id) {
 const slots=await page.evaluate(()=>window.__game.view.game.systems.inventory.slots);
 let index=slots.findIndex(s=>s?.id===id);must(index>=0,'missing earned item '+id);
 if(index>=9){await press('KeyI');await click(`[data-key="slot:${index}"]`);await click('[data-key="slot:8"]');await press('Escape');index=8;}
 await press('Digit'+(index+1));
}
async function make(id,count=1,hand=false){
 if(hand){await press('KeyI');await click('[data-key="tab:hand"]');await click(`[data-key="recipe:${id}"]`);}
 else {const bench=await page.evaluate(()=>window.__game.view.game.systems.placeables.all().find(p=>p.kind==='workbench'));must(bench,'earned workbench');await walk(bench.x+.5,bench.z+1.5,.15);await wait(s=>s.prompt==='Craft','workbench prompt');await press('KeyE');}
 for(let i=0;i<count;i++)await click(`[data-key="make:${id}"]`);
 await press('Escape');
}
async function calmVisitor(){
  let broke=false,target=-1,stripPlaced=false,dodged=false;
  let completed=null;
  try {
    for(let i=0;i<1800;i++){
      const fight=await page.evaluate(()=>window.__fights.state());
      if(!fight||fight.over>=0){
        // Ordinary visitors have n=0 and do not emit the numbered fight.ended event.
        completed=await page.evaluate(()=>{const r=window.__game.view.game.systems.fights.running();return r&&{n:r.n,result:r.result,beasts:r.fight.beasts.map(b=>({doing:b.doing,guard:b.guard}))}});
        break;
      }
      record({type:'combat-observation',fight});if(i%100===0)console.log('visitor combat',i,fight.beasts[0].kind,fight.beasts[0].guard,fight.record.rigsPlaced,fight.record.rigsTriggered);
      if(!dodged&&(await read()).gear.tier===2){const before={...fight.hero};await page.keyboard.down('KeyW');await press('ShiftLeft');await page.waitForTimeout(200);await page.keyboard.up('KeyW');const after=await page.evaluate(()=>window.__fights.state().hero);record({type:'copper-grip-dodge',before,after});must(Math.hypot(after.x-before.x,after.z-before.z)>.5,'copper grip dodge did not move');dodged=true;await shot('copper-grip-dodge');}

      if(target<0||fight.beasts[target]?.doing==='calmed')target=fight.beasts.findIndex(b=>b.doing!=='calmed');
      const beast=fight.beasts[target];if(!beast)break;
      if(!stripPlaced&&fight.kit[0]==='quill_strip'){
        await press('Digit1');
        for(let attempt=0;attempt<8;attempt++){
          const cell=await page.evaluate(attempt=>{const v=window.__game.view,f=v.game.systems.fights.running().fight,h=f.hero,b=f.beasts[0],cells=[];for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++){const x=Math.floor(h.x)+dx+.5,z=Math.floor(h.z)+dz+.5;if(f.canPlace('quill_strip',x,z)===null)cells.push({x,z,d:Math.hypot(x-b.x,z-b.z)});}cells.sort((a,b)=>a.d-b.d);const p=cells[attempt%cells.length];return p?{...p,screen:v.project(p.x,v.playerPosition.y,p.z)}:null;},attempt);
          must(cell?.screen,'no reachable clear strip placement');await page.mouse.move(cell.screen.x,cell.screen.y);await page.waitForTimeout(180);
          const aim=await page.evaluate(()=>{const f=window.__game.view.game.systems.fights.running().fight;return{x:f.input.aimX,z:f.input.aimZ,why:f.canPlace('quill_strip',f.input.aimX,f.input.aimZ)}});record({type:'strip-pointer-observation',cell,aim});
          if(aim.why!==null)continue;
          record({type:'place-earned-strip',cell});await page.mouse.click(cell.screen.x,cell.screen.y);await page.waitForTimeout(150);const placed=await page.evaluate(()=>window.__fights.state());if(placed.record.rigsPlaced>0&&placed.held===null){stripPlaced=true;await shot('visitor-strip');break;}
        }
        must(stripPlaced,'strip click refused after clear pointer aims');
      }
      if(i%100===0)await press('KeyC');
      // Wake the visitor first. If it avoids the strip, finish the fight with the equipped weapon.
      if(stripPlaced && beast.doing!=='asleep' && fight.record.rigsTriggered===0 && i<80){
        await page.mouse.up();await page.keyboard.up('KeyF');
        const rig=await page.evaluate(()=>{const f=window.__game.view.game.systems.fights.running().fight;return f.rigs.find(r=>r.kind==='quill_strip'&&r.armed)});
        must(rig,'placed quill strip vanished before triggering');
        const dx=rig.x-beast.x,dz=rig.z-beast.z,len=Math.hypot(dx,dz)||1;
        const goal={x:rig.x+dx/len*5,z:rig.z+dz/len*5};
        const yaw=await page.evaluate(()=>window.__game.view.camera.yaw);
        const gx=goal.x-fight.hero.x,gz=goal.z-fight.hero.z;
        const forward=-gx*Math.sin(yaw)-gz*Math.cos(yaw),right=gx*Math.cos(yaw)-gz*Math.sin(yaw);
        const keys=[forward>.4?'KeyW':forward<-.4?'KeyS':null,right>.4?'KeyD':right<-.4?'KeyA':null].filter(Boolean);
        record({type:'lure-across-earned-strip',rig,goal,keys});
        for(const key of keys)await page.keyboard.down(key);
        await page.waitForTimeout(100);
        for(const key of keys)await page.keyboard.up(key);
        continue;
      }

      if(beast.guard>0&&fight.beasts.some(b=>b.doing==='windup')&&i%8===0){
        const yaw=await page.evaluate(()=>window.__game.view.camera.yaw),dx=fight.center.x-fight.hero.x,dz=fight.center.z-fight.hero.z;
        const fw=-dx*Math.sin(yaw)-dz*Math.cos(yaw),rt=dx*Math.cos(yaw)-dz*Math.sin(yaw);
        const key=Math.abs(fw)>Math.abs(rt)?(fw>0?'KeyW':'KeyS'):(rt>0?'KeyD':'KeyA');
        record({type:'down',key,intent:'dodge toward arena center'});await page.keyboard.down(key);await page.waitForTimeout(50);await press('ShiftLeft');await page.keyboard.up(key);record({type:'up',key});
      }
      // Pointer rays intersect the hero-foot plane; the painted body height offsets the aim.
      const at=await page.evaluate(([x,z])=>window.__game.view.project(x,window.__game.view.playerPosition.y,z),[beast.x,beast.z]);if(at)await page.mouse.move(at.x,at.y);
      const distance=Math.hypot(beast.x-fight.hero.x,beast.z-fight.hero.z),held=[];
      if(distance>1.8){const yaw=await page.evaluate(()=>window.__game.view.camera.yaw),dx=beast.x-fight.hero.x,dz=beast.z-fight.hero.z;
        const forward=-dx*Math.sin(yaw)-dz*Math.cos(yaw),right=dx*Math.cos(yaw)-dz*Math.sin(yaw);
        for(const key of [forward>.5?'KeyW':forward<-.5?'KeyS':null,right>.5?'KeyD':right<-.5?'KeyA':null].filter(Boolean)){record({type:'down',key});await page.keyboard.down(key);held.push(key);}}
      if(beast.guard<=0){if(!broke){await shot('04-guard-broken');broke=true;}await page.mouse.up();await page.keyboard.down('KeyF');record({type:'down',key:'KeyF'});}
      else{await page.keyboard.up('KeyF');await page.mouse.down();record({type:'down',button:'left'});}
      await page.waitForTimeout(100);await page.mouse.up();record({type:'up',button:'left'});for(const key of held){record({type:'up',key});await page.keyboard.up(key);}
    }
  }finally{await page.mouse.up();for(const key of ['KeyF','KeyW','KeyA','KeyS','KeyD'])await page.keyboard.up(key);}
  record({type:'visitor-completed',result:completed});
  must(completed?.n===0&&completed.result==='won'&&completed.beasts.every(b=>b.doing==='calmed'),'ordinary visitor did not end in victory: '+JSON.stringify(completed));
  await page.waitForFunction(()=>!window.__fights.state(),null,{timeout:10000});
}
// Residents keep walking while the hero approaches. Recheck the prompt and resample after each walk.
async function approachDax() {
  for(let i=0;i<20;i++) {
    const s=await read();
    const at=await page.evaluate(()=>window.__game.view.game.actors.get('npc:dax').pos);
    record({type:'dax-approach',at,hero:s.player,prompt:s.prompt});
    if(s.prompt==='Talk to Dax')return;
    await walk(at.x,at.z,.3);
  }
  throw Error('could not approach moving Dax');
}
async function jobDax(job,target){
  const card=page.locator('[data-key="home:card:dax"]');
  for(let attempt=0;attempt<5;attempt++){
    await approachDax();
    await press('KeyE');
    if(await card.isVisible())break;
    const state=await read();
    if(state.talk)await dialogue('dax-before-'+job);
    else if(await page.locator('.hp-jobs:visible').count())await press('Escape');
    else await page.waitForTimeout(250);
  }
  must(await card.isVisible(),'Dax did not open his job card for '+job);
  await click(`[data-key="home:card:dax"] [data-job="${job}"]`);
  await page.getByRole('button',{name:/Walk Dax to/}).click();
  record({type:'assign-job',who:'dax',job});await walk(...target);
  await wait(s=>s.flags['job.dax']===job,'Dax '+job);
  if((await read()).talk)await dialogue('dax-'+job);
}

try {
  if (!process.argv.includes('--no-build')) {
    const build = spawn('bun', ['x', 'vite', 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'warn'], { cwd: root, stdio: 'inherit' });
    must(await new Promise(r => build.on('exit', r)) === 0, 'build failed');
  }
  server = spawn('bun', ['tools/serve.mjs', dist, String(port)], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((done, fail) => { server.stdout.on('data', b => { if (/pid \d+/.test(String(b))) done(); }); server.on('exit', c => fail(new Error('server exited ' + c))); });
  browser = await launchChrome();
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  page = await context.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/?seed=41&quality=${quality}`);
  record({type:'import-stage-boundary', path:process.argv[saveIndex+1], sha256:inputHash});
  await page.evaluate(raw => localStorage.setItem('greenhollow.save', raw), rawInput);
  await page.reload(); await page.waitForFunction(() => !!window.__game);
  await observeScenes();
  await page.getByText('Carries on from your save.', {exact:true}).waitFor();
  record({type:'click',text:'Begin',intent:'Continue'});
  await page.getByRole('button',{name:'Begin',exact:true}).click();
  await wait(s=>s.started && !s.player.busy,'landing Continue');
  const stepDone=(s,quest,step)=>s.quests.find(q=>q.id===quest)?.steps.find(t=>t.id===step)?.done===true;
  const count=(s,id)=>s.bag.filter(v=>v?.id===id).reduce((n,v)=>n+v.count,0);
  const groundAt=(x,z)=>page.evaluate(([x,z])=>window.__game.view.game.world.heightAt(x,z)-1,[x,z]);
  const benchOpen=async()=>{const bench=await page.evaluate(()=>window.__game.view.game.systems.placeables.all().find(p=>p.kind==='workbench'));must(bench,'earned workbench');await walk(bench.x+.5,bench.z+1.5,.15);await wait(s=>s.prompt==='Craft','workbench prompt');await press('KeyE');await click('[data-key="open-bench"]');};
  // Recheck before each simulation step. Stop as soon as an input, conversation or visitor needs attention.
  async function idleSecond(reason, stop = {}) {
    const elapsed = await page.evaluate(({ item, near, flag }) => {
      const d = window.__game, { game, keys } = d.view;
      const { farms, fights, talk } = game.systems;
      let steps = 0;
      const start = performance.now();
      while (steps < 20 && !game.player.busy && !keys.forward && !keys.right && !keys.dragging &&
        !talk.current() && !fights.running() && !fights.visitor() && !(flag && game.flags.is(flag))) {
        if (item && farms.goods().some(g => g.item === item && g.state !== 'held' &&
          (!near || Math.hypot(g.x - near[0],g.z - near[1]) <= near[2]))) break;
        steps += d.advance(0.05);
      }
      return { seconds: steps / 20, wallMs: performance.now() - start };
    }, stop);
    if (elapsed.seconds) record({ type:'noninteractive-wait-advance', reason, ...elapsed });
    await page.waitForTimeout(10);
  }
  async function meetVisitor(visitor) {
    if (!await page.evaluate(()=>window.__fights.state()?.n === 0)) {
      try { await walk(visitor.x,visitor.z,8); }
      catch (error) { if (!await page.evaluate(()=>window.__fights.state()?.n === 0)) throw error; }
    }
    await page.waitForFunction(()=>window.__fights.state()?.n === 0);
    await calmVisitor();
  }
  /** Collects loose goods until the bag and the quest both have the required count. */
  async function gather(item,need,why,{near=null,seconds=2400,earned=null}={}){
    const complete = (s) => count(s,item) >= need && (!earned || Number(s.flags[earned[0]] ?? 0) >= earned[1]);
    for(let i=0;i<seconds;i++){
      const st=await read();if(complete(st))return;
      if(st.talk)throw Error('dialogue while gathering '+item);
      const visitor=await page.evaluate(()=>window.__game.view.game.systems.fights.visitor());
      if(visitor){await meetVisitor(visitor);continue;}
      const lying=await page.evaluate(([item,near])=>window.__game.view.game.systems.farms.goods().filter(g=>g.item===item&&g.state!=='held'&&(!near||Math.hypot(g.x-near[0],g.z-near[1])<=near[2])).map(g=>({x:g.x,z:g.z})),[item,near]);
      if(lying.length){const g=lying[0];await walk(g.x+.5,g.z+.5,.3);continue;}
      await idleSecond(why,{item,near});
    }
    must(complete(await read()),`only ${count(await read(),item)} ${item} of ${need}: ${why}`);
  }
  async function useCell(x,y,z){
    await point(x,y,z);
    const at=await pointer(x,y,z);
    record({type:'mouse-click',button:'right',cell:[x,y,z]});
    await page.mouse.click(at.x,at.y,{button:'right'});
    await page.waitForTimeout(250);
  }

  await shot('00-imported-greywood');
  await wait(s=>Number(s.flags['farm.living'])>=1&&s.flags.heartstone>=2,'settled earned home',30000);
  await shot('01-settled-home');await save('settled-home');
  const healthBefore=(await read()).health;

  // Quest 7, A bench of your own. The padded jacket costs 2 shed pelts and 10 moss (3.2): the moss comes off the
  // homestead's Mossling stones.
  current='jacket-moss';const [LX,LZ]=FARM_PLAN.lesson.stone;
  await walk(LX+2.5,LZ+2.5,.4);await gather('moss_fiber',10,'the earned Mossling stones shed moss',{near:[LX,LZ,6]});
  must(count(await read(),'shed_pelt')>=2,'the earned greywood save holds under 2 shed pelts');
  current='jacket';await benchOpen();await click('[data-key="armor"]');await shot('02-jacket-before');
  must(await page.locator('[data-key="make"]').isEnabled(),'Padded jacket unavailable: '+await page.locator('.fm-why').innerText().catch(()=>''));
  await click('[data-key="make"]');await press('Escape');
  await wait(s=>stepDone(s,'bench','jacket'),'jacket earned');await shot('03-jacket-made');await save('earned-jacket');
  must((await read()).gear.armor===2&&(await read()).health.maxHealth>healthBefore.maxHealth,'padding must increase actual maximum health');

  // A post on the thistlehog's path between its two patches; it scratches there and sheds a quill.
  current='thistle-post';await make('post',1);
  // The earned cottage covers the middle of the run. Put the post beside the eastern patch.
  await walk(-17.5,-242.5,.3);await equip('post');await useCell(-19,await groundAt(-19,-245),-245);
  must(await page.evaluate(()=>window.__game.view.game.systems.placeables.all().some(p=>p.kind==='post'&&p.x===-19&&p.z===-245)),'post not placed at the thistle patch');await shot('04-post');
  await gather('quill',1,'the thistlehog passes the earned post',{near:[-19,-245,5],earned:['farm.quill.got',1]});
  await wait(s=>stepDone(s,'bench','posts'),'post step done',5000);await shot('05-quill');

  current='middle-Continue';const before=await save('middle-bench');
  record({type:'reload'});await page.reload();await page.waitForFunction(()=>!!window.__game);await observeScenes();await page.getByRole('button',{name:'Begin',exact:true}).click();await wait(s=>s.started&&!s.player.busy,'Continue');
  const after=await save('middle-continued');
  for(const key of ['inventory','bench','placeables','settlement','quests'])must(JSON.stringify(before.game.systems[key])===JSON.stringify(after.game.systems[key]),key+' changed on Continue');
  const continued=flagsAcrossContinue(before.game.flags,after.game.flags);record({type:'continue-flags',hints:continued.hints,grew:continued.grew});must(continued.ok,continueFlagsWhy(continued));
  must(JSON.stringify(before.world)===JSON.stringify(after.world),'world changed on Continue');await shot('06-middle-continued');

  current='first-strip';await gather('quill',2,'more quills for the strip',{near:[-19,-245,5]});
  await make('quill_strip');await press('KeyK');await click('[data-key="quill_strip"]');await click('[data-key="equip"]');await shot('07-equipped-strip');await press('Escape');
  await wait(s=>s.flags['quest.bench.done']===true&&s.flags['quest.copper.started']===true,'Copper available');await save('earned-bench');

  // Quest 8, Copper in the carrots. Two hedges in the garden's east bed, which the spring keeps damp, by the den.
  current='hedge-berries';
  const bushes=await page.evaluate(()=>window.__game.view.game.systems.region.berryBushes().filter(b=>b.ripe));
  for(const b of bushes){if(count(await read(),'berry')>=2)break;await walk(b.x,b.z,1);await press('KeyE');await page.waitForTimeout(300);}
  must(count(await read(),'berry')>=2,'two berries picked');await shot('08-berries');
  current='hedge';
  for(const [x,z] of [[-75,-230],[-75,-229]]){await walk(x+.5,z+2.5,.3);await equip('berry');await useCell(x,await groundAt(x,z),z);}
  await shot('09-hedge-planted');
  const [DX,DZ]=FARM_PLAN.den.mouth;await walk(DX+.5,DZ+3.5,.5);
  await gather('carrot_seeds',1,'the fox eats the berries and digs a seed packet at its den',{near:[DX,DZ,4],earned:['farm.seed.made',1]});
  await wait(s=>stepDone(s,'copper','hedge'),'hedge step done',5000);await shot('10-hedge-seeds');await save('earned-hedge');

  // A carrot in the west bed nearest the gate, where the Burrower comes from (FARM_PLAN.comeFrom.burrower).
  current='carrot';const C={x:-82,z:-230},CY=await groundAt(C.x,C.z);
  await walk(C.x+.5,C.z+2.5,.3);await equip('carrot_seeds');await useCell(C.x,CY,C.z);
  must(await page.evaluate(([x,z])=>window.__game.view.game.systems.farms.tile(x,z)?.plant==='carrot',[C.x,C.z]),'carrot not sown');await shot('11-carrot');
  // Four stones from the spade: four one-tile stubs off the day-one trench, each dug and then deepened (machines/stone.sim.ts).
  // Look down into the one-block ditches. In the tilted view the bank can hide their beds.
  await press('KeyV');
  await page.waitForFunction(()=>window.__game.state().camera.mode==='free');
  record({type:'camera-drag',button:'right',from:[640,90],to:[640,670]});
  await page.mouse.move(640,90);await page.mouse.down({button:'right'});
  try { await page.mouse.move(640,670,{steps:20}); } finally { await page.mouse.up({button:'right'}); }
  await page.waitForFunction(()=>window.__game.state().camera.pitch>=65);
  current='stones';await equip('spade');
  for(const x of [10,12,14,16]){if(count(await read(),'stone')>=4)break;const y=await groundAt(x,-228);await walk(x+.5,-225.5,.3);await useCell(x,y,-228);await page.waitForTimeout(1200);await useCell(x,y-1,-228);await page.waitForTimeout(400);}
  must(count(await read(),'stone')>=4,'four stones from the spade: '+count(await read(),'stone'));await shot('12-stones');
  current='ring';
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const x=C.x+dx,z=C.z+dz;await walk(x+.5+dx*2,z+.5+(dx?2:dz*2),.3);await equip('spade');await useCell(x,CY,z);await page.waitForTimeout(600);await equip('stone');await useCell(x,CY-1,z);}
  must(await page.evaluate(([x,z])=>[[1,0],[-1,0],[0,1],[0,-1]].every(([dx,dz])=>window.__game.view.game.systems.farms.tile(x+dx,z+dz)?.surface==='stone'),[C.x,C.z]),'the carrot is not ringed in stone');await shot('13-ring');await save('earned-ring');
  await press('KeyV');await press('KeyV');
  await page.waitForFunction(()=>window.__game.state().camera.mode==='tilt');
  current='watch-burrower';await walk(C.x+.5,C.z+6.5,.4);
  for (let i=0;i<2400 && !(await read()).flags['farm.seen.burrower'];i++) {
    await idleSecond('night comes to the earned carrot',{flag:'farm.seen.burrower'});
  }
  must(stepDone(await read(),'copper','burrower'),'no Burrower came to the carrot');await shot('14-burrower');
  current='bait';await gather('copper',3,'the Burrower circles the ring and comes up beside it',{near:[C.x,C.z,3],earned:['farm.copper.got',3]});
  await wait(s=>stepDone(s,'copper','bait'),'bait step done',5000);await shot('15-copper');await save('earned-bait');

  current='choice';const homeChoice=await page.evaluate(()=>window.__game.view.game.systems.region.place('grant.center').at);await walk(homeChoice.x,homeChoice.z,3);
  await wait(s=>!!s.talk,'burrower choice',30000);await shot('16-pre-choice');await save('earned-pre-choice');
  await settleDialogue(page);await click('[data-choice="0"]');for(let i=0;i<10&&(await read()).talk;i++){await settleDialogue(page);await press('KeyE');}
  await wait(s=>!s.talk&&s.flags['choice.burrowers']==='give','give chosen');await shot('17-give');

  // The copper fitting: 5 copper for the tool's tier and 5 moss for the padded grip (3.2).
  current='grip-goods';await gather('copper',5,'the bait field keeps making copper',{near:[C.x,C.z,3]});
  await walk(LX+2.5,LZ+2.5,.4);await gather('moss_fiber',5,'the Mossling stones keep shedding',{near:[LX,LZ,6]});
  // Greywood gives three pelts. Two went into the jacket and one into the strip.
  // Take Dax off watch so a night visitor can approach the fence.
  if (count(await read(),'shed_pelt') < 1) {
    current='dax-yard';await make('chest');
    await walk(-18.5,-221.5,.3);await equip('chest');await useCell(-19,21,-224);
    await page.waitForFunction(()=>window.__game.view.game.systems.placeables.all().some(p=>p.kind==='chest'&&p.x===-19&&p.z===-224));
    await jobDax('yard',[-18,-222]);
    await shot('dax-yard');await save('waiting-for-visitor');
    current='visitor-pelt';
    await walk(homeChoice.x,homeChoice.z,3);
    for (let i=0;i<24000 && count(await read(),'shed_pelt')<1;i++) {
      const v=await page.evaluate(()=>window.__game.view.game.systems.fights.visitor());
      if (v) await meetVisitor(v);
      else await idleSecond('ordinary night visitor at the home fence');
    }
    must(count(await read(),'shed_pelt')>=1,'the night visitor did not leave the fourth pelt');
    await shot('visitor-pelt');await jobDax('watch',[-23,-223]);
  }
  current='copper-binding';await benchOpen();await click('[data-key="padded_grip"]');await shot('18-binding-before');must(await page.locator('[data-key="make"]').isEnabled(),await page.locator('.fm-why').innerText().catch(()=>'copper binding unavailable'));await click('[data-key="make"]');await press('Escape');
  await wait(s=>s.flags['quest.copper.done']===true&&s.flags['quest.count.started']===true,'Gold on the arches available');
  must((await read()).gear.tier===2&&(await read()).gear.fitting==='padded_grip','actual copper gear');await shot('19-copper-gear');

  current='return-home';const home=await page.evaluate(()=>window.__game.view.game.systems.region.place('grant.center').at);await walk(home.x,home.z,3);await shot('20-home');const final=await save('earned-copper');
  const flags=Object.fromEntries(final.game.flags);
  must(flags['quest.bench.done']===true&&flags['quest.copper.done']===true&&flags['quest.count.started']===true&&!flags['scene.22'],'exact quest boundary');
  must(final.game.systems.bench.armor===2&&final.game.systems.bench.made.includes('quill_strip'),'gear persistence');
  const baseline=JSON.parse(rawInput);
  for(const building of baseline.game.systems.placeables.placed)must(final.game.systems.placeables.placed.some(p=>JSON.stringify(p)===JSON.stringify(building)),'original building changed');
  must(!errors.length,errors.join('\n'));
} catch(e) { failure=String(e.stack??e); console.error(current,failure); if(page) {await save('last-earned-checkpoint').catch(()=>{});await shot('failed').catch(()=>{});} }
finally {
  await browser?.close();
  if(server && server.exitCode===null) {server.kill();await new Promise(r=>server.once('exit',r));}
  writeFileSync(resolve(out,'replay.json'),JSON.stringify({status:failure?'BLOCKED':'PASS',sha,inputHash,current,failure,renderer:browser?.gameRenderer,errors,scenes,inputs,captures,framing,restoration,entries},null,2));
}
console.log(failure?'BLOCKED':'PASS bench copper input replay');process.exitCode=failure?1:0;
