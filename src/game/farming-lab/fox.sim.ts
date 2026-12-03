// The fox (section 3.4): from its den it walks to the nearest hedge in ripe berries within 8, eats, walks home
// and digs a seed packet up at the den's mouth, carrot and sunroot in turn. It will not dig while a packet lies
// there. A sound within 3 sends it into the den for 6 s. Fences stop it, and it will not wade.
import { place, routeFor, setMood, walk } from './actors.sim.ts';
import type { Land, Tile } from './board.sim.ts';
import { give } from './goods.sim.ts';
import { FOX, SPEED, steps } from './numbers.sim.ts';
import type { Actor, Run } from './state.sim.ts';

const ripeHedge = (r: Run, i: number) => r.s.tiles[i].plant === 'hedge' && r.s.tiles[i].stage === 1;
/** A hedge that can fruit within reach of the den. Asked of the untouched land too, for `earned`. */
export const hedgeNear = (tiles: readonly Tile[], land: Land, den: number) => {
  let near = false;
  land.grid.square(den, FOX.range, (i) => {
    if (tiles[i].plant === 'hedge' && land.damp[i]) near = true;
  });
  return near;
};

export function stepFox(r: Run, a: Actor) {
  a.t++;
  const den = a.home,
    mouth = r.g.toward(den, r.s.tiles[den].face);
  for (const s of r.heard)
    if (r.g.within(a.at, s.at, FOX.soundReach) && a.mood !== 'startled') {
      a.path = [];
      place(r, a, mouth);
      setMood(a, 'startled', steps(FOX.hide));
      break;
    }
  switch (a.mood) {
    case 'startled':
      if (a.t >= a.wait) setMood(a, 'seek');
      return;
    case 'seek': {
      if (a.t % 10 !== 1) return;
      const found = routeFor(r, a, 'shy', (i) => ripeHedge(r, i) && r.g.within(i, den, FOX.range), { at: den, n: FOX.range });
      if (!found) return;
      a.target = found.goal;
      a.path = found.path;
      a.n = 0;
      setMood(a, a.path.length ? 'go' : 'settle');
      return;
    }
    case 'go': {
      // Out to the hedge (n = 0), or home with a full belly (n = 1).
      if (!a.n && !ripeHedge(r, a.target)) return setMood(a, 'seek');
      const w = walk(r, a, SPEED.fox, 'shy');
      if (w === 'blocked') return setMood(a, 'seek');
      if (w === 'arrived') setMood(a, a.n ? 'give' : 'settle');
      return;
    }
    case 'settle': {
      if (!ripeHedge(r, a.target)) return setMood(a, 'seek');
      if (a.t < steps(FOX.eat)) return;
      Object.assign(r.s.tiles[a.target], { stage: 0, grow: 0 });
      a.n = 1;
      const home = routeFor(r, a, 'shy', (i) => i === mouth);
      if (!home) return setMood(a, 'seek');
      a.path = home.path;
      a.target = mouth;
      setMood(a, a.path.length ? 'go' : 'give');
      return;
    }
    case 'give':
    case 'blocked': {
      if (a.t < steps(FOX.dig)) return;
      const item = a.m % 2 ? 'sunroot_seeds' : 'carrot_seeds';
      const earned = !hedgeNear(r.pristine.tiles, r.land.night ? r.pristine.night : r.pristine.day, den);
      if (!give(r, mouth, item, 1, 'fox', earned)) {
        if (a.mood !== 'blocked') setMood(a, 'blocked');
        return;
      }
      a.m++;
      a.n = 0;
      setMood(a, 'seek');
      return;
    }
    default:
      setMood(a, 'seek');
  }
}
