// Fixed camera comparisons in the built game. The two kit fixtures use the same
// meadow so the bridge joints remain visible from the same angle at either tier.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
const [url, phase, tiers = 'low,high', selection] = process.argv.slice(2);
if (!url || !phase) throw Error('Supply the built game URL and an output folder name');
const out = resolve('.artifacts/water-bridges', phase);
mkdirSync(out, { recursive: true });
const scenes = [
  { name: 'river', at: [173, -129], look: [165, 21, 11] },
  { name: 'pond', at: [6, -229], look: [65, 30, 11] },
  { name: 'ditch', at: [12, -227], look: [10, 35, 9] },
  { name: 'crossing', at: [109, -199], look: [218, 24, 15] },
  { name: 'profile', at: [109, -199], look: [130, 8, 12] },
  { name: 'sluice', at: [-515, 2411], look: [38, 27, 7] },
  { name: 'footbridge', at: [21, -240], look: [42, 23, 6], prop: 'footbridge' },
  { name: 'vault', at: [21, -240], look: [50, 19, 8], prop: 'vaultBridge' },
];
async function frame(scene) {
  const deadline = performance.now() + 25000;
  while (!window.__game && performance.now() < deadline) await new Promise(requestAnimationFrame);
  const g = window.__game;
  g.newGame(); g.manual(true);
  const { game } = g.view;
  game.systems.time.setWeather('clear', true);
  g.setTime(.5); g.advance(.2);
  if (scene.name === 'sluice') game.systems.ruins.enter('pump-lower');
  g.teleport(...scene.at);
  if (scene.prop && !g.stand(scene.prop, 0, scene.at[0] - 1, scene.at[1] - 1)) throw Error(scene.prop);
  if (scene.name === 'ditch') {
    game.player.busy = false;
    for (let x = 8; x <= 17; x++) {
      g.teleport(x + .5, 22, -227.5);
      const hit = { x, y: 21, z: -229, nx: 0, ny: 1, nz: 0 };
      game.systems.actions.use({ hit, held: { id: 'spade', count: 1 }, button: 'secondary' });
    }
    g.advance(1);
    if (game.systems.machines.holes().filter(h => h.wet).length !== 10) throw Error(JSON.stringify({ holes: game.systems.machines.holes(), busy: game.player.busy, block: g.block(8,21,-229) }));
    g.teleport(...scene.at);
  }
  g.setCamera('free'); g.look(...scene.look);
  g.view.root.style.visibility = 'hidden';
  const beam = g.view.scene.getObjectByName('waypoint-beam');
  if (beam) beam.material.visible = false;
  await g.settle(); await g.frames(70);
  const { drawCalls, triangles } = g.counters();
  return { drawCalls, triangles, features: g.costs().features };
}
for (const quality of tiers.split(',')) for (const scene of scenes) {
  if (selection && !selection.split(',').includes(scene.name)) continue;
  const free = spawnSync('memory_pressure', { encoding: 'utf8' });
  if (Number(/free percentage: (\d+)/.exec(free.stdout)?.[1]) < 35) throw Error('Mac memory below 35%');
  const key = scene.name + '-' + quality;
  const r = spawnSync('bun', ['tools/shot.mjs', url + '/?hold=1&seed=41&quality=' + quality,
    out + '/' + key + '.png', '--w', '1024', '--h', '640', '--eval',
    '(' + frame.toString() + ')(' + JSON.stringify(scene) + ')'], { encoding: 'utf8', timeout: 60000 });
  if (r.status !== 0) throw Error(key + ': ' + r.stderr + r.stdout);
  const costs = JSON.parse(/^eval: (.*)$/m.exec(r.stdout)[1]);
  writeFileSync(out + '/' + key + '.json', JSON.stringify(costs, null, 2));
  console.log(key, costs.drawCalls, costs.triangles);
}
