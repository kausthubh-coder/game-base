// A stroke is one use of one tool over at most 4 tiles in a line (section 3.2). Every edit the player makes is a
// stroke, and the lab counts them.
import { DEPTH, WIDTH, neighbors, point, toward, type Part, type Plant } from './board.sim.ts';
import { cutWheat } from './crops.sim.ts';
import { capacity, giveInto, goodAt, storeOf, stored, take } from './goods.sim.ts';
import { BOARD, GOODS, HAND, PARTS, steps } from './numbers.sim.ts';
import type { Item, Run } from './state.sim.ts';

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
  | 'clear';
export interface Stroke {
  tool: Tool;
  tiles: number[];
  plant?: Exclude<Plant, 'none' | 'wheat'>;
  part?: Exclude<Part, 'none'>;
  /** A placed part's facing, or the way a shove pushes. */
  face?: number;
  /** A clock's period in seconds. */
  period?: number;
  /** What a put stroke puts in a chest; everything when left out. */
  item?: Item;
}

/** True when the tiles are distinct, at most 4, and one straight run of neighbours. */
export function inLine(tiles: readonly number[]) {
  if (tiles.length < 1 || tiles.length > GOODS.strokeTiles) return false;
  const ps = tiles.map(point);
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
    for (const j of neighbors[group[k]])
      if (r.s.tiles[j].cover === 'hatch' && !group.includes(j)) group.push(j);
  return group;
};

/** Plays one stroke. Returns an empty string, or why nothing happened. */
export function stroke(r: Run, st: Stroke): string {
  if (!st.tiles.every((i) => i >= 0 && i < WIDTH * DEPTH)) return 'Choose tiles on the board.';
  if (!inLine(st.tiles)) return 'A stroke is one line of up to four tiles.';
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
        Object.assign(t, { plant: st.plant, stage: 1, grow: 0, sown: false });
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
        t.face = st.face ?? faceWater(r, i);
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
        // Lift up to a carry's worth from a chest or table into the bag.
        const bin = s.stores[i];
        if (!bin) continue;
        let room = HAND.carry;
        for (const k of Object.keys(bin) as Item[]) {
          const n = Math.min(room, bin[k]);
          if (!n) continue;
          bin[k] -= n;
          s.bag[k] += n;
          room -= n;
        }
        if (room === HAND.carry) continue;
        break;
      }
      case 'put': {
        // Put what the bag holds into a chest: the bag's goods were already counted when they reached it.
        if (s.tiles[i].part !== 'chest') continue;
        let room = capacity(r, i) - stored(r, i);
        for (const k of Object.keys(s.bag) as Item[]) {
          if (st.item && k !== st.item) continue;
          const n = Math.min(room, s.bag[k]);
          if (!n) continue;
          s.bag[k] -= n;
          storeOf(r, i)[k] += n;
          room -= n;
        }
        break;
      }
      case 'harvest': {
        if (t.plant !== 'wheat' || t.stage < 3) continue;
        const cut = cutWheat(r, i);
        giveInto(r, i, 'wheat', cut.count, 'wheat', cut.earned, 'hand');
        break;
      }
      case 'pull':
        if (t.part === 'gate') t.timer = steps(PARTS.gateOpen);
        else if (t.cover === 'hatch')
          for (const j of hatchGroup(r, i)) s.tiles[j].timer = steps(PARTS.hatchShut);
        else continue;
        break;
      case 'lever':
        if (t.part === 'gate') t.set = t.set ? 0 : 1;
        else if (t.cover === 'hatch') {
          const v = t.set ? 0 : 1;
          for (const j of hatchGroup(r, i)) s.tiles[j].set = v;
        } else continue;
        break;
      case 'shove': {
        const to = toward(i, st.face ?? 1);
        if (to < 0) continue;
        const a = s.actors.find((x) => x.at === i);
        const g = goodAt(r, i);
        if (a) {
          const p = point(to);
          Object.assign(a, { at: to, x: p.x, z: p.z, path: [], target: -1, mood: 'seek', t: 0 });
        } else if (g && !goodAt(r, to)) g.at = to;
        else continue;
        break;
      }
      case 'clear':
        if (t.part !== 'none') {
          if (stored(r, i)) continue;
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
    const j = toward(i, d);
    if (j >= 0 && r.s.tiles[j].surface === 'ditch') return d;
  }
  return 1;
}

