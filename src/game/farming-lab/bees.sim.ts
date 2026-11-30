// Bees (section 3.4). A bee box with 3 or more flowers in nectar within 4 gets 2 bees. Each flies box, flower,
// box; every third load fills a comb, which drops in front of the box as honey with its wax. A visited flower
// refills in 8 s and speeds the crop or hedge beside it. By night, or for 4 s after a sound within 3, bees stay
// in. Boxes within 3 of each other share their flowers simply by visiting the same ones.
import { setMood, spawnActor } from './actors.sim.ts';
import { STEP } from '../kernel.sim.ts';
import { SIZE, point, toward, within, type Land, type Tile } from './board.sim.ts';
import { inNectar, visitFlower } from './crops.sim.ts';
import { give } from './goods.sim.ts';
import { BEE, SPEED, steps } from './numbers.sim.ts';
import type { Actor, Run } from './state.sim.ts';

const flowersFor = (tiles: readonly Tile[], box: number) => {
  let n = 0;
  for (let i = 0; i < SIZE; i++)
    if ((tiles[i].plant === 'flower' || tiles[i].plant === 'thistle') && tiles[i].stage === 1 && within(i, box, BEE.flowerRange)) n++;
  return n;
};
/** A box with flowers enough to keep bees. Asked of the untouched land too, for `earned`. */
export const boxKept = (tiles: readonly Tile[], _land: Land, box: number) =>
  tiles[box].part === 'beebox' && flowersFor(tiles, box) >= BEE.flowersNeeded;

/** Flies straight toward a tile at bee speed; true on arrival. */
function fly(a: Actor, to: number) {
  const p = point(to),
    dx = p.x - a.x,
    dz = p.z - a.z,
    d = Math.hypot(dx, dz),
    stride = SPEED.flier * STEP;
  if (d <= stride) {
    a.x = p.x;
    a.z = p.z;
    a.at = to;
    return true;
  }
  a.x += (stride * dx) / d;
  a.z += (stride * dz) / d;
  return false;
}

export function stepBee(r: Run, a: Actor) {
  a.t++;
  const box = a.home,
    t = r.s.tiles[box];
  if (t.part !== 'beebox') {
    a.at = -1;
    return;
  }
  for (const s of r.heard)
    if (within(box, s.at, BEE.soundReach)) {
      a.x = point(box).x;
      a.z = point(box).z;
      a.at = box;
      setMood(a, 'startled', steps(BEE.stayIn));
      break;
    }
  if (r.land.night || a.mood === 'startled') {
    if (a.mood === 'startled' && a.t < a.wait) return;
    if (r.land.night) {
      a.at = box;
      if (a.mood !== 'rest') setMood(a, 'rest');
      return;
    }
    setMood(a, 'seek');
  }
  switch (a.mood) {
    case 'rest':
    case 'blocked':
      // In the box: a full comb drops in front of it first, if there is room.
      if (t.grow >= BEE.loadsPerComb) {
        const front = toward(box, t.face);
        const earned = !boxKept(r.pristine.tiles, r.land, box);
        if (front < 0 || !give(r, front, 'honey', 1, 'bee', earned, 'wax')) {
          if (a.mood !== 'blocked') setMood(a, 'blocked');
          return;
        }
        t.grow -= BEE.loadsPerComb;
      }
      setMood(a, 'seek');
      return;
    case 'seek': {
      if (a.t % 4 !== 1 || !boxKept(r.s.tiles, r.land, box)) return;
      // The nearest flower in nectar that no other bee is flying to.
      const b = point(box);
      const far = (i: number) => Math.abs(point(i).x - b.x) + Math.abs(point(i).z - b.z);
      let best = -1;
      for (let i = 0; i < SIZE; i++) {
        if (!inNectar(r.s.tiles[i]) || !within(i, box, BEE.flowerRange)) continue;
        if (r.s.actors.some((o) => o !== a && o.kind === 'bee' && o.target === i && (o.mood === 'go' || o.mood === 'settle'))) continue;
        if (best < 0 || far(i) < far(best)) best = i;
      }
      if (best < 0) return;
      a.target = best;
      setMood(a, 'go');
      return;
    }
    case 'go':
      if (!inNectar(r.s.tiles[a.target])) return setMood(a, 'give');
      if (fly(a, a.target)) setMood(a, 'settle');
      return;
    case 'settle':
      if (a.t < steps(BEE.atFlower)) return;
      if (inNectar(r.s.tiles[a.target])) {
        visitFlower(r, a.target);
        a.n = 1;
      }
      setMood(a, 'give');
      return;
    case 'give':
      // Home, with a load or without: every third load in the box fills a comb.
      if (!fly(a, box)) return;
      if (a.n) {
        t.grow++;
        a.n = 0;
      }
      setMood(a, 'rest');
      return;
    default:
      setMood(a, 'seek');
  }
}

/** Two bees move into a box that has flowers enough. */
export function beeArrivals(r: Run) {
  if (r.s.tick % 20 !== 0) return;
  for (let i = 0; i < SIZE; i++) {
    if (r.s.tiles[i].part !== 'beebox' || !boxKept(r.s.tiles, r.land, i)) continue;
    if (r.s.actors.some((a) => a.kind === 'bee' && a.home === i)) continue;
    for (let k = 0; k < BEE.perBox; k++) spawnActor(r, 'bee', i, { home: i });
  }
}
