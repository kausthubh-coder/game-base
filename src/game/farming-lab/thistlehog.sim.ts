// The Thistlehog (section 3.4): it grazes the nearest grown thistle, which grows 3 loose quills on it, up to 6.
// Walking within 1 of a post it stops and scratches one off at the post's foot, once a post a pass. At a
// sound it bolts straight away, shedding a quill at every post it brushes, then stands winded.
import { routeFor, setMood, walk } from './actors.sim.ts';
import { SIZE, inside, point, cell, within, type Land, type Tile } from './board.sim.ts';
import { cutWheat, ripe } from './crops.sim.ts';
import { give, spotFree } from './goods.sim.ts';
import { SPEED, TASTE, THISTLEHOG, steps } from './numbers.sim.ts';
import type { Actor, Run } from './state.sim.ts';

/** A post within reach of the tile. Asked of the untouched land too, for `earned`. */
export const postNear = (tiles: readonly Tile[], _land: Land, i: number, used: readonly number[] = []) => {
  for (let j = 0; j < SIZE; j++)
    if (tiles[j].part === 'post' && within(i, j, THISTLEHOG.postReach) && !used.includes(j)) return j;
  return -1;
};
const grown = (r: Run, i: number) => r.s.tiles[i].plant === 'thistle' && r.s.tiles[i].stage === 1;

/** A heavy creature knocks ripe wheat out as goods where it treads. */
export function thresh(r: Run, i: number, by: Actor['kind']) {
  if (!ripe(r.s.tiles[i]) || !spotFree(r, i)) return;
  const cut = cutWheat(r, i);
  give(r, i, 'wheat', cut.count, 'wheat', cut.earned);
  void by;
}

function shed(r: Run, a: Actor, post: number) {
  a.marks.push(post);
  if (a.n <= 0) return false;
  const earned = postNear(r.pristine.tiles, r.land, a.at) < 0;
  if (!give(r, a.at, 'quill', 1, 'thistlehog', earned)) return false;
  a.n--;
  return true;
}

const scratchTime = () => steps(THISTLEHOG.scratch);

/** Beside a post it has not used this pass, with a quill to give and room at its feet, it stops to scratch. */
function scratchHere(r: Run, a: Actor) {
  if (a.n <= 0) return false;
  for (let post = postNear(r.s.tiles, r.land, a.at, a.marks); post >= 0; post = postNear(r.s.tiles, r.land, a.at, a.marks)) {
    if (spotFree(r, a.at)) {
      // The quill falls as it starts to scratch, so it has rolled off by the time the next post's turn comes.
      shed(r, a, post);
      setMood(a, 'give', scratchTime());
      return true;
    }
    a.marks.push(post);
  }
  return false;
}

export function stepThistlehog(r: Run, a: Actor) {
  a.t++;
  // A sound sends it bolting straight away from it.
  if (a.mood !== 'startled' || a.wait === 0)
    for (const s of r.heard) {
      if (!within(a.at, s.at, s.radius)) continue;
      const from = point(s.at),
        p = point(a.at);
      const dx = p.x - from.x,
        dz = p.z - from.z;
      a.dir = Math.abs(dx) >= Math.abs(dz) ? (dx >= 0 ? 0 : 2) : dz >= 0 ? 1 : 3;
      a.m = 0;
      a.marks = [];
      a.path = [];
      setMood(a, 'startled', 0);
      a.wait = 0;
      break;
    }
  switch (a.mood) {
    case 'startled': {
      if (a.wait > 0) {
        if (a.t >= a.wait) setMood(a, 'seek');
        return;
      }
      // Bolting: one tile every 1/6 s, up to 10 tiles, until something stops it.
      if (a.t % Math.max(1, steps(1 / SPEED.bolt)) !== 0) return;
      const p = point(a.at),
        x = p.x + [1, 0, -1, 0][a.dir],
        z = p.z + [0, 1, 0, -1][a.dir];
      const next = inside(x, z) ? cell(x, z) : -1;
      const t = next >= 0 ? r.s.tiles[next] : null;
      const blocked =
        !t || (t.part !== 'none' && t.part !== 'bridge' && t.part !== 'jobpost') || t.h - r.s.tiles[a.at].h > 1;
      if (blocked || a.m >= THISTLEHOG.bolt) {
        setMood(a, 'startled', steps(THISTLEHOG.winded));
        return;
      }
      a.at = next;
      a.x = x;
      a.z = z;
      a.m++;
      thresh(r, next, 'thistlehog');
      if (TASTE.soundStartles)
        for (let post = postNear(r.s.tiles, r.land, next, a.marks); post >= 0; post = postNear(r.s.tiles, r.land, next, a.marks))
          shed(r, a, post);
      return;
    }
    case 'seek': {
      if (a.t % 10 !== 1) return;
      const found = routeFor(r, a, 'wader', (i) => grown(r, i) && within(a.at, i, THISTLEHOG.grazeRange));
      if (!found) return;
      a.target = found.goal;
      a.path = found.path;
      setMood(a, a.path.length ? 'go' : 'settle');
      return;
    }
    case 'go': {
      if (!grown(r, a.target)) return setMood(a, 'seek');
      const before = a.at;
      const w = walk(r, a, SPEED.thistlehog, 'wader');
      if (w === 'blocked') return setMood(a, 'seek');
      if (a.at !== before && scratchHere(r, a)) return;
      if (w === 'arrived') setMood(a, 'settle');
      return;
    }
    case 'give':
      // Scratching; another unused post here is next.
      if (a.t < a.wait) return;
      if (scratchHere(r, a)) return;
      setMood(a, a.path.length ? 'go' : 'settle');
      return;
    case 'settle':
      if (!grown(r, a.target)) return setMood(a, 'seek');
      if (a.t < steps(THISTLEHOG.eat)) return;
      Object.assign(r.s.tiles[a.target], { stage: 0, grow: 0 });
      a.n = Math.min(THISTLEHOG.maxQuills, a.n + THISTLEHOG.quillsPerThistle);
      a.marks = [];
      r.s.clocks.thistlesEaten = (r.s.clocks.thistlesEaten ?? 0) + 1;
      setMood(a, 'seek');
      return;
    default:
      setMood(a, 'seek');
  }
}
