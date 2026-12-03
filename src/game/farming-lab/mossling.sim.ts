// The Mossling (section 3.4): it walks to the nearest free moss stone, settles, sheds, rests, and sheds again.
// A stone is free when no good lies on it and no other Mossling works on it or the eight tiles round it.
import { NEVER, place, routeFor, runLoop, setMood, spawnActor, type Loop } from './actors.sim.ts';
import { hasMoss, mossCan, type Land, type Tile } from './board.sim.ts';
import { give, spotFree } from './goods.sim.ts';
import { MOSSLING, SPEED, TASTE, steps } from './numbers.sim.ts';
import type { Actor, Run } from './state.sim.ts';

/** A stone where moss grows now, or still lies. */
export const mosslingNeed = (tiles: readonly Tile[], land: Land, i: number) =>
  tiles[i].surface === 'stone' && (mossCan(tiles, land, i) || hasMoss(tiles[i]));

const claimed = (r: Run, self: Actor, i: number) =>
  r.s.actors.some(
    (o) =>
      o !== self &&
      o.kind === 'mossling' &&
      o.at >= 0 &&
      o.target >= 0 &&
      o.mood !== 'seek' &&
      o.mood !== 'startled' &&
      r.g.within(o.target, i, 1),
  );
const free = (r: Run, self: Actor | null, i: number) =>
  mosslingNeed(r.s.tiles, r.land, i) && spotFree(r, i) && !claimed(r, self as Actor, i);

const loop: Loop = {
  speed: SPEED.mossling,
  gait: 'shy',
  get settle() {
    return steps(MOSSLING.settle);
  },
  get rest() {
    return steps(MOSSLING.rest);
  },
  get rethink() {
    return steps(MOSSLING.rethink);
  },
  // Only stone can be free, and every stone is busy.
  seek: (r, a) => routeFor(r, a, 'shy', (i) => free(r, a, i), r.land.busy),
  holds: (r, a) => a.target >= 0 && mosslingNeed(r.s.tiles, r.land, a.target),
  give: (r, a) =>
    give(r, a.target, 'moss_fiber', 1, 'mossling', !mossCan(r.pristine.tiles, pristineLand(r), a.target)) !==
    null,
  // A Mossling that hears a beat sheds on the beat: it sheds calmly only after a quiet spell.
  calm: (r, a) => heardAgo(r, a) >= quiet(),
};
/** Steps since this Mossling last heard a sound. `m` keeps the tick it heard one at, 0 for never. */
export const heardAgo = (r: Run, a: Actor) => (a.m ? r.s.tick - a.m : NEVER);
export const pristineLand = (r: Run) => (r.land.night ? r.pristine.night : r.pristine.day);

// Read when used, so a tuning run can change them.
const away = () => steps(MOSSLING.pond),
  rested = () => steps(MOSSLING.restedForSound),
  arriveEvery = () => steps(MOSSLING.arriveEvery),
  quiet = () => steps(MOSSLING.quiet);

export function stepMossling(r: Run, a: Actor) {
  if (a.at < 0) {
    // Away at the pond: back at the wood's edge when the time is up.
    if (++a.t >= a.wait) {
      const home = r.s.spawns.mossling ?? a.home;
      place(r, a, home);
      a.target = -1;
      setMood(a, 'seek');
    }
    return;
  }
  for (const sound of r.heard) {
    if (!r.g.within(a.at, sound.at, sound.radius)) continue;
    a.m = r.s.tick;
    const onStone = a.mood === 'settle' || a.mood === 'rest' || a.mood === 'blocked' || a.mood === 'give';
    if (!onStone) continue;
    if (TASTE.soundStartles && a.since >= rested()) {
      // A rested Mossling sheds at once and starts its rest again.
      if (loop.give(r, a)) {
        a.since = 0;
        setMood(a, 'give');
      } else setMood(a, 'blocked');
    } else {
      // An unrested one runs off to the pond.
      a.target = -1;
      place(r, a, -1);
      setMood(a, 'startled', away());
    }
    break;
  }
  if (a.at >= 0) runLoop(r, a, loop);
}

/** One Mossling arrives at the wood's edge every 10 s while a stone is free, up to 6 in the meadow. */
export function mosslingArrivals(r: Run) {
  const source = r.s.spawns.mossling;
  if (source === undefined) return;
  const left = (r.s.clocks.mossling ?? 0) - 1;
  r.s.clocks.mossling = Math.max(0, left);
  if (left > 0) return;
  const count = r.s.actors.filter((a) => a.kind === 'mossling').length;
  if (count >= MOSSLING.inMeadow) return;
  // Free and not about to be taken by a Mossling already looking.
  const seekers = r.s.actors.filter((a) => a.kind === 'mossling' && (a.mood === 'seek' || a.at < 0)).length;
  let freeStones = 0;
  for (const i of r.land.busy) {
    if (freeStones > seekers) break;
    if (free(r, null, i)) freeStones++;
  }
  if (freeStones <= seekers) return;
  spawnActor(r, 'mossling', source, { since: NEVER });
  r.s.clocks.mossling = arriveEvery();
}
