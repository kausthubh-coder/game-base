// The standard hand of section 4: it comes by once a minute and gets up to 4 strokes a visit for V1, 2 for V2
// and none for V3. It does what a player tending the farm would: pull a gate on ripe wheat, free a jammed
// Gearling, shade a Rootsnare, carry wheat to the kitchen, pick up the farm's goods, cut ripe wheat, and sow
// or replant what the build had planted. Each line it strokes is the one that covers the most.
import { LAB_GRID, isChest, type Grid } from './board.sim.ts';
import { ripe } from './crops.sim.ts';
import { stored, storedOf } from './goods.sim.ts';
import type { Lab } from './lab.sim.ts';
import type { Tier } from './meadows.sim.ts';
import { GOODS, HAND, PEOPLE } from './numbers.sim.ts';
import type { Item, Run } from './state.sim.ts';
import type { Stroke } from './strokes.sim.ts';

/** Every line of 1 to 4 tiles on a board, worked out once for each grid. */
const linesOf = new WeakMap<Grid, number[][]>();
function lines(g: Grid) {
  let out = linesOf.get(g);
  if (out) return out;
  out = [];
  for (let z = 0; z < g.depth; z++)
    for (let x = 0; x < g.width; x++)
      for (let n = 1; n <= GOODS.strokeTiles; n++) {
        if (x + n <= g.width) out.push(Array.from({ length: n }, (_, k) => g.cell(x + k, z)));
        if (n > 1 && z + n <= g.depth) out.push(Array.from({ length: n }, (_, k) => g.cell(x, z + k)));
      }
  linesOf.set(g, out);
  return out;
}
/** The line covering the most of `want`, shortest first among equals. */
export function bestLine(want: ReadonlySet<number>, g: Grid = LAB_GRID) {
  let best: number[] | null = null,
    score = 0;
  for (const l of lines(g)) {
    let n = 0;
    for (const i of l) if (want.has(i)) n++;
    if (n > score || (n === score && best && l.length < best.length)) {
      best = l;
      score = n;
    }
  }
  return score ? best : null;
}

export interface Hand {
  visit(): void;
  strokes: number;
}

export function createHand(lab: Lab, tier: Tier, good: Item): Hand {
  const r = lab.run;
  const { size, neighbors, toward } = r.g;
  const budget = HAND.strokes[tier];
  // A fox's packets come as carrot and sunroot in turn; both are its farm's goods.
  const kinds: Item[] = good === 'carrot_seeds' ? ['carrot_seeds', 'sunroot_seeds'] : [good];
  // What the build planted, so the hand cuts, sows and replants the same tiles. What the meadow started with
  // is not the player's to tend.
  const sown: number[] = [],
    carrots: number[] = [];
  for (let i = 0; i < size; i++) {
    const t = r.s.tiles[i],
      was = r.pristine.tiles[i].plant;
    if (t.plant === 'wheat' && was !== 'wheat') sown.push(i);
    if (t.plant === 'carrot' && was !== 'carrot') carrots.push(i);
  }
  const hand = { strokes: 0, visit };
  function visit() {
    let left = budget;
    const use = (st: Stroke) => {
      if (left <= 0) return false;
      if (lab.stroke(st) !== '') return false;
      left--;
      hand.strokes++;
      return true;
    };
    const lines = (tool: Stroke['tool'], want: Set<number>, extra: Partial<Stroke> = {}) => {
      while (left > 0 && want.size) {
        const l = bestLine(want, r.g);
        if (!l || !use({ tool, tiles: l, ...extra })) break;
        for (const i of l) want.delete(i);
      }
    };
    if (left <= 0) return;
    // Pull a gate whose furrow holds ripe wheat.
    for (let i = 0; i < size; i++)
      if (r.s.tiles[i].part === 'gate' && furrowRipe(r, i) >= PEOPLE.tendRipe) use({ tool: 'pull', tiles: [i] });
    // Shove a Gearling that has jammed a wheel into the water beside it.
    for (const a of r.s.actors) {
      if (a.kind !== 'gearling' || a.mood !== 'blocked' || a.at < 0) continue;
      for (let d = 0; d < 4; d++) {
        const j = toward(a.at, d);
        if (j >= 0 && r.land.water[j] && r.land.flow[j] >= 0 && r.s.tiles[j].part === 'none') {
          use({ tool: 'shove', tiles: [a.at], face: d });
          break;
        }
      }
    }
    // Shade a Rootsnare that has grown its vines.
    for (const a of r.s.actors)
      if (a.kind === 'rootsnare' && a.n >= 1 && r.s.tiles[a.at].cover === 'hatch')
        use({ tool: 'pull', tiles: [a.at] });
    // The kitchen: lift wheat from a field chest into the pantry, and the bread off the table.
    if (good === 'bread') kitchen(use);
    lines('pickup', new Set(r.s.goods.filter((g) => kinds.includes(g.item) && !g.held).map((g) => g.at)));
    // Then clear what lies on the rows the build planted, so the crop and the beasts can use them again.
    const planted = new Set(sown);
    lines('pickup', new Set(r.s.goods.filter((g) => planted.has(g.at) && !g.held).map((g) => g.at)));
    lines('harvest', new Set(sown.filter((i) => ripe(r.s.tiles[i]))));
    const sower = r.s.actors.some((a) => a.job === 'sow');
    if (!sower)
      lines(
        'sow',
        new Set(
          sown.filter((i) => {
            const t = r.s.tiles[i];
            return !r.land.water[i] && (t.plant === 'none' || (t.plant === 'wheat' && !t.sown && t.stage < 3));
          }),
        ),
      );
    lines('plant', new Set(carrots.filter((i) => r.s.tiles[i].plant === 'none')), { plant: 'carrot' });
  }
  function kitchen(use: (st: Stroke) => boolean) {
    let pantry = -1,
      table = -1,
      field = -1;
    for (let i = 0; i < size; i++) {
      const p = r.s.tiles[i].part;
      if (p === 'table') table = i;
      if (!isChest(p)) continue;
      if (neighbors[i].some((j) => r.s.tiles[j].part === 'stove')) pantry = i;
      else if (field < 0 || stored(r, i) > stored(r, field)) field = i;
    }
    if (table >= 0 && stored(r, table)) use({ tool: 'take', tiles: [table] });
    if (pantry >= 0 && field >= 0 && storedOf(r, field, 'wheat') > 0) {
      const before = r.s.bag.wheat;
      if (use({ tool: 'take', tiles: [field] }) && r.s.bag.wheat > before) use({ tool: 'put', tiles: [pantry], item: 'wheat' });
    }
  }
  return hand;
}

/** Ripe wheat in the dry furrow a gate holds back: the ditch tiles joined to it that carry no water. */
function furrowRipe(r: Run, gate: number) {
  const seen = new Set([gate]),
    queue = [gate];
  let n = 0;
  for (let k = 0; k < queue.length; k++)
    for (const j of r.g.neighbors[queue[k]]) {
      const t = r.s.tiles[j];
      if (seen.has(j) || t.surface !== 'ditch' || r.land.water[j]) continue;
      seen.add(j);
      queue.push(j);
      if (ripe(t)) n++;
    }
  return n;
}
