// What every creature shares (section 3.3): how it moves over the board, how it hears a sound, and the one loop
// of seek, go, settle, give and rest, with startled and blocked cutting in. Each kind supplies its numbers and
// its needs as small tests on a tile.
import { STEP } from '../kernel.sim.ts';
import type { Land, Tile } from './board.sim.ts';
import { PEOPLE, SPEED, steps } from './numbers.sim.ts';
import { anyNear, routeTo } from './route.sim.ts';
import type { Actor, Mood, Run, Sound, Species } from './state.sim.ts';

export const NEVER = 1 << 28;

export function spawnActor(r: Run, kind: Species, at: number, fields: Partial<Actor> = {}): Actor {
  const p = r.g.point(at);
  const a: Actor = {
    id: r.s.nextId++,
    kind,
    x: p.x,
    z: p.z,
    at,
    mood: 'seek',
    t: 0,
    wait: 0,
    target: -1,
    path: [],
    since: NEVER,
    home: at,
    n: 0,
    m: 0,
    k: 0,
    dir: 0,
    marks: [],
    ...(kind === 'dax' || kind === 'hobb' || kind === 'wren' ? { fed: steps(PEOPLE.meal) } : {}),
    ...fields,
  };
  r.s.actors.push(a);
  return a;
}

export function setMood(a: Actor, mood: Mood, wait = 0) {
  a.mood = mood;
  a.t = 0;
  a.wait = wait;
}

/** Puts an actor on a tile, or takes it off the board with -1. */
export function place(r: Run, a: Actor, at: number) {
  a.at = at;
  if (at >= 0) {
    const p = r.g.point(at);
    a.x = p.x;
    a.z = p.z;
  }
  a.path = [];
}

/** Who walks where. Fliers and tunnellers have their own rules and never ask. */
export type Gait = 'shy' | 'wader';
/** A walker climbs 1 and steps down 1, never through a fence or part, and a shy one never into water. */
export function walkable(tiles: readonly Tile[], land: Land, gait: Gait, from: number, to: number) {
  const a = tiles[from],
    b = tiles[to];
  if (Math.abs(b.h - a.h) > 1) return false;
  if (b.part !== 'none' && b.part !== 'bridge' && b.part !== 'jobpost') return false;
  if (land.water[to] && b.part !== 'bridge' && gait === 'shy') return false;
  return true;
}

const isList = (o: { at: number; n: number } | readonly number[]): o is readonly number[] => Array.isArray(o);

/**
 * The route to the nearest tile that meets `goal`. `only` names where the goal can be, when the goal itself
 * limits it: the square `n` round a tile, or a list of tiles. When no tile there meets it, nothing is searched.
 */
export function routeFor(
  r: Run,
  a: Actor,
  gait: Gait,
  goal: (i: number) => boolean,
  only?: { at: number; n: number } | readonly number[],
) {
  if (a.at < 0) return null;
  if (only && !(isList(only) ? only.some((i) => goal(i)) : anyNear(r.g, only.at, only.n, goal))) return null;
  return routeTo(r.g, a.at, goal, (i, j) => walkable(r.s.tiles, r.land, gait, i, j));
}

/** Walks the actor along its path. 'blocked' when the next tile can no longer be entered. */
export function walk(r: Run, a: Actor, speed: number, gait: Gait): 'moving' | 'arrived' | 'blocked' {
  if (!a.path.length) return 'arrived';
  const next = a.path[0];
  if (!walkable(r.s.tiles, r.land, gait, a.at, next)) return 'blocked';
  const wading = r.land.water[next] && r.s.tiles[next].part !== 'bridge';
  const stride = speed * STEP * (wading ? SPEED.wade : 1);
  const p = r.g.point(next),
    dx = p.x - a.x,
    dz = p.z - a.z,
    d = Math.hypot(dx, dz);
  if (d <= stride) {
    a.x = p.x;
    a.z = p.z;
    a.at = next;
    a.path.shift();
    return a.path.length ? 'moving' : 'arrived';
  }
  a.x += (stride * dx) / d;
  a.z += (stride * dz) / d;
  // Stand on the tile it is mostly over, so needs and sounds read the right ground.
  if (d < 0.5) a.at = next;
  return 'moving';
}

export function makeSound(r: Run, at: number, radius: number, by: string) {
  r.s.sounds.push({ at, radius, by });
}
export const hears = (r: Run, a: Actor, s: Sound, reach = s.radius) => a.at >= 0 && r.g.within(a.at, s.at, reach);

/** The shared loop, driven by a kind's numbers and tests. */
export interface Loop {
  speed: number;
  gait: Gait;
  settle: number;
  rest: number;
  rethink: number;
  /** Finds a place to work and the path there, or null. */
  seek(r: Run, a: Actor): { goal: number; path: number[] } | null;
  /** The need still holds at the actor's work tile. */
  holds(r: Run, a: Actor): boolean;
  /** Gives a good; false when the spot is taken. */
  give(r: Run, a: Actor): boolean;
  /** When set and false, the actor waits on its spot instead of giving when it has settled or rested. */
  calm?(r: Run, a: Actor): boolean;
}

export function runLoop(r: Run, a: Actor, k: Loop) {
  a.t++;
  if (a.since < NEVER) a.since++;
  switch (a.mood) {
    case 'seek': {
      if (a.t !== 1 && a.t % k.rethink !== 0) return;
      const found = k.seek(r, a);
      if (!found) return;
      a.target = found.goal;
      a.path = found.path;
      setMood(a, a.path.length ? 'go' : 'settle');
      return;
    }
    case 'go': {
      if (!k.holds(r, a)) return lost(a);
      const w = walk(r, a, k.speed, k.gait);
      if (w === 'blocked') return lost(a);
      if (w === 'arrived') setMood(a, 'settle');
      return;
    }
    case 'settle':
      if (!k.holds(r, a)) return lost(a);
      if (a.t >= k.settle && (!k.calm || k.calm(r, a))) tryGive(r, a, k);
      return;
    case 'rest':
      if (!k.holds(r, a)) return lost(a);
      if (a.t >= k.rest && (!k.calm || k.calm(r, a))) tryGive(r, a, k);
      return;
    case 'blocked':
      if (!k.holds(r, a)) return lost(a);
      tryGive(r, a, k);
      return;
    case 'give':
      setMood(a, 'rest');
      return;
    case 'startled':
      if (a.t >= a.wait) setMood(a, 'seek');
      return;
  }
}
export function tryGive(r: Run, a: Actor, k: Loop) {
  if (k.give(r, a)) {
    a.since = 0;
    setMood(a, 'give');
  } else if (a.mood !== 'blocked') setMood(a, 'blocked');
}
function lost(a: Actor) {
  a.target = -1;
  a.path = [];
  setMood(a, 'seek');
}

export { steps };
