// A stroke is one use of one tool over at most 4 tiles in a line (section 3.2). Every edit the player makes is a
// stroke, and the lab counts them.
import { LAB_GRID, isChest, type Grid, type Part, type Plant } from './board.sim.ts';
import { cutWheat } from './crops.sim.ts';
import { knock } from './parts.sim.ts';
import { giveInto, goodAt, storeOf, stored, take } from './goods.sim.ts';
import { BOARD, GOODS, HAND, PARTS } from './numbers.sim.ts';
import type { Item, Run } from './state.sim.ts';
import { carried, chuteFace, chuteOf, network } from './storage.sim.ts';
import { add, remove, room } from '../storage/inventory.sim.ts';
import { depositAll, takeFrom } from '../storage/network.sim.ts';
import { setFilter, type Filter } from '../storage/chute.sim.ts';

export type Tool =
  | 'dig'
  | 'deepen'
  | 'mound'
  | 'stone'
  | 'sow'
  | 'plant'
  | 'roof'
  | 'hatch'
  | 'part'
  | 'pickup'
  | 'take'
  | 'put'
  | 'harvest'
  | 'pull'
  | 'lever'
  | 'shove'
  | 'set'
  | 'clear'
  | 'filter'
  | 'turn'
  | 'withdraw'
  | 'deposit';
export interface Stroke {
  tool: Tool;
  tiles: number[];
  plant?: Exclude<Plant, 'none' | 'wheat'>;
  part?: Exclude<Part, 'none'>;
  /** A placed part's facing, or the way a shove pushes. */
  face?: number;
  /** A clock's period in seconds. */
  period?: number;
  /** What a put stroke puts in a chest (everything when left out), or the good a storehouse withdraws. */
  item?: Item;
  /** How many a storehouse withdraws; all of them when left out. */
  count?: number;
  /** A chute's new filter. */
  filter?: Filter<Item>;
}

/** True when the tiles are distinct, at most 4, and one straight run of neighbours. */
export function inLine(tiles: readonly number[], g: Grid = LAB_GRID) {
  if (tiles.length < 1 || tiles.length > GOODS.strokeTiles) return false;
  const ps = tiles.map((i) => g.point(i));
  const row = ps.every((p) => p.z === ps[0].z),
    col = ps.every((p) => p.x === ps[0].x);
  if (!row && !col) return false;
  const along = ps.map((p) => (row ? p.x : p.z)).sort((a, b) => a - b);
  return along.every((v, k) => k === 0 || v === along[k - 1] + 1);
}

const onDitch: Part[] = ['bridge', 'gate', 'clock', 'wheel'];
const hatchGroup = (r: Run, start: number) => {
  const group = [start];
  for (let k = 0; k < group.length; k++)
    for (const j of r.g.neighbors[group[k]])
      if (r.s.tiles[j].cover === 'hatch' && !group.includes(j)) group.push(j);
  return group;
};

/** Plays one stroke. Returns an empty string, or why nothing happened. */
export function stroke(r: Run, st: Stroke): string {
  if (!st.tiles.every((i) => Number.isInteger(i) && i >= 0 && i < r.g.size)) return 'Choose tiles on the board.';
  if (!inLine(st.tiles, r.g)) return 'A stroke is one line of up to four tiles.';
  const { s } = r;
  let changed = 0;
  for (const i of st.tiles) {
    const t = s.tiles[i];
    switch (st.tool) {
      case 'dig':
        if (t.surface === 'spring' || t.part !== 'none' || t.plant !== 'none') continue;
        t.surface = 'ditch';
        t.soil = 'plain';
        break;
      case 'deepen':
      case 'mound': {
        const h = t.h + (st.tool === 'deepen' ? -1 : 1);
        if (h < BOARD.minHeight || h > BOARD.maxHeight || t.surface === 'spring') continue;
        t.h = h;
        break;
      }
      case 'stone':
        if (t.surface === 'spring' || t.surface === 'ditch' || t.plant !== 'none') continue;
        t.surface = 'stone';
        t.soil = 'plain';
        break;
      case 'sow': {
        const stubble = t.plant === 'wheat' && !t.sown && t.stage < 3;
        if (t.part !== 'none' || r.land.water[i] || (t.plant !== 'none' && !stubble)) continue;
        if (t.surface === 'grass') t.surface = 'soil';
        if (t.surface !== 'soil' && t.surface !== 'ditch') continue;
        Object.assign(t, { plant: 'wheat', stage: 0, grow: 0, sown: true });
        if (t.soil === 'stubble') t.soil = 'plain';
        break;
      }
      case 'plant':
        if (!st.plant || t.part !== 'none' || t.plant !== 'none' || r.land.water[i]) continue;
        if (t.surface === 'stone' || t.surface === 'spring') continue;
        if (st.plant !== 'reeds' && t.surface === 'grass') t.surface = 'soil';
        // A root crop in the campaign is sown and grows; everything else is planted grown.
        Object.assign(t, { plant: st.plant, stage: st.plant === 'carrot' && r.profile.rootSteps > 0 ? 0 : 1, grow: 0, sown: false });
        break;
      case 'roof':
      case 'hatch':
        if (t.cover !== 'none') continue;
        t.cover = st.tool;
        t.timer = 0;
        break;
      case 'part': {
        const p = st.part;
        if (!p || t.part !== 'none' || t.plant !== 'none' || t.surface === 'spring') continue;
        if (onDitch.includes(p) !== (t.surface === 'ditch')) continue;
        if ((p === 'clock' || p === 'wheel') && r.land.flow[i] < 0) continue;
        t.part = p;
        t.face = st.face ?? (p === 'chute' ? chuteFace(r, i) : faceWater(r, i));
        t.timer = 0;
        t.set = p === 'clock' ? (st.period ?? 12) : 0;
        break;
      }
      case 'set':
        if (t.part !== 'clock') continue;
        t.set = st.period ?? PARTS.clockPeriods[(PARTS.clockPeriods.indexOf(t.set as 12) + 1) % 3];
        break;
      case 'pickup': {
        const g = goodAt(r, i);
        if (!g || g.held) continue;
        take(r, g, 'hand', i);
        s.goods = s.goods.filter((x) => x.at >= 0);
        break;
      }
      case 'take': {
        // Lift up to a carry's worth from a chest or table into the bag, stack by stack.
        const bin = s.stores[i];
        if (!bin) continue;
        let left = HAND.carry;
        for (const stack of [...bin.stacks]) {
          const n = remove(bin, stack.good, left);
          s.bag[stack.good] += n;
          left -= n;
          if (!left) break;
        }
        if (left === HAND.carry) continue;
        break;
      }
      case 'put': {
        // Put what the bag holds into a chest: the bag's goods were already counted when they reached it.
        if (!isChest(s.tiles[i].part)) continue;
        const bin = storeOf(r, i);
        for (const k of Object.keys(s.bag) as Item[]) {
          if (st.item && k !== st.item) continue;
          s.bag[k] -= add(bin, k, s.bag[k]);
          if (!room(bin)) break;
        }
        break;
      }
      case 'filter': {
        // Any tile of a chute line sets the whole line's filter.
        const chute = chuteOf(r, i);
        if (!chute || !st.filter) continue;
        setFilter(chute, st.filter);
        break;
      }
      case 'turn':
        if (t.part !== 'chute' || carried(r, i)) continue;
        t.face = (t.face + 1) % 4;
        break;
      case 'withdraw': {
        // The storehouse: take from the linked chests, nearest first, into the bag.
        if (t.part !== 'storehouse' || !st.item) continue;
        const n = takeFrom(network(r, i).map((c) => storeOf(r, c)), st.item, st.count ?? Number.MAX_SAFE_INTEGER);
        if (!n) continue;
        s.bag[st.item] += n;
        break;
      }
      case 'deposit':
        // The storehouse: each good in the bag goes where that good already is, else the nearest chest with room.
        if (t.part !== 'storehouse' || !depositAll(network(r, i).map((c) => storeOf(r, c)), s.bag)) continue;
        break;
      case 'harvest': {
        if (t.plant !== 'wheat' || t.stage < 3) continue;
        const cut = cutWheat(r, i);
        giveInto(r, i, 'wheat', cut.count, 'wheat', cut.earned, 'hand');
        break;
      }
      case 'pull':
        if (t.part !== 'gate' && t.cover !== 'hatch') continue;
        knock(r, i);
        break;
      case 'lever':
        if (t.part === 'gate') t.set = t.set ? 0 : 1;
        else if (t.cover === 'hatch') {
          const v = t.set ? 0 : 1;
          for (const j of hatchGroup(r, i)) s.tiles[j].set = v;
        } else continue;
        break;
      case 'shove': {
        const to = r.g.toward(i, st.face ?? 1);
        if (to < 0) continue;
        const a = s.actors.find((x) => x.at === i);
        const g = goodAt(r, i);
        if (a) {
          const p = r.g.point(to);
          Object.assign(a, { at: to, x: p.x, z: p.z, path: [], target: -1, mood: 'seek', t: 0 });
        } else if (g && !goodAt(r, to)) g.at = to;
        else continue;
        break;
      }
      case 'clear':
        if (t.part !== 'none') {
          if (stored(r, i) || (t.part === 'chute' && carried(r, i))) continue;
          t.part = 'none';
          t.set = 0;
          t.timer = 0;
        } else if (t.cover !== 'none') t.cover = 'none';
        else if (t.plant !== 'none') Object.assign(t, { plant: 'none', stage: 0, grow: 0 });
        else if (t.surface !== 'spring') Object.assign(t, { surface: 'grass', soil: 'plain' });
        break;
    }
    changed++;
  }
  if (!changed) return 'Nothing to do there.';
  s.strokes++;
  r.dirty = true;
  return '';
}

/** A chest or lamp placed by hand faces the nearest ditch beside it, or south. */
function faceWater(r: Run, i: number) {
  for (let d = 0; d < 4; d++) {
    const j = r.g.toward(i, d);
    if (j >= 0 && r.s.tiles[j].surface === 'ditch') return d;
  }
  return 1;
}

