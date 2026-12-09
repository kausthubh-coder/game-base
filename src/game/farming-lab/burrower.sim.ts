// The Burrower (section 3.4): it smells a root crop within 6 and tunnels to it under soil and grass, shown as a
// moving ridge. It comes up only on a soft tile with no light: at the root, which it eats, or, when stone shuts
// the root in on all four sides, round the ring two steps out, one tile every 8 s. Copper lies where it comes
// up, on churned soil. Stone, water and ditches block its tunnel; a sound within 3 sends it down for 5 s.
import { setMood, spawnActor } from './actors.sim.ts';
import { LIGHT_NONE, markBusy, type Grid, type Land, type Tile } from './board.sim.ts';
import { give, spotFree } from './goods.sim.ts';
import { BURROWER, SPEED, steps } from './numbers.sim.ts';
import { routeTo } from './route.sim.ts';
import type { Actor, Run } from './state.sim.ts';

const soft = (t: Tile) => t.surface === 'grass' || t.surface === 'soil';
/** A tile it may come up on: soft, with no light. Asked of the untouched land too, for `earned`. */
export const comeUpOn = (tiles: readonly Tile[], land: Land, i: number) =>
  soft(tiles[i]) && !land.water[i] && land.light[i] === LIGHT_NONE;
const shutIn = (g: Grid, tiles: readonly Tile[], root: number) =>
  g.neighbors[root].length === 4 && g.neighbors[root].every((j) => tiles[j].surface === 'stone');
/** The eight tiles two steps from a root, in the order it works round them. */
export function ring(g: Grid, root: number) {
  const p = g.point(root);
  const out: number[] = [];
  for (const [dx, dz] of [
    [0, -2],
    [1, -1],
    [2, 0],
    [1, 1],
    [0, 2],
    [-1, 1],
    [-2, 0],
    [-1, -1],
  ])
    if (g.inside(p.x + dx, p.z + dz)) out.push(g.cell(p.x + dx, p.z + dz));
  return out;
}

const isRoot = (r: Run, i: number) => r.s.tiles[i].plant === 'carrot';
/** A root crop on the untouched land at this tile or two steps from it, where a Burrower would come up for it. */
const wildRootNear = (r: Run, i: number) => r.pristine.tiles.some((t, j) => t.plant === 'carrot' && r.g.within(i, j, 2));
const claimedBy = (r: Run, self: Actor, root: number) =>
  r.s.actors.some((o) => o !== self && o.kind === 'burrower' && o.post !== undefined && o.post >= 0 && r.g.within(o.post, root, BURROWER.shareRoots - 1));

/** Where it would come up for this root, and the tunnel there. */
function plan(r: Run, a: Actor, root: number) {
  const tiles = r.s.tiles;
  const tunnel = (_i: number, j: number) => soft(tiles[j]) && !r.land.water[j];
  if (!shutIn(r.g, tiles, root)) {
    if (!comeUpOn(tiles, r.land, root)) return null;
    return routeTo(r.g, a.at, (i) => i === root, tunnel);
  }
  const around = ring(r.g, root);
  for (let k = 0; k < around.length; k++) {
    const i = around[(a.dir + 1 + k) % around.length];
    if (!comeUpOn(tiles, r.land, i) || !spotFree(r, i)) continue;
    const found = routeTo(r.g, a.at, (j) => j === i, tunnel);
    if (found) {
      a.dir = (a.dir + 1 + k) % around.length;
      return found;
    }
  }
  return null;
}

export function stepBurrower(r: Run, a: Actor) {
  a.t++;
  if (a.since < 1e9) a.since++;
  for (const s of r.heard)
    if (r.g.within(a.at, s.at, BURROWER.soundReach)) {
      a.path = [];
      setMood(a, 'startled', steps(BURROWER.down));
      break;
    }
  switch (a.mood) {
    case 'startled':
      if (a.t >= a.wait) setMood(a, 'seek');
      return;
    case 'seek': {
      if (a.t % 10 !== 1) return;
      let root = a.post ?? -1;
      if (root < 0 || !isRoot(r, root)) {
        root = -1;
        const { apart } = r.g;
        r.g.square(a.at, BURROWER.smell, (i) => {
          if (isRoot(r, i) && !claimedBy(r, a, i) && (root < 0 || apart(i, a.at) < apart(root, a.at))) root = i;
        });
        a.post = root;
      }
      if (root < 0) return;
      const found = plan(r, a, root);
      if (!found) return;
      a.target = found.goal;
      a.path = found.path;
      setMood(a, 'go');
      return;
    }
    case 'go': {
      // Tunnelling: one tile every half second.
      if (a.t % Math.max(1, steps(1 / SPEED.burrower)) !== 0) return;
      const next = a.path.shift();
      if (next !== undefined) {
        a.at = next;
        const p = r.g.point(next);
        a.x = p.x;
        a.z = p.z;
        return;
      }
      setMood(a, 'settle');
      return;
    }
    case 'settle': {
      // Coming up: only into the dark, onto a free spot.
      if (a.t < steps(BURROWER.eat)) return;
      const i = a.at,
        root = a.post ?? -1;
      if (!comeUpOn(r.s.tiles, r.land, i)) return setMood(a, 'seek');
      if (!spotFree(r, i)) return setMood(a, 'blocked');
      const t = r.s.tiles[i];
      if (i === root) Object.assign(t, { plant: 'none', stage: 0 });
      // Earned unless the untouched land would have given it: a tile it could come up on there, beside a root that
      // grows there (the root itself, or its ring two out). By day the lab's dark is the player's roof; at night
      // the campaign's whole land is dark, and only a planted root brings a Burrower up.
      const earned = !(comeUpOn(r.pristine.tiles, r.land.night ? r.pristine.night : r.pristine.day, i) && wildRootNear(r, i));
      if (!give(r, i, 'copper', 1, 'burrower', earned)) return setMood(a, 'blocked');
      Object.assign(t, { surface: 'soil', soil: 'churned', churnAge: 0 });
      markBusy(r.land, i);
      a.since = 0;
      setMood(a, 'rest');
      return;
    }
    case 'rest':
      if (a.since < steps(BURROWER.ringEvery)) return;
      setMood(a, 'seek');
      return;
    default:
      setMood(a, 'seek');
  }
}

/** Burrowers come from the wood's edge while a root lies unclaimed within smell of it, up to 3. */
export function burrowerArrivals(r: Run) {
  const source = r.s.spawns.burrower;
  if (source === undefined) return;
  const left = (r.s.clocks.burrower ?? 0) - 1;
  r.s.clocks.burrower = Math.max(0, left);
  if (left > 0) return;
  const mine = r.s.actors.filter((a) => a.kind === 'burrower');
  if (mine.length >= BURROWER.inMeadow) return;
  // Wait while a Burrower still has no root of its own.
  if (mine.some((a) => (a.post ?? -1) < 0)) return;
  const free = (i: number) =>
    isRoot(r, i) && !mine.some((a) => a.post !== undefined && a.post >= 0 && r.g.within(a.post, i, BURROWER.shareRoots - 1));
  let any = false;
  r.g.square(source, BURROWER.smell, (i) => {
    if (!any && free(i)) any = true;
  });
  if (any) {
    spawnActor(r, 'burrower', source, { post: -1, dir: -1 });
    r.s.clocks.burrower = steps(BURROWER.ringEvery);
  }
}
