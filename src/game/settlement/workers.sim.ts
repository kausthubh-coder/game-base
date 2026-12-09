// People at work on the land (docs/round-nov29/farming-campaign.md 5.4, S7): the settlers whose jobs are farm work
// become workers on the farms system's board, where the Farming Lab's rules for people run them as they are
// (farming-lab/people.sim.ts): they walk the board's paths, wade at half speed, and work at half speed again when
// they have not eaten today.
//
//   - Dax on the yard hauls between the two chests the player marks with job posts, four a trip. A job post marks
//     the chest beside it. When one of the two is the pantry, he carries to it; otherwise from the chest marked first.
//   - Hobb in the kitchen bakes at the oven from the pantry, the chest beside the oven: two wheat make a loaf. The
//     loaf goes into the larder while it has room, then into the pantry.
//   - Gus sows (the seed shed) or tends the gates over ripe furrows (his own field), from a job post no chest uses.
//   - Wren walks Bramble between two posts once fight 11 is won. The land brings them both; she works by day.
//
// A worker works by day (SETTLED_DAY), and is fed when the settlement's meal need holds. While at work the person's
// own figure (the people system's `npc:<id>`) follows the worker, and the land's copy of them is not drawn.
import type { Game, Placed } from '../api.sim.ts';
import { SETTLED_DAY, type SettlerId } from '../content/people.ts';
import { place } from '../farming-lab/actors.sim.ts';
import { isChest } from '../farming-lab/board.sim.ts';
import { take } from '../farming-lab/goods.sim.ts';
import { PEOPLE, steps } from '../farming-lab/numbers.sim.ts';
import { ITEMS, type Actor, type Item } from '../farming-lab/state.sim.ts';
import { landOf } from '../farms/index.sim.ts';
import type { Board } from '../farms/land.sim.ts';

/** What the workers ask of the settlement. */
export interface WorkerNeeds {
  /** They live on the land. */
  here(who: SettlerId): boolean;
  /** Their job on the settlement's card, or null when they have none or do not live here. */
  job(who: SettlerId): string | null;
  /** Their meal need holds today. */
  fed(who: SettlerId): boolean;
  /** Not now: being walked to a room, or a dinner evening. */
  away(who: SettlerId): boolean;
  /** Puts a loaf in the larder: true when it took it. */
  larder(item: Item): boolean;
}

/** Board work for a settler's job: the lab's job, and who on the board does it. */
const WORK: Partial<Record<SettlerId, Record<string, 'haul' | 'cook' | 'sow' | 'tend' | 'walk'>>> = {
  dax: { yard: 'haul' },
  hobb: { kitchen: 'cook' },
  gus: { shed: 'sow', field: 'tend' },
  wren: {},
};

/** The game actor id the land draws a board actor by (`land-system.sim.ts`, `draw`). */
const drawnId = (a: Actor): string => `land:${a.kind}:${a.id}`;

/** A settler's copy on the land's board: the game actor the land draws it by, and whether it is at work now. */
export interface LandFigure {
  actor: string;
  working: boolean;
}
/**
 * The settlers with a copy on the board. The people system reads it: a person at work follows their copy, and the
 * copy itself is never drawn, so each person is one figure.
 */
const FIGURES = new WeakMap<Game, Map<SettlerId, LandFigure>>();
export const landFigures = (game: Game): ReadonlyMap<SettlerId, LandFigure> | undefined => FIGURES.get(game);

export interface WorkersSave {
  /** Each worker the settlement put on the board, by the board actor's id. */
  on: [SettlerId, number][];
}

export interface Workers {
  /** Once a look: who works, where, fed or not. */
  look(): void;
  /** Each step: Hobb's loaves to the larder. Cheap when nobody bakes. */
  step(): void;
  /** Takes up to `count` of a food from the pantry chest beside the oven, and says how many it took. */
  pantry(item: Item, count: number): number;
  save(): WorkersSave;
  load(save: Partial<WorkersSave> | null | undefined): void;
  /** For tests: the board actor working for a settler, or null. */
  worker(who: SettlerId): Actor | null;
}

interface Post {
  /** The board tile of the job post. */
  at: number;
  /** The chest it marks, or -1. */
  chest: number;
}

export function createWorkers(game: Game, needs: WorkerNeeds): Workers {
  const { clock } = game;
  const others = game.systems;
  /** The board actor each settler works as, by its id on the board. */
  const on = new Map<SettlerId, number>();
  const figures = new Map<SettlerId, LandFigure>();
  FIGURES.set(game, figures);
  /** Hobb's stove and the tile his loaves land on, from the last look. */
  let oven: { post: number; front: number; pantry: number } | null = null;

  const boardOf = (): Board | null => landOf(game)?.board() ?? null;
  const actorOf = (b: Board, who: SettlerId): Actor | null => {
    const id = on.get(who);
    if (who === 'wren') return b.run.s.actors.find((a) => a.kind === 'wren') ?? null;
    return id === undefined ? null : (b.run.s.actors.find((a) => a.id === id) ?? null);
  };
  const hours = (): boolean => {
    const hour = clock.timeOfDay * 24;
    return hour >= SETTLED_DAY.work && hour < SETTLED_DAY.table;
  };

  /** The job posts on the land in the order they were set down, each with the chest beside it. */
  function posts(b: Board): Post[] {
    const { s, g } = b.run;
    const list: Post[] = [];
    const placed: readonly Placed[] = others.placeables?.all() ?? [];
    for (const p of placed) {
      if (p.kind !== 'job_post') continue;
      const at = b.index(p.x, p.z);
      if (at < 0 || s.tiles[at].part !== 'jobpost') continue;
      const chest = g.neighbors[at].find((j) => isChest(s.tiles[j].part)) ?? -1;
      list.push({ at, chest });
    }
    return list;
  }

  /** The pantry: a chest beside a stove. The stove tile Hobb works at faces out of the oven where it can. */
  function findOven(b: Board): { post: number; front: number; pantry: number } | null {
    const { s, g } = b.run;
    let best: { post: number; front: number; pantry: number } | null = null;
    // A stove is a part, so its tile is busy (farming-lab/board.sim.ts `isBusy`): the busy tiles, in tile order,
    // hold every stove without a look at all 6,144.
    const busy = b.run.land.busy;
    for (let k = 0; k < busy.length; k++) {
      const i = busy[k];
      if (s.tiles[i].part !== 'stove') continue;
      const pantry = g.neighbors[i].find((j) => isChest(s.tiles[j].part));
      if (pantry === undefined) continue;
      const front = g.toward(i, s.tiles[i].face);
      const out = front >= 0 && s.tiles[front].part !== 'stove';
      if (!best || (out && s.tiles[best.front]?.part === 'stove')) best = { post: i, front, pantry };
      if (out) break;
    }
    return best;
  }

  const open = (b: Board, i: number): boolean => {
    const t = b.run.s.tiles[i];
    return i >= 0 && (t.part === 'none' || t.part === 'bridge' || t.part === 'jobpost') && !b.run.land.water[i];
  };
  /** Where a worker comes onto the board: where the person stands, when that is on the land, or beside the post. */
  function startAt(b: Board, who: SettlerId, post: number): number {
    const npc = others.people?.get(who);
    const here = npc ? b.index(npc.pos.x, npc.pos.z) : -1;
    if (here >= 0 && open(b, here)) return here;
    if (open(b, post)) return post;
    return b.run.g.neighbors[post].find((j) => open(b, j)) ?? -1;
  }

  /** What a settler should be doing on the board now, or null. */
  function wanted(b: Board, who: SettlerId, list: Post[]): Partial<Actor> | null {
    if (!needs.here(who)) return null;
    const job = needs.job(who);
    // Wren walks Bramble from the day she comes: the furrow needs only her two posts.
    const work = who === 'wren' ? 'walk' : job ? WORK[who]?.[job] : undefined;
    if (!work) return null;
    if (work === 'haul') {
      const marked = list.filter((p) => p.chest >= 0);
      const chests = [...new Set(marked.map((p) => p.chest))];
      if (chests.length < 2) return null;
      let [from, to] = chests;
      const pantry = oven?.pantry ?? -1;
      if (from === pantry) [from, to] = [to, from];
      else if (to !== pantry && chests.includes(pantry)) to = pantry;
      return { job: 'haul', post: from, post2: to };
    }
    if (work === 'cook') return oven ? { job: 'cook', post: oven.post } : null;
    if (work === 'walk') return { job: 'walk' };
    // Sowing and tending work from a job post no chest uses: the one nearest where the person stands.
    const free = list.filter((p) => p.chest < 0);
    if (!free.length) return null;
    const npc = others.people?.get(who);
    const here = npc ? b.index(npc.pos.x, npc.pos.z) : -1;
    free.sort((p, q) => (here < 0 ? 0 : b.run.g.apart(p.at, here) - b.run.g.apart(q.at, here)));
    return { job: work, post: free[0].at };
  }

  /** Takes a worker off the board, his load back into the chest it came from. */
  function dismiss(b: Board, who: SettlerId, a: Actor) {
    if (a.kind === 'wren') return;
    const from = a.post ?? -1;
    if (a.marks.length && from >= 0) {
      for (const m of a.marks) b.run.chests.put(b.run, from, ITEM_LIST[m], 1);
    }
    b.run.s.actors = b.run.s.actors.filter((x) => x !== a);
    on.delete(who);
  }

  function look() {
    figures.clear();
    const b = boardOf();
    if (!b) return;
    oven = findOven(b);
    const list = posts(b);
    const day = hours();
    for (const who of Object.keys(WORK) as SettlerId[]) {
      let a = actorOf(b, who);
      const want = wanted(b, who, list);
      if (a && a.at >= 0) figures.set(who, { actor: drawnId(a), working: false });
      if (!want) {
        if (a && who !== 'wren') {
          dismiss(b, who, a);
          figures.delete(who);
        } else if (a) a.job = undefined;
        continue;
      }
      const now = day && !needs.away(who);
      if (!a) {
        if (!now || who === 'wren') continue;
        const at = startAt(b, who, want.post ?? -1);
        if (at < 0) continue;
        // Gus works as the lab's person: the board knows Dax and Hobb, and the figure drawn is his own.
        a = b.spawn(who === 'hobb' ? 'hobb' : 'dax', at, {});
        on.set(who, a.id);
      }
      if (!now) {
        // Off work: they keep what they carry and stand where they stopped. Their own figure goes home.
        a.job = undefined;
        continue;
      }
      const resumed = a.job === undefined;
      const changed = a.job !== want.job || a.post !== want.post || a.post2 !== want.post2;
      if (changed) {
        if (a.job === 'haul' && a.marks.length && a.post !== undefined && want.post !== a.post) dismissLoad(b, a);
        Object.assign(a, { job: want.job, post: want.post, post2: want.post2, mood: 'seek', t: 0, path: [] });
      }
      if (resumed) {
        // Back at work after the night: from where the person stands now, so the figure does not jump.
        const npc = others.people?.get(who);
        const here = npc ? b.index(npc.pos.x, npc.pos.z) : -1;
        if (here >= 0 && open(b, here)) place(b.run, a, here);
      }
      // A fed person works at full speed (farming-lab/people.sim.ts, `personSpeed`).
      a.fed = needs.fed(who) ? steps(PEOPLE.meal) : 0;
      if (a.at >= 0) figures.set(who, { actor: drawnId(a), working: true });
    }
  }

  /** A hauler moved to another pair of chests puts his load back where it came from. */
  function dismissLoad(b: Board, a: Actor) {
    for (const m of a.marks) b.run.chests.put(b.run, a.post!, ITEM_LIST[m], 1);
    a.marks = [];
    a.n = 0;
  }

  function step() {
    if (!oven || !figures.get('hobb')?.working) return;
    const b = boardOf();
    if (!b) return;
    const { s } = b.run;
    let took = false;
    for (const g of s.goods) {
      if (g.at !== oven.front || g.item !== 'bread' || g.held) continue;
      if (needs.larder('bread')) {
        // Into the larder: the lab's hand takes it, and the game's larder holds it, not the lab's bag.
        take(b.run, g, 'hand', g.at);
        s.bag.bread -= g.count;
        took = true;
      } else if (b.run.chests.room(b.run, oven.pantry, 'bread') > 0) {
        take(b.run, g, 'chest', oven.pantry);
        took = true;
      }
    }
    if (took) s.goods = s.goods.filter((g) => g.at >= 0);
  }

  function pantry(item: Item, count: number): number {
    const b = boardOf();
    if (!b || count <= 0) return 0;
    const at = (oven ??= findOven(b))?.pantry ?? -1;
    return at < 0 ? 0 : b.run.chests.take(b.run, at, item, count);
  }

  return {
    look,
    step,
    pantry,
    save: () => ({ on: [...on] }),
    load(save) {
      on.clear();
      figures.clear();
      oven = null;
      for (const [who, id] of save?.on ?? []) if (WORK[who] && Number.isFinite(id)) on.set(who, id);
    },
    worker(who) {
      const b = boardOf();
      return b ? actorOf(b, who) : null;
    },
  };
}

/** The lab's goods in the order a hauler's marks index them (farming-lab/people.sim.ts, `ITEM_LIST`). */
const ITEM_LIST = Object.keys(ITEMS) as Item[];
