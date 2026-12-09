// People as workers (section 3.6). A person works from the post the player sets, one job at a time, walking
// real paths at 2.5 tiles a second, wading at half that, at half speed again when they have not eaten today.
import { place, routeFor, setMood, walk } from './actors.sim.ts';
import { isChest, markBusy } from './board.sim.ts';
import { growingSown, ripe, stubbleAge } from './crops.sim.ts';
import { give, giveInto, spotFree, stored, storedOf } from './goods.sim.ts';
import { BRAMBLE, PEOPLE, SPEED, steps } from './numbers.sim.ts';
import { knock } from './parts.sim.ts';
import { ITEMS, type Actor, type Item, type Run } from './state.sim.ts';
import { thresh } from './thistlehog.sim.ts';

const sowTime = steps(PEOPLE.sowTime);

export const personSpeed = (a: Actor, base = SPEED.person) =>
  base * ((a.fed ?? 0) > 0 ? 1 : PEOPLE.hungrySpeed);

/** Bare soil, a dry furrow, or stubble, damp, within reach of the post. Never a furrow under water. */
export function sowable(r: Run, post: number, i: number) {
  const t = r.s.tiles[i];
  if (!r.g.within(post, i, PEOPLE.sowReach) || r.land.water[i] || !r.land.damp[i] || t.part !== 'none') return false;
  if (t.surface !== 'soil' && t.surface !== 'ditch') return false;
  // Fresh stubble is left a while, so a beast walked over the field can churn it first.
  return t.plant === 'none' || (t.plant === 'wheat' && !t.sown && t.stage < 3 && stubbleAge(t, r.cropScale) >= steps(PEOPLE.stubbleRest));
}

function sow(r: Run, a: Actor) {
  const post = a.post ?? a.home;
  switch (a.mood) {
    case 'seek': {
      if (a.t++ % 10 !== 0) return;
      const found = routeFor(r, a, 'wader', (i) => sowable(r, post, i), { at: post, n: PEOPLE.sowReach });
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
      markBusy(r.land, a.target);
      setMood(a, 'seek');
      return;
    default:
      setMood(a, 'seek');
  }
}

export function stepPerson(r: Run, a: Actor) {
  if (a.fed !== undefined && a.fed > 0) a.fed--;
  if (a.since < 1e9) a.since++;
  eat(r, a);
  if (a.job === 'sow') sow(r, a);
  else if (a.job === 'haul') haul(r, a);
  else if (a.job === 'cook') cook(r, a);
  else if (a.job === 'tend') tend(r, a);
  else if (a.job === 'walk') walkBeast(r, a);
}


// Hauling: from the chest at one post to the chest at another, 4 a trip.
function standBy(r: Run, a: Actor, chest: number) {
  return routeFor(r, a, 'wader', (i) => r.g.neighbors[i].includes(chest));
}
function haul(r: Run, a: Actor) {
  const from = a.post ?? -1,
    to = a.post2 ?? -1;
  if (from < 0 || to < 0) return;
  switch (a.mood) {
    case 'seek': {
      // Loaded: go to the far chest. Empty: go to the near one, when it has something.
      if (a.t++ % 10 !== 0) return;
      const chest = a.n ? to : from;
      if (!a.n && stored(r, from) === 0) return;
      const found = standBy(r, a, chest);
      if (!found) return;
      a.target = chest;
      a.path = found.path;
      setMood(a, a.path.length ? 'go' : 'settle');
      return;
    }
    case 'go': {
      const w = walk(r, a, personSpeed(a), 'wader');
      if (w === 'blocked') setMood(a, 'seek');
      else if (w === 'arrived') setMood(a, 'settle');
      return;
    }
    case 'settle': {
      const port = r.chests;
      if (a.target === from) {
        // Load up to 4.
        let room = PEOPLE.haulLoad;
        for (const stack of [...port.stacks(r, from)]) {
          const n = port.take(r, from, stack.good, room);
          a.marks.push(...Array(n).fill(ITEM_INDEX[stack.good]));
          room -= n;
          if (!room) break;
        }
        a.n = a.marks.length;
      } else {
        while (a.marks.length) {
          const item = ITEM_LIST[a.marks[a.marks.length - 1]];
          if (port.room(r, to, item) <= 0 || !port.put(r, to, item, 1)) break;
          a.marks.pop();
        }
        a.n = a.marks.length;
      }
      setMood(a, 'seek');
      return;
    }
    default:
      setMood(a, 'seek');
  }
}
const ITEM_LIST = Object.keys(ITEMS) as Item[];
const ITEM_INDEX = Object.fromEntries(ITEM_LIST.map((k, i) => [k, i])) as Record<Item, number>;

// Cooking: at a stove, 2 wheat from the pantry chest beside it make a loaf in 2 s, set on the table.
function cook(r: Run, a: Actor) {
  const stove = a.post ?? -1;
  if (stove < 0 || r.s.tiles[stove].part !== 'stove') return;
  const { apart, toward } = r.g;
  const pantry = r.g.neighbors[stove].find((j) => isChest(r.s.tiles[j].part));
  let table = -1;
  for (const i of r.land.busy) if (r.s.tiles[i].part === 'table' && (table < 0 || apart(i, stove) < apart(table, stove))) table = i;
  const wheat = pantry === undefined ? 0 : storedOf(r, pantry, 'wheat');
  const full = table >= 0 ? r.chests.room(r, table, 'bread') <= 0 : !spotFree(r, toward(stove, r.s.tiles[stove].face));
  if (wheat < PEOPLE.wheatPerLoaf || full) {
    if (a.mood !== (full ? 'blocked' : 'seek')) setMood(a, full ? 'blocked' : 'seek');
    return;
  }
  if (a.mood !== 'settle') setMood(a, 'settle');
  if (++a.t < steps(PEOPLE.bake) / ((a.fed ?? 0) > 0 ? 1 : PEOPLE.hungrySpeed)) return;
  r.chests.take(r, pantry!, 'wheat', PEOPLE.wheatPerLoaf);
  const earned = r.pristine.tiles[stove].part !== 'stove';
  if (table >= 0) giveInto(r, stove, 'bread', 1, 'hobb', earned, 'table', table);
  else give(r, toward(stove, r.s.tiles[stove].face), 'bread', 1, 'hobb', earned);
  setMood(a, 'give');
}

// Tending: at a gate within 4 of the post, pull it when 3 or more ripe crops stand below it, every 10 s at most.
function tend(r: Run, a: Actor) {
  const post = a.post ?? a.home;
  if (a.since < steps(PEOPLE.tendEvery)) return;
  for (const i of r.land.busy) {
    if (r.s.tiles[i].part !== 'gate' || !r.g.within(i, post, PEOPLE.tendReach)) continue;
    let ripeBelow = 0;
    r.g.square(i, PEOPLE.tendReach, (j) => {
      if (ripe(r.s.tiles[j]) && !r.land.water[j] && r.s.tiles[j].surface === 'ditch') ripeBelow++;
    });
    if (ripeBelow >= PEOPLE.tendRipe) {
      knock(r, i);
      a.since = 0;
      setMood(a, 'give');
      return;
    }
  }
  if (a.mood !== 'seek') setMood(a, 'seek');
}

/** A hungry person eats a loaf from the table, if there is one. */
function eat(r: Run, a: Actor) {
  if ((a.fed ?? 1) > 0) return;
  for (const i of r.land.busy) {
    if (r.s.tiles[i].part !== 'table' || !storedOf(r, i, 'bread')) continue;
    r.chests.take(r, i, 'bread', 1);
    a.fed = steps(PEOPLE.meal);
    return;
  }
}

// Wren walks between her two posts with Bramble one tile behind. She walks over stubble and turns back at a sown
// crop still growing. Every soft tile Bramble crosses becomes churned soil; fresh ground (grass or stubble)
// wears his tusks, and once the wear reaches 8 he leaves a tusk tip at the foot of the next post he passes.
const wrenPosts = (r: Run) => {
  const posts: number[] = [];
  for (const i of r.land.busy) {
    if (posts.length >= 2) break;
    if (r.s.tiles[i].part === 'post') posts.push(i);
  }
  return posts;
};
function walkBeast(r: Run, a: Actor) {
  const posts = wrenPosts(r);
  if (posts.length < 2) {
    if (a.mood !== 'seek') setMood(a, 'seek');
    return;
  }
  if (a.mood === 'seek' || !a.path.length) {
    // Head for the post she is not beside.
    const { apart } = r.g;
    const goal = apart(a.at, posts[0]) <= 1 ? posts[1] : apart(a.at, posts[1]) <= 1 ? posts[0] : a.target === posts[0] ? posts[0] : posts[1];
    const found = routeFor(r, a, 'shy', (i) => apart(i, goal) <= 1 && i !== goal);
    if (!found || !found.path.length) {
      a.target = goal === posts[0] ? posts[1] : posts[0];
      return;
    }
    a.target = goal;
    a.path = found.path;
    setMood(a, 'go');
  }
  const next = a.path[0];
  if (growingSown(r.s.tiles[next])) {
    // A growing crop ahead: she turns back.
    a.target = a.target === posts[0] ? posts[1] : posts[0];
    a.path = [];
    setMood(a, 'seek');
    return;
  }
  const before = a.at;
  const w = walk(r, a, personSpeed(a, SPEED.wren), 'shy');
  if (w === 'blocked') {
    a.path = [];
    setMood(a, 'seek');
    return;
  }
  if (a.at !== before) {
    const bramble = r.s.actors.find((b) => b.kind === 'bramble');
    if (bramble) brambleStep(r, bramble, before);
  }
  if (w === 'arrived') setMood(a, 'seek');
}

const soft = (r: Run, i: number) => {
  const t = r.s.tiles[i];
  return (t.surface === 'grass' || t.surface === 'soil' || (t.surface === 'ditch' && t.plant !== 'none')) && !r.land.water[i];
};
/** Bramble steps onto the tile Wren just left. */
function brambleStep(r: Run, b: Actor, to: number) {
  const t = r.s.tiles[to];
  if (t.part !== 'none' && t.part !== 'bridge' && t.part !== 'jobpost') return;
  place(r, b, to);
  if (ripe(t)) thresh(r, to, 'bramble');
  if (t.plant === 'carrot') Object.assign(t, { plant: 'none', stage: 0 });
  if (t.brass) {
    t.brass = false;
    give(r, to, 'old_brass', 1, 'bramble', true);
  }
  if (soft(r, to) && t.soil !== 'churned') {
    if (t.surface === 'grass' || t.soil === 'stubble') b.n++;
    if (t.surface === 'grass') t.surface = 'soil';
    t.soil = 'churned';
    t.churnAge = 0;
    markBusy(r.land, to);
  }
  if (b.n >= BRAMBLE.wearPerTip) {
    const post = wrenPosts(r).find((p) => r.g.within(p, to, 1));
    if (post !== undefined) {
      // The tip falls at the post's foot, or, when something lies there, on the first free tile beside it.
      const earned = r.pristine.tiles[post].part !== 'post';
      const fall = [to, ...r.g.neighbors[to]].find((j) => {
        const n = r.s.tiles[j];
        return j !== post && (n.part === 'none' || n.part === 'bridge') && Math.abs(n.h - t.h) <= 1 && spotFree(r, j);
      });
      if (fall !== undefined && give(r, fall, 'tusk_tip', 1, 'bramble', earned)) b.n -= BRAMBLE.wearPerTip;
    }
  }
}
