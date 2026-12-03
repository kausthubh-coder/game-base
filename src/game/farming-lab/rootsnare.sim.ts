// The Rootsnare (section 3.4): asleep in sun it grows a length of vine onto a free neighbour tile every 5 s on
// damp soil, every 10 s on dry, up to 3, then waits until it has woken once. When the light goes it wakes and
// lets every length go as a vine rope where it lay. Awake, it grabs any loose good within 1 and holds it until
// it sleeps again.
import { setMood } from './actors.sim.ts';
import { LIGHT_SUN, type Grid, type Land, type Tile } from './board.sim.ts';
import { give, spotFree } from './goods.sim.ts';
import { ROOTSNARE, steps } from './numbers.sim.ts';
import type { Actor, Run } from './state.sim.ts';

/** Sun on its tile, to sleep. Asked of the untouched land too, for `earned`. */
export const sleeps = (_tiles: readonly Tile[], land: Land, i: number) => land.light[i] === LIGHT_SUN;

const freeVine = (r: Run, a: Actor, j: number) => {
  const t = r.s.tiles[j];
  return (
    !r.land.water[j] &&
    t.part === 'none' &&
    t.surface !== 'ditch' &&
    Math.abs(t.h - r.s.tiles[a.at].h) <= 1 &&
    !a.marks.includes(j) &&
    spotFree(r, j)
  );
};

/** The tile one step on from `vine`, away from the Rootsnare at `from`. */
function beyond(g: Grid, from: number, vine: number) {
  for (let d = 0; d < 4; d++) if (g.toward(from, d) === vine) return g.toward(vine, d);
  return -1;
}

export function stepRootsnare(r: Run, a: Actor) {
  a.t++;
  if (sleeps(r.s.tiles, r.land, a.at)) {
    // Asleep: let go of what it held, and grow.
    if (a.m) {
      for (const g of r.s.goods) if (g.held === a.id) g.held = 0;
      a.m = 0;
    }
    if (a.k) {
      // Full: three lengths out, waiting to wake.
      if (a.mood !== 'blocked') setMood(a, 'blocked');
      return;
    }
    if (a.mood !== 'rest') setMood(a, 'rest');
    const every = steps(r.land.damp[a.at] ? ROOTSNARE.damp : ROOTSNARE.dry);
    if (a.t < every) return;
    const j = r.g.neighbors[a.at].find((n) => freeVine(r, a, n));
    if (j === undefined) return;
    a.marks.push(j);
    a.n = a.marks.length;
    a.t = 0;
    if (a.n >= ROOTSNARE.lengths) a.k = 1;
    return;
  }
  // Awake: it flings every length out, and the rope lands one tile past the end of its vine, so the vine tile is
  // clear to grow again. Only when that tile is taken does the rope stay where the vine lay.
  if (a.marks.length) {
    const earned = !sleeps(r.pristine.tiles, r.land.night ? r.pristine.night : r.pristine.day, a.at);
    for (const j of a.marks) {
      const out = beyond(r.g, a.at, j);
      const t = out >= 0 ? r.s.tiles[out] : null;
      const lands = t && (t.part === 'none' || t.part === 'bridge') && Math.abs(t.h - r.s.tiles[j].h) <= 1 && spotFree(r, out);
      give(r, lands ? out : j, 'vine_rope', 1, 'rootsnare', earned);
    }
    a.marks = [];
    a.n = 0;
    setMood(a, 'give');
  } else if (a.mood !== 'seek') setMood(a, 'seek');
  a.k = 0;
  for (const g of r.s.goods)
    if (!g.held && r.g.within(g.at, a.at, ROOTSNARE.grabReach) && g.item !== 'vine_rope') {
      g.held = a.id;
      a.m = 1;
    }
}
