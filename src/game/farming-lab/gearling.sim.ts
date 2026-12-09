// The Gearling (section 3.4): it hears a turning waterwheel within 12 and rolls for it in straight lines,
// climbing 1 like a walker and turning at a fence or wall. It arrives wound; rolling 6 tiles winds it again.
// A wound Gearling that drops onto stone, or runs into a stone face after 3 tiles straight, strikes: a gear
// spring jumps out and the strike is a sound. Flowing water carries it to the first still tile, where it climbs
// out. If it reaches the wheel it jams it until it is shoved or carried off.
import { makeSound, setMood, spawnActor } from './actors.sim.ts';
import type { Grid } from './board.sim.ts';
import { give } from './goods.sim.ts';
import { GEARLING, SOUND, SPEED, WATER, steps } from './numbers.sim.ts';
import { wheelTurns } from './parts.sim.ts';
import type { Actor, Run } from './state.sim.ts';

const rollStep = () => Math.max(1, steps(1 / SPEED.gearling)),
  floatStep = () => Math.max(1, steps(1 / WATER.floatSpeed));

function nearestWheel(r: Run, from: number) {
  const { apart } = r.g;
  let best = -1;
  r.g.square(from, GEARLING.hearWheel, (i) => {
    if (r.s.tiles[i].part === 'wheel' && wheelTurns(r, i) && (best < 0 || apart(i, from) < apart(best, from))) best = i;
  });
  return best;
}

/** What rolling from `from` one tile in direction `d` meets. */
function ahead(r: Run, from: number, d: number, wheel: number) {
  const j = r.g.toward(from, d);
  if (j < 0) return 'wall';
  if (j === wheel) return 'wheel';
  const a = r.s.tiles[from],
    b = r.s.tiles[j];
  if (b.part !== 'none' && b.part !== 'bridge' && b.part !== 'jobpost') return 'wall';
  if (b.surface === 'stone' && b.h > a.h) return 'face';
  if (b.h - a.h > 1) return 'wall';
  if (r.land.water[j] && b.part !== 'bridge') return r.land.flow[j] >= 0 ? 'water' : 'wall';
  return 'open';
}

/** The directions that bring it nearer the wheel, the longer way first. */
function wanted(g: Grid, from: number, wheel: number) {
  const p = g.point(from),
    w = g.point(wheel);
  const dx = w.x - p.x,
    dz = w.z - p.z;
  const xd = dx > 0 ? 0 : 2,
    zd = dz > 0 ? 1 : 3;
  const out: number[] = [];
  if (Math.abs(dx) >= Math.abs(dz)) {
    if (dx) out.push(xd);
    if (dz) out.push(zd);
  } else {
    if (dz) out.push(zd);
    if (dx) out.push(xd);
  }
  return out;
}

function strike(r: Run, a: Actor, at: number, stone: number) {
  a.n = 0;
  a.m = 0;
  makeSound(r, at, SOUND.strike, 'strike');
  give(r, at, 'gear_spring', 1, 'gearling', r.pristine.tiles[stone].surface !== 'stone');
}

function roll(r: Run, a: Actor, to: number) {
  const from = a.at;
  a.at = to;
  const p = r.g.point(to);
  a.x = p.x;
  a.z = p.z;
  a.k++;
  if (++a.m >= GEARLING.windAfter) a.n = 1;
  const t = r.s.tiles[to];
  if (r.land.water[to] && t.part !== 'bridge') {
    // Water ends the roll: only six tiles rolled in one go wind it (check 8, a short lap).
    setMood(a, 'startled');
    a.k = 0;
    if (!a.n) a.m = 0;
    return;
  }
  if (t.h < r.s.tiles[from].h && t.surface === 'stone' && a.n) strike(r, a, to, to);
}

export function stepGearling(r: Run, a: Actor) {
  a.t++;
  if (a.at < 0) return;
  const here = r.s.tiles[a.at];
  if (r.land.water[a.at] && here.part !== 'bridge' && here.part !== 'wheel' && a.mood !== 'startled') setMood(a, 'startled');
  if (a.mood === 'blocked') {
    // Jammed in the wheel until shoved off it.
    if (r.s.tiles[a.at].part !== 'wheel') setMood(a, 'startled');
    return;
  }
  if (a.mood === 'startled') {
    // Carried by flowing water to the first still tile, where it climbs out on the side nearest the wheel.
    if (a.t % floatStep() !== 0) return;
    const f = r.land.flow[a.at];
    if (r.land.water[a.at] && f >= 0) {
      if (r.s.tiles[f].part === 'wheel') {
        a.at = f;
        a.target = f;
        setMood(a, 'blocked');
        return;
      }
      a.at = f;
      const p = r.g.point(f);
      a.x = p.x;
      a.z = p.z;
      return;
    }
    const wheel = nearestWheel(r, a.at);
    let out = -1,
      best = 1e9;
    for (let d = 0; d < 4; d++) {
      const j = r.g.toward(a.at, d);
      if (j < 0 || r.land.water[j] || Math.abs(r.s.tiles[j].h - r.s.tiles[a.at].h) > 1) continue;
      if (r.s.tiles[j].part !== 'none' && r.s.tiles[j].part !== 'bridge') continue;
      const far = wheel >= 0 ? r.g.apart(j, wheel) + Math.abs(r.g.point(j).x - r.g.point(wheel).x) + Math.abs(r.g.point(j).z - r.g.point(wheel).z) : d;
      if (far < best) {
        best = far;
        out = j;
      }
    }
    if (out >= 0) {
      a.at = out;
      const p = r.g.point(out);
      a.x = p.x;
      a.z = p.z;
      a.dir = -1;
      a.k = 0;
    }
    setMood(a, 'seek');
    return;
  }
  if (a.t % rollStep() !== 0) return;
  const wheel = nearestWheel(r, a.at);
  if (wheel < 0) {
    if (a.mood !== 'seek') setMood(a, 'seek');
    return;
  }
  if (a.mood === 'seek') setMood(a, 'go');
  a.target = wheel;
  // Keep rolling straight while that still heads for the wheel; else take the way that does; else roll on;
  // else turn right, then left, then back.
  const want = wanted(r.g, a.at, wheel);
  const order: number[] = [];
  if (a.dir >= 0 && want.includes(a.dir)) order.push(a.dir);
  order.push(...want);
  if (a.dir >= 0) order.push(a.dir, (a.dir + 1) % 4, (a.dir + 3) % 4, (a.dir + 2) % 4);
  else order.push(0, 1, 2, 3);
  for (const d of order) {
    const what = ahead(r, a.at, d, wheel);
    if (what === 'wheel') {
      const j = r.g.toward(a.at, d);
      a.at = j;
      const p = r.g.point(j);
      a.x = p.x;
      a.z = p.z;
      a.target = j;
      setMood(a, 'blocked');
      return;
    }
    if (what === 'face') {
      // Runs into a stone face: a strike after 3 tiles straight, wound. Then it turns.
      if (d === a.dir && a.k >= GEARLING.faceRun && a.n) strike(r, a, a.at, r.g.toward(a.at, d));
      a.k = 0;
      continue;
    }
    if (what === 'wall') continue;
    if (d !== a.dir) a.k = 0;
    a.dir = d;
    roll(r, a, r.g.toward(a.at, d));
    return;
  }
}

/** One Gearling arrives on the hill every 15 s while a wheel turns, up to 3 in the meadow. */
export function gearlingArrivals(r: Run) {
  const source = r.s.spawns.gearling;
  if (source === undefined) return;
  let turning = false;
  for (const i of r.land.busy) if (wheelTurns(r, i)) {
    turning = true;
    break;
  }
  if (!turning) return;
  const left = (r.s.clocks.gearling ?? 0) - 1;
  r.s.clocks.gearling = Math.max(0, left);
  if (left > 0) return;
  if (r.s.actors.filter((a) => a.kind === 'gearling').length >= GEARLING.inMeadow) return;
  spawnActor(r, 'gearling', source, { n: 1, dir: -1 });
  r.s.clocks.gearling = steps(GEARLING.arriveEvery);
}
