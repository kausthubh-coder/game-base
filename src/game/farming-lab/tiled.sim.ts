// The lab's meadows side by side at their third build, with their casts: a board the size of the campaign's land
// (8 across and 4 down make 128 by 48) on which every farm's rule has work at once. For the size test, the crops
// test and tools/farm-step-bench.ts; the game never loads it.
import type { Actor } from './state.sim.ts';
import { LAB_GRID, makeGrid, type Grid, type Tile } from './board.sim.ts';
import { Ground, MEADOWS, type MeadowId } from './meadows.sim.ts';
import type { Species } from './state.sim.ts';

export interface TiledMeadows {
  grid: Grid;
  /** The third builds. */
  tiles: Tile[];
  /** Each meadow before its builds, for `earned`. */
  untouched: Tile[];
  /** Each meadow's creatures and cast, moved onto the big board. */
  cast: [kind: Species, at: number, fields: Partial<Actor>][];
  /** Where each kind comes from, the first meadow's that has one. */
  spawns: Partial<Record<Species, number>>;
}

export function tiledMeadows(cols = 8, rows = 4): TiledMeadows {
  const grid = makeGrid(cols * LAB_GRID.width, rows * LAB_GRID.depth);
  const ids = Object.keys(MEADOWS) as MeadowId[];
  const tiles: Tile[] = new Array(grid.size),
    untouched: Tile[] = new Array(grid.size);
  const cast: TiledMeadows['cast'] = [];
  const spawns: TiledMeadows['spawns'] = {};
  for (let k = 0; k < cols * rows; k++) {
    const m = MEADOWS[ids[k % ids.length]];
    const ox = (k % cols) * LAB_GRID.width,
      oz = Math.floor(k / cols) * LAB_GRID.depth;
    const to = (i: number) => grid.cell(ox + (i % LAB_GRID.width), oz + Math.floor(i / LAB_GRID.width));
    const ground = new Ground();
    m.ground(ground);
    const before = structuredClone(ground.tiles);
    m.v3(ground);
    for (let i = 0; i < LAB_GRID.size; i++) {
      tiles[to(i)] = ground.tiles[i];
      untouched[to(i)] = before[i];
    }
    for (const [kind, x, z, fields = {}] of [...(m.actors ?? []), ...(m.cast?.V3 ?? [])]) {
      const moved: Record<string, unknown> = { ...fields };
      for (const key of ['home', 'post', 'post2'] as const)
        if (typeof moved[key] === 'number' && (moved[key] as number) >= 0) moved[key] = to(moved[key] as number);
      cast.push([kind as Species, to(LAB_GRID.cell(x, z)), moved as Partial<Actor>]);
    }
    for (const [kind, [x, z]] of Object.entries(m.spawns ?? {}) as [Species, [number, number]][])
      spawns[kind] ??= to(LAB_GRID.cell(x, z));
  }
  return { grid, tiles, untouched, cast, spawns };
}
