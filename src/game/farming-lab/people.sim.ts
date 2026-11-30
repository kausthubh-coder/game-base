// People as workers (section 3.6). A person works from the post the player sets, one job at a time, walking
// real paths at 2.5 tiles a second, wading at half that, at half speed again when they have not eaten today.
import { routeFor, setMood, walk } from './actors.sim.ts';
import { within } from './board.sim.ts';
import { PEOPLE, SPEED, steps } from './numbers.sim.ts';
import type { Actor, Run } from './state.sim.ts';

const sowTime = steps(PEOPLE.sowTime);

export const personSpeed = (a: Actor, base = SPEED.person) =>
  base * ((a.fed ?? 0) > 0 ? 1 : PEOPLE.hungrySpeed);

/** Bare soil, a dry furrow, or stubble, damp, within reach of the post. Never a furrow under water. */
export function sowable(r: Run, post: number, i: number) {
  const t = r.s.tiles[i];
  if (!within(post, i, PEOPLE.sowReach) || r.land.water[i] || !r.land.damp[i] || t.part !== 'none') return false;
  if (t.surface !== 'soil' && t.surface !== 'ditch') return false;
  return t.plant === 'none' || (t.plant === 'wheat' && !t.sown && t.stage < 3);
}

function sow(r: Run, a: Actor) {
  const post = a.post ?? a.home;
  switch (a.mood) {
    case 'seek': {
      if (a.t++ % 10 !== 0) return;
      const found = routeFor(r, a, 'wader', (i) => sowable(r, post, i));
      if (!found) return;
      a.target = found.goal;
      a.path = found.path;
      setMood(a, a.path.length ? 'go' : 'settle');
      return;
    }
    case 'go': {
      if (!sowable(r, post, a.target)) return setMood(a, 'seek');
      const w = walk(r, a, personSpeed(a), 'wader');
      if (w === 'blocked') setMood(a, 'seek');
      else if (w === 'arrived') setMood(a, 'settle');
      return;
    }
    case 'settle':
      if (!sowable(r, post, a.target)) return setMood(a, 'seek');
      if (++a.t < sowTime / ((a.fed ?? 0) > 0 ? 1 : PEOPLE.hungrySpeed)) return;
      Object.assign(r.s.tiles[a.target], { plant: 'wheat', stage: 0, grow: 0, sown: true });
      if (r.s.tiles[a.target].soil === 'stubble') r.s.tiles[a.target].soil = 'plain';
      if (r.s.tiles[a.target].surface === 'grass') r.s.tiles[a.target].surface = 'soil';
      setMood(a, 'seek');
      return;
    default:
      setMood(a, 'seek');
  }
}

export function stepPerson(r: Run, a: Actor) {
  if (a.fed !== undefined && a.fed > 0) a.fed--;
  if (a.job === 'sow') sow(r, a);
}

