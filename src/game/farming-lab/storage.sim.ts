// Chutes and the storehouse on the lab board (docs/round-nov29/storage.md). The rules of carrying and of the
// network are src/game/storage's; this file says which tiles make a chute line and which chests a storehouse
// reaches.
import { isChest } from './board.sim.ts';
import { storeOf } from './goods.sim.ts';
import type { Item, LabState, Run } from './state.sim.ts';
import { newChute, stepChutes, type ChuteLink, type ChuteState } from '../storage/chute.sim.ts';
import { CHUTE, STOREHOUSE } from '../storage/numbers.sim.ts';

/** A line of chute tiles: the chest behind its first tile, its tiles in order, and the chest it ends at (-1 when
 * the line is broken). */
export interface Line {
  from: number;
  tiles: number[];
  to: number;
}

const behind = (r: Run, i: number) => r.g.toward(i, (r.s.tiles[i].face + 2) % 4);

function findLines(r: Run) {
  const { s } = r,
    { toward } = r.g;
  const lines: Line[] = [];
  for (const i of r.land.busy) {
    if (s.tiles[i].part !== 'chute') continue;
    const from = behind(r, i);
    if (from < 0 || !isChest(s.tiles[from].part)) continue;
    const tiles = [i];
    let to = -1;
    for (let at = i; tiles.length <= CHUTE.longest; ) {
      const next = toward(at, s.tiles[at].face);
      if (next < 0 || next === from) break;
      const p = s.tiles[next].part;
      if (isChest(p)) {
        to = next;
        break;
      }
      if (p !== 'chute' || tiles.includes(next) || tiles.length === CHUTE.longest) break;
      tiles.push(next);
      at = next;
    }
    lines.push({ from, tiles, to });
  }
  return lines;
}

// Lines change only with the tiles, so they are found again only after a stroke or a load.
const cache = new WeakMap<LabState, { strokes: number; chutes: number; lines: Line[] }>();
const NONE: Line[] = [];
export function chuteLines(r: Run): Line[] {
  const s = r.s;
  let chutes = 0;
  for (const i of r.land.busy) if (s.tiles[i].part === 'chute') chutes++;
  if (!chutes) return NONE;
  const hit = cache.get(s);
  if (hit && hit.strokes === s.strokes && hit.chutes === chutes) return hit.lines;
  const lines = findLines(r);
  cache.set(s, { strokes: s.strokes, chutes, lines });
  return lines;
}

/** The chute line a tile belongs to, if it belongs to one. */
export const lineOf = (r: Run, i: number) => chuteLines(r).find((l) => l.tiles.includes(i));

/** The saved state of the chute line through tile `i`: its filter and the goods inside it. A lone chute tile
 * keeps its own, so a filter set before the line is finished is kept. */
export function chuteOf(r: Run, i: number): ChuteState<Item> | undefined {
  if (r.s.tiles[i].part !== 'chute') return undefined;
  const key = lineOf(r, i)?.tiles[0] ?? i;
  return (r.s.chutes[key] ??= newChute<Item>());
}
/** Goods inside the chute line through tile `i`. */
export const carried = (r: Run, i: number) => {
  const l = lineOf(r, i);
  return l ? (r.s.chutes[l.tiles[0]]?.carrying.length ?? 0) : 0;
};

/** A chute placed by hand carries a line on, or faces away from the chest beside it, or south. */
export function chuteFace(r: Run, i: number) {
  const { toward } = r.g;
  for (let d = 0; d < 4; d++) {
    const j = toward(i, d);
    if (j >= 0 && r.s.tiles[j].part === 'chute' && toward(j, r.s.tiles[j].face) === i) return r.s.tiles[j].face;
  }
  for (let d = 0; d < 4; d++) {
    const j = toward(i, d);
    if (j >= 0 && isChest(r.s.tiles[j].part)) return (d + 2) % 4;
  }
  return 1;
}

/** One step of every chute line on the board. */
export function stepStorage(r: Run) {
  const lines = chuteLines(r);
  if (!lines.length) return;
  const links: ChuteLink<Item>[] = [];
  for (const l of lines) {
    const key = l.tiles[0];
    links.push({
      chute: (r.s.chutes[key] ??= newChute<Item>()),
      from: storeOf(r, l.from),
      to: l.to >= 0 ? storeOf(r, l.to) : null,
      length: l.tiles.length,
    });
  }
  stepChutes(links);
}

/** The chests a storehouse links, nearest first: every chest within reach, then every chest joined to one of those
 * by a chute line, either way along it. */
export function network(r: Run, house: number): number[] {
  if (r.s.tiles[house]?.part !== 'storehouse') return [];
  const found: number[] = [];
  const { apart } = r.g;
  r.g.square(house, STOREHOUSE.reach, (i) => {
    if (isChest(r.s.tiles[i].part)) found.push(i);
  });
  const lines = chuteLines(r);
  for (let k = 0; k < found.length; k++)
    for (const l of lines) {
      if (l.to < 0) continue;
      if (l.from === found[k] && !found.includes(l.to)) found.push(l.to);
      if (l.to === found[k] && !found.includes(l.from)) found.push(l.from);
    }
  return found.sort((a, b) => apart(house, a) - apart(house, b) || a - b);
}
