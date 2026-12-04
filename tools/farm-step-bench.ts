// The step cost of the farm's rules on a full land: the homestead's 128 by 48 board with 32 lab meadows laid on
// it, 8 across and 4 down, each at its third build with its cast, so every farm's rule has work (as
// src/game/farming-lab/size.test.ts lays them). It plays the real game's kernel with every system and times the
// steps of crops, farms and settlement, and the whole kernel step, per step of 0.05 s.
//
//   bun tools/farm-step-bench.ts [--steps 2000] [--rounds 5] [--rain]
//
// Prints one line a round and the median of the rounds. Same script before and after a change.
import { landOf } from '../src/game/farms/index.sim.ts';
import { layTiledMeadows } from '../src/game/farms/tiled-land.sim.ts';
import type { SimSystem } from '../src/game/api.sim.ts';
import type { Kernel } from '../src/game/kernel.sim.ts';
import { INSTALLS, newPlay } from '../src/game/play/harness.sim.ts';

const arg = (name: string, d: number) => {
  const k = process.argv.indexOf(name);
  return k >= 0 ? Number(process.argv[k + 1]) : d;
};
const STEPS = arg('--steps', 2000);
const ROUNDS = arg('--rounds', 5);
const RAIN = process.argv.includes('--rain');
const TIMED = ['crops', 'farms', 'settlement'];

// Time each named system's step: wrap the install so the kernel gets a timed copy of the system.
const spent = new Map<string, number>(TIMED.map((n) => [n, 0]));
const installs = INSTALLS as unknown as [string, (k: Kernel) => void][];
for (const entry of installs) {
  if (!TIMED.includes(entry[0])) continue;
  const original = entry[1];
  entry[1] = (kernel) =>
    original({
      ...kernel,
      game: kernel.game,
      add(name, api, system: SimSystem) {
        const step = system.step?.bind(system);
        const timed: SimSystem = Object.create(system);
        if (step)
          timed.step = (dt: number) => {
            const t = performance.now();
            step(dt);
            spent.set(name, (spent.get(name) ?? 0) + performance.now() - t);
          };
        timed.save = system.save?.bind(system);
        timed.load = system.load?.bind(system);
        kernel.add(name, api, timed);
      },
    } as Kernel);
}

const p = newPlay({ seed: 21 });
p.game.clock.timeOfDay = 0.3;
p.teleport({ x: -30.5, z: -232.5 });
p.advance(0.1);
const b = landOf(p.game)?.board();
if (!b) throw new Error('no land');

// Lay the 32 meadows at their third build, with their casts, onto the land's board.
layTiledMeadows(b);
if (RAIN) p.game.ambient.rain = 1;

const count = (pred: (t: (typeof b.run.s.tiles)[number]) => boolean) => b.run.s.tiles.filter(pred).length;
console.log(
  `land ${b.run.g.width} x ${b.run.g.depth}: ${count((t) => t.plant !== 'none')} plants, ${count((t) => t.surface === 'soil')} soil, ` +
    `${b.run.s.actors.length} creatures, ${b.run.land.busy.length} busy tiles${RAIN ? ', raining' : ''}`,
);

// Warm up, then rounds.
p.advance(10);
const keep = RAIN ? () => (p.game.ambient.rain = 1) : () => {};
const rows: Record<string, number>[] = [];
for (let r = 0; r < ROUNDS; r++) {
  for (const n of TIMED) spent.set(n, 0);
  let total = 0;
  for (let s = 0; s < STEPS; s++) {
    keep();
    const t = performance.now();
    p.kernel.step();
    total += performance.now() - t;
  }
  const row: Record<string, number> = { kernel: (total / STEPS) * 1000 };
  for (const n of TIMED) row[n] = ((spent.get(n) ?? 0) / STEPS) * 1000;
  rows.push(row);
  console.log(`round ${r + 1}: ` + Object.entries(row).map(([k, v]) => `${k} ${v.toFixed(1)} µs`).join(', '));
}
const median = (xs: number[]) => xs.slice().sort((a, c) => a - c)[Math.floor(xs.length / 2)];
const shown = b.run.s.tiles.filter((t) => t.plant !== 'none').length;
console.log(
  `median of ${ROUNDS} rounds of ${STEPS} steps, µs a step: ` +
    ['kernel', ...TIMED]
      .map((k) => `${k} ${median(rows.map((r) => r[k])).toFixed(1)} (${Math.min(...rows.map((r) => r[k])).toFixed(1)}-${Math.max(...rows.map((r) => r[k])).toFixed(1)})`)
      .join(', '),
);
console.log(`crops shows ${p.sys.crops.all().length} crops of ${shown} plants; ${b.run.s.actors.length} creatures; ${b.run.s.goods.length} loose goods`);
const d0 = (b.run.land as { derived?: number }).derived;
if (d0 !== undefined) {
  p.advance(STEPS / 20);
  console.log(`the board was worked out ${(b.run.land as { derived: number }).derived - d0} times in ${STEPS} steps`);
}
