// Lanternflies and frogs (section 3.4). By night one fly leaves the reeds every 6 s, up to 4 in the air, while a
// lit lamp stands within 8. It flies to the nearest lamp, circles 4 s and leaves a glow dust in front of it, then
// goes on to the nearest lamp within 5 it has not visited, at most twice, then home. A frog sits beside a still
// end, on the bank nearest a lamp, and snaps any fly that passes within 2; 2 s later it leaves a slick.
import { STEP } from '../kernel.sim.ts';
import { setMood, spawnActor } from './actors.sim.ts';
import { stillEnd, type Grid, type Land, type Tile } from './board.sim.ts';
import { give, spotFree } from './goods.sim.ts';
import { FROG, LANTERNFLY, SPEED, steps } from './numbers.sim.ts';
import type { Actor, Run } from './state.sim.ts';

/** A lit lamp within reach of the reeds, by night. Asked of the untouched land too, for `earned`. */
export const fliesCome = (_tiles: readonly Tile[], land: Land, reeds: number) =>
  land.night && land.lamps.some((l) => land.grid.apart(l, reeds) <= LANTERNFLY.lampRange);

function fly(g: Grid, a: Actor, to: number) {
  const p = g.point(to),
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
  a.at = g.cell(Math.round(a.x), Math.round(a.z));
  return false;
}

function nextLamp(r: Run, a: Actor, from: number, reach: number) {
  const { apart } = r.g;
  let best = -1;
  for (const l of r.land.lamps)
    if (!a.marks.includes(l) && apart(l, from) <= reach && (best < 0 || apart(l, from) < apart(best, from))) best = l;
  return best;
}

export function stepLanternfly(r: Run, a: Actor) {
  a.t++;
  if (a.at < 0) return;
  const home = a.home;
  // A lamp gone dark, or day, sends it on.
  if (!r.land.night && a.mood !== 'rest') {
    a.target = home;
    setMood(a, 'rest');
  }
  switch (a.mood) {
    case 'seek': {
      const l = nextLamp(r, a, a.marks.length ? a.marks[a.marks.length - 1] : home, a.marks.length ? LANTERNFLY.nextLamp : LANTERNFLY.lampRange);
      if (l < 0 || a.n >= LANTERNFLY.dustPerFly) {
        a.target = home;
        setMood(a, 'rest');
        return;
      }
      a.target = l;
      setMood(a, 'go');
      return;
    }
    case 'go':
      if (r.s.tiles[a.target].part !== 'lamp') return setMood(a, 'seek');
      if (fly(r.g, a, a.target)) setMood(a, 'settle');
      return;
    case 'settle': {
      // Circling the lamp; the dust falls in front of it.
      if (a.t < steps(LANTERNFLY.circle)) return;
      const lamp = a.target;
      a.marks.push(lamp);
      const front = r.g.toward(lamp, r.s.tiles[lamp].face);
      const earned = !fliesCome(r.pristine.tiles, r.pristine.night, home);
      if (front >= 0 && give(r, front, 'glow_dust', 1, 'lanternfly', earned)) a.n++;
      setMood(a, 'seek');
      return;
    }
    case 'rest':
      // Going home to the reeds, where it is gone.
      if (fly(r.g, a, home)) a.at = -1;
      return;
    default:
      setMood(a, 'seek');
  }
}

/** One fly leaves the reeds every 6 s by night while a lamp is in reach, up to 4 in the air. */
export function flyArrivals(r: Run) {
  const reeds = r.s.spawns.lanternfly;
  if (reeds === undefined) return;
  r.s.actors = r.s.actors.filter((a) => a.kind !== 'lanternfly' || a.at >= 0);
  const left = (r.s.clocks.lanternfly ?? 0) - 1;
  r.s.clocks.lanternfly = Math.max(0, left);
  if (left > 0 || !fliesCome(r.s.tiles, r.land, reeds)) return;
  if (r.s.actors.filter((a) => a.kind === 'lanternfly').length >= LANTERNFLY.inAir) return;
  spawnActor(r, 'lanternfly', reeds, { home: reeds });
  r.s.clocks.flies = (r.s.clocks.flies ?? 0) + 1;
  r.s.clocks.lanternfly = steps(LANTERNFLY.leaveEvery);
}

/** The bank tile beside a still end where its frog sits: land, nearest a lamp. */
function frogBank(r: Run, end: number) {
  const ls = r.land.lamps,
    { apart } = r.g;
  let best = -1,
    score = 1e9;
  for (const j of r.g.neighbors[end]) {
    const t = r.s.tiles[j];
    if (r.land.water[j] || t.part !== 'none') continue;
    const d = ls.length ? Math.min(...ls.map((l) => apart(l, j))) : 0;
    if (d < score) {
      score = d;
      best = j;
    }
  }
  return best;
}
/** A still end with a lit lamp in reach of the reeds by night. Asked of the untouched land for `earned`. */
const frogFed = (tiles: readonly Tile[], land: Land, end: number, reeds: number) =>
  stillEnd(tiles, land, end) && fliesCome(tiles, land, reeds);

export function stepFrog(r: Run, a: Actor) {
  a.t++;
  if (a.since < 1e9) a.since++;
  // Its end starts to flow, or is gone: it leaves.
  if (!stillEnd(r.s.tiles, r.land, a.home)) {
    a.at = -1;
    return;
  }
  if (a.mood === 'settle') {
    // Digesting: the slick comes 2 s after the fly.
    if (a.t < steps(FROG.digest)) return;
    const reeds = r.s.spawns.lanternfly ?? a.home;
    const earned = !frogFed(r.pristine.tiles, r.pristine.night, a.home, reeds);
    if (give(r, a.at, 'frog_slick', 1, 'frog', earned)) setMood(a, 'rest');
    else if (a.t > steps(FROG.digest) + 1) setMood(a, 'blocked');
    return;
  }
  if (a.mood === 'blocked' && !spotFree(r, a.at)) return;
  if (a.since < steps(FROG.between) || !spotFree(r, a.at)) {
    if (a.mood !== 'rest') setMood(a, 'rest');
    return;
  }
  if (a.mood !== 'seek') setMood(a, 'seek');
  const here = r.g.point(a.at);
  for (const f of r.s.actors) {
    if (f.kind !== 'lanternfly' || f.at < 0) continue;
    const fx = f.x - here.x,
      fz = f.z - here.z;
    if (Math.max(Math.abs(fx), Math.abs(fz)) > FROG.snap) continue;
    f.at = -1;
    a.since = 0;
    setMood(a, 'settle');
    return;
  }
}

/** A frog comes within 5 s to a still end that has none; ends closer than 2 share one. */
export function frogArrivals(r: Run) {
  if (r.s.spawns.frog === undefined || r.s.tick % 20 !== 0) return;
  r.s.actors = r.s.actors.filter((a) => a.kind !== 'frog' || a.at >= 0);
  // Every tile that is a still end now or kept a clock from being one, in tile order: on any other tile the
  // rule below has nothing to do.
  const ends = r.land.wet.filter((i) => stillEnd(r.s.tiles, r.land, i));
  for (const key in r.s.clocks) if (/^frog\d+$/.test(key)) ends.push(Number(key.slice(4)));
  ends.sort((a, b) => a - b);
  for (let k = 0; k < ends.length; k++) {
    const i = ends[k];
    if (k > 0 && ends[k - 1] === i) continue;
    const key = `frog${i}`;
    if (!stillEnd(r.s.tiles, r.land, i) || r.s.actors.some((a) => a.kind === 'frog' && r.g.within(a.home, i, FROG.shareEnds - 1))) {
      delete r.s.clocks[key];
      continue;
    }
    r.s.clocks[key] = (r.s.clocks[key] ?? 0) + 20;
    if (r.s.clocks[key] < steps(FROG.arrive)) continue;
    const bank = frogBank(r, i);
    if (bank < 0) continue;
    delete r.s.clocks[key];
    spawnActor(r, 'frog', bank, { home: i, mood: 'rest' });
  }
}
