// The crops system looks only at what can change on a step (land.sim.ts `showChanged`): the busy tiles, the can's
// soil, and every tile when the board was worked out again. This plays the whole land with every farm at its third
// build, through rain, the can, dusk and a hand harvest, and checks that what `all()` and `soil()` show is what a
// look at every tile shows, step after step.
import { describe, expect, test } from 'bun:test';
import { landOf } from '../farms/index.sim.ts';
import { layTiledMeadows } from '../farms/tiled-land.sim.ts';
import type { Kernel } from '../kernel.sim.ts';
import { INSTALLS, newPlay, type Play } from '../play/harness.sim.ts';
import type { SimSystem } from '../api.sim.ts';
import { createCropLand, type CropLandSave } from './land.sim.ts';

type Row = { x: number; y: number; z: number; state?: { crop: string; stage: number; ripe: boolean; wet: number }; wet?: number };
const line = (r: Row) =>
  r.state ? `${r.x},${r.y},${r.z} ${r.state.crop} ${r.state.stage}${r.state.ripe ? ' ripe' : ''} wet ${r.state.wet.toFixed(2)}` : `${r.x},${r.y},${r.z} wet ${r.wet!.toFixed(2)}`;
const lines = (rows: readonly Row[]) => rows.map(line).sort();

/**
 * A new game whose crops system, right after each of its steps, can be held against a fresh look at every tile of
 * the board from its own save: what the crops system showed before it looked only at what can change. It is taken
 * then, not after the kernel's step, as the farms system steps the board after crops.
 */
function playWithLook(): { p: Play; look: { want: (() => void) | null } } {
  const look: { want: (() => void) | null } = { want: null };
  const entry = (INSTALLS as unknown as [string, (k: Kernel) => void][]).find((e) => e[0] === 'crops')!;
  const install = entry[1];
  entry[1] = (kernel) =>
    install({
      ...kernel,
      game: kernel.game,
      add(name, api, system: SimSystem) {
        kernel.add(name, api, {
          step(dt) {
            system.step!(dt);
            look.want?.();
          },
          save: () => system.save!(),
          load: (data) => system.load!(data),
        });
      },
    } as Kernel);
  try {
    return { p: newPlay({ seed: 21, remember: 50 }), look };
  } finally {
    entry[1] = install;
  }
}

function fullLook(p: Play, save: CropLandSave) {
  const fresh = createCropLand(p.game);
  fresh.load(save);
  // A first step on a board it has not seen looks at every tile. No time passes.
  fresh.step(0, false);
  return { crops: lines(fresh.shown()), soil: lines(fresh.shownSoil()) };
}

/** `check` holds the crops system against a fresh look on the next step; `play` steps and checks every `every`. */
function checker(p: Play, look: { want: (() => void) | null }) {
  const count = { n: 0 };
  const check = (when: string) => {
    look.want = () => {
      look.want = null;
      const save = (p.kernel.save().systems.crops as { land: CropLandSave }).land;
      const has = { crops: lines(p.sys.crops.all()), soil: lines(p.sys.crops.soil!()) };
      expect({ when, ...has }).toEqual({ when, ...fullLook(p, save) });
      count.n++;
    };
    p.advance(0.05);
    expect(look.want === null).toBe(true);
  };
  const play = (steps: number, every: number, when: string) => {
    for (let s = 1; s <= steps; s++) {
      if (s % every === 0) check(`${when}, step ${s}`);
      else p.advance(0.05);
    }
  };
  return { check, play, checks: () => count.n };
}

describe('the crops on a full land', () => {
  test('a step that looks at the busy tiles shows what a look at every tile shows', () => {
    const { p, look } = playWithLook();
    p.sys.time.setWeather('clear', true);
    // Mid-afternoon, so the play crosses dusk.
    p.sys.time.setTimeOfDay(0.62);
    p.teleport({ x: -30.5, z: -232.5 });
    p.advance(0.1);
    const b = landOf(p.game)?.board();
    if (!b) throw new Error('no board');
    layTiledMeadows(b);
    p.advance(0.1);
    const derivedAt = b.run.land.derived;

    const { check, play, checks } = checker(p, look);

    check('laid');
    expect(p.sys.crops.all().length).toBeGreaterThan(20);
    play(400, 7, 'clear');
    // Rain wets every open soil tile for 180 s, and the can's water runs down step by step.
    p.sys.time.setWeather('rain', true);
    play(60, 3, 'rain');
    p.sys.time.setWeather('clear', true);
    play(200, 9, 'after the rain');
    // The rain's water runs out 180 s after it stopped: watch it go.
    p.advance(170);
    play(300, 5, 'the rain water running out');
    // A hand harvest of whatever is ripe changes the board by hand.
    const ripe = p.sys.crops.all().find((c) => c.state.ripe);
    if (ripe) {
      p.teleport({ x: ripe.x + 0.5, z: ripe.z + 2.5 });
      p.sys.crops.harvest(ripe.x, ripe.y, ripe.z);
      play(40, 1, 'after a harvest');
    }
    play(600, 13, 'into the night');

    // It did skip the whole-board look on most steps: the board was worked out on a few only.
    expect(b.run.land.derived - derivedAt).toBeLessThan(200);
    expect(checks()).toBeGreaterThan(150);
  }, 120_000);

  test('on the homestead: tilled soil, the can, the rain and the soil they leave wet', () => {
    const { p, look } = playWithLook();
    const { check, play, checks } = checker(p, look);
    const G = 21;
    p.sys.time.setWeather('clear', true);
    p.sys.time.setTimeOfDay(0.3);
    p.teleport({ x: 14.5, z: -222.5 });
    p.sys.inventory.add('wheat_seeds', 10);
    p.advance(0.5);
    for (let x = 10; x <= 15; x++) expect(p.sys.crops.till(x, G, -226)).toBe(true);
    for (const x of [10, 12, 14]) expect(p.sys.crops.plant(x, G, -226, 'wheat_seeds')).toBe(true);
    check('sown');
    // The can on the first three: bare soil and crops wet for 180 s.
    expect(p.sys.crops.water(11, G, -226)).toBe(true);
    check('watered');
    expect(p.sys.crops.soil!().filter((s) => s.wet > 0).length).toBeGreaterThanOrEqual(3);
    play(200, 10, 'the can');
    p.sys.time.setWeather('rain', true);
    play(40, 4, 'rain');
    p.sys.time.setWeather('clear', true);
    // Both waters run out, the can's first: watch them go.
    p.advance(150);
    play(700, 1, 'drying');
    expect(p.sys.crops.soil!().filter((s) => s.wet > 0).length).toBe(0);
    // A block set on the soil, as build mode does, and one broken.
    p.game.world.setBlock(15, G, -226, 0);
    p.game.events.emit('block.broken', { x: 15, y: G, z: -226, id: 0 } as never);
    play(30, 3, 'broken');
    expect(checks()).toBeGreaterThan(100);
  }, 120_000);
});
