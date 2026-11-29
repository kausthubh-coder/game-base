// Residents and wild creatures walk the board. Their actions leave goods at the interaction tile.
// A preset selects the local population. Neither pathfinding nor production knows a meadow name.
import { STEP } from '../../kernel.sim.ts';
import { cell, point, inside, neighbors, type Tile, type Layout } from './board.sim.ts';
import { routeTo } from './route.sim.ts';
import type { Good } from './outcomes.sim.ts';

type Species =
  | 'burrower'
  | 'thistlehog-calmed'
  | 'gearling'
  | 'fox'
  | 'bee'
  | 'frog'
  | 'lanternfly-world'
  | 'rootsnare-calmed'
  | 'boar-calmed'
  | 'wren'
  | 'dax'
  | 'hobb';
export interface FieldActor {
  kind: Species;
  x: number;
  z: number;
  home: number;
  next: number;
  from: number;
  wait: number;
  returning: boolean;
  visited: number;
  cargo: number;
  action: string;
  running: boolean;
  facing: number;
}
export function residents(layout: Layout): FieldActor[] {
  const spawns: Partial<Record<Layout, [Species, number, number][]>> = {
    bait: [['burrower', 8, 2]],
    thistle: [['thistlehog-calmed', 8, 3]],
    pit: [['gearling', 8, 3]],
    hedge: [['fox', 7, 4]],
    apiary: [['bee', 7, 2]],
    pond: [
      ['frog', 2, 4],
      ['lanternfly-world', 8, 3],
    ],
    trap: [['lanternfly-world', 8, 3]],
    roots: [['rootsnare-calmed', 4, 2]],
    furrow: [
      ['wren', 2, 3],
      ['boar-calmed', 2, 4],
    ],
    kitchen: [
      ['dax', 7, 3],
      ['hobb', 7, 1],
    ],
  };
  return (spawns[layout] ?? []).map(([kind, x, z]) => ({
    kind,
    x,
    z,
    home: cell(x, z),
    next: -1,
    from: cell(x, z),
    wait: 0,
    returning: false,
    visited: -1,
    cargo: 0,
    action: 'Watching',
    running: false,
    facing: 1,
  }));
}

interface Habitat {
  tiles: Tile[];
  actors: FieldActor[];
  emit: (item: Good, n: number, i: number) => void;
  hasDrop: (item: Good, i: number) => boolean;
  harvest: (i: number) => number;
  unload: (i: number) => void;
  useGrain: (i: number) => number;
}
const at = (a: FieldActor) => cell(Math.round(a.x), Math.round(a.z));
const rooted = (t: Tile) => t.plant === 'carrot';
const airborne = (a: FieldActor) => a.kind === 'bee' || a.kind === 'lanternfly-world';
export function stepWildlife(h: Habitat) {
  const { tiles, actors } = h;
  const beside = (i: number, test: (t: Tile) => boolean) =>
    neighbors[i].some((j) => test(tiles[j]));
  const lit = (i: number) => tiles[i].lamplit;
  const passes = (a: FieldActor, from: number, to: number) => {
    if (airborne(a)) return true;
    const t = tiles[to];
    if (a.kind === 'burrower' && (lit(to) || t.surface === 'stone')) return false;
    return !t.wet && t.fixture === 'none' && Math.abs(tiles[from].height - t.height) <= 1;
  };
  function go(a: FieldActor, goal: (i: number) => boolean, verb: string) {
    const i = at(a);
    const route = routeTo(i, goal, (from, to) => passes(a, from, to));
    if (!route) {
      a.action =
        (
          {
            burrower: 'Seeking roots in darkness',
            gearling: 'Listening for running waterwheels',
            fox: 'Seeking berries on a wet bank',
            bee: 'Seeking flowers and a bee box',
            'thistlehog-calmed': 'Looking for another thistle patch',
            hobb: 'Waiting for wheat at the stove',
            dax: 'Looking for ripe wheat',
            'lanternfly-world': 'Looking for lamplight',
          } as Partial<Record<Species, string>>
        )[a.kind] ?? 'Waiting for an open path';
      a.wait = 6;
      return false;
    }
    if (route.path.length) {
      a.from = i;
      a.next = route.path[0];
      a.action = verb;
      return false;
    }
    return true;
  }
  function leave(a: FieldActor, verb: string, wait = 20) {
    a.returning = true;
    a.action = verb;
    a.wait = wait;
  }
  function give(a: FieldActor, item: Good, i: number) {
    if (!h.hasDrop(item, i)) h.emit(item, 1, i);
    a.visited = i;
  }
  for (const a of actors) {
    if (a.wait > 0) {
      a.wait--;
      continue;
    }
    const i = at(a),
      t = tiles[i];
    if (a.next >= 0) {
      const p = point(a.next),
        dx = p.x - a.x,
        dz = p.z - a.z;
      if (!passes(a, i, a.next)) {
        a.x = Math.round(a.x);
        a.z = Math.round(a.z);
        a.next = -1;
        continue;
      }
      const distance = Math.hypot(dx, dz),
        stride = STEP * (a.running ? 4.4 : 2.15);
      if (Math.abs(dx) > 0.001) a.facing = Math.sign(dx);
      if (distance > stride) {
        a.x += (stride * dx) / distance;
        a.z += (stride * dz) / distance;
        continue;
      }
      const landed = a.next;
      a.x = p.x;
      a.z = p.z;
      a.next = -1;
      if (a.kind === 'boar-calmed') {
        tiles[landed].furrow = true;
        if (tiles[landed].buriedBrass) {
          h.emit('old_brass', 1, landed);
          tiles[landed].buriedBrass = false;
        }
      }
      if (
        a.kind === 'gearling' &&
        !a.returning &&
        tiles[landed].height < tiles[a.from].height &&
        tiles[landed].surface === 'stone' &&
        !lit(landed)
      ) {
        give(a, 'gear_spring', landed);
        a.action = 'Stopped in the pit';
        a.wait = 16;
      }
      continue;
    }
    if (a.returning) {
      if (go(a, (j) => j === a.home, 'Heading home')) {
        a.returning = false;
        a.visited = -1;
        a.action = 'Resting';
        a.wait = 28;
      }
      continue;
    }
    switch (a.kind) {
      case 'burrower': {
        const reachableRoot = (j: number) =>
          rooted(tiles[j]) && !lit(j) && tiles[j].fixture === 'none';
        const direct = routeTo(i, reachableRoot, (from, to) => passes(a, from, to));
        // A root behind a barrier remains bait only when the creature cannot walk around to eat it.
        const scentAtBarrier = (j: number) =>
          neighbors[j].some((f) => {
            if (tiles[f].fixture !== 'fence') return false;
            const here = point(j),
              rail = point(f),
              x = 2 * rail.x - here.x,
              z = 2 * rail.z - here.z;
            return inside(x, z) && rooted(tiles[cell(x, z)]) && !lit(cell(x, z));
          });
        if (
          !go(
            a,
            direct ? reachableRoot : (j) => !lit(j) && scentAtBarrier(j),
            'Tunneling toward roots',
          )
        )
          break;
        if (rooted(t)) t.plant = 'none';
        t.furrow = true;
        give(a, 'copper', i);
        leave(a, 'Surfacing with copper');
        break;
      }
      case 'thistlehog-calmed': {
        const post = neighbors[i].find((j) => tiles[j].fixture === 'post');
        if (post !== undefined && post !== a.visited && !h.hasDrop('quill', i)) {
          give(a, 'quill', i);
          a.visited = post;
          a.action = 'Scratching its side';
          a.wait = 16;
          break;
        }
        if (t.plant === 'thistle') {
          a.home = i;
          a.visited = -1;
          a.running = beside(i, (k) => k.fixture === 'clapper');
        }
        go(
          a,
          (j) => tiles[j].plant === 'thistle' && j !== a.home,
          a.running ? 'Bolting from the clapper' : 'Grazing between thistles',
        );
        break;
      }
      case 'gearling': {
        if (a.visited === i) {
          if (!beside(i, (k) => k.fixture === 'pusher')) {
            a.action = 'Stopped · needs a pusher';
            a.wait = 6;
            break;
          }
          leave(a, 'Pushed out of the pit', 10);
          break;
        }
        if (
          go(a, (j) => beside(j, (k) => k.wet && k.fixture === 'wheel'), 'Rolling toward the wheel')
        )
          leave(a, 'At the wheel');
        break;
      }
      case 'fox': {
        if (a.cargo) {
          if (go(a, (j) => j === a.home, 'Carrying seeds to the den')) {
            give(a, 'carrot_seeds', i);
            give(a, 'sunroot_seeds', i);
            a.cargo = 0;
            a.action = 'Burying seeds';
            a.wait = 25;
          }
        } else if (
          !h.hasDrop('carrot_seeds', a.home) &&
          go(a, (j) => tiles[j].plant === 'hedge' && tiles[j].damp, 'Following the berry scent')
        ) {
          a.cargo = 1;
          a.wait = 20;
          a.action = 'Eating berries';
        }
        break;
      }
      case 'bee': {
        if (!tiles.some((k) => k.fixture === 'hive')) {
          a.action = 'Looking for a bee box';
          a.wait = 8;
          break;
        }
        if (!a.cargo) {
          if (go(a, (j) => tiles[j].plant === 'flower', 'Flying to flowers')) {
            for (const j of neighbors[i])
              if (tiles[j].crop >= 0 && tiles[j].crop < 3 && tiles[j].damp && !tiles[j].shaded)
                tiles[j].growth += 20;
            a.cargo = 1;
            a.action = 'Collecting pollen';
            a.wait = 17;
          }
        } else if (go(a, (j) => tiles[j].fixture === 'hive', 'Carrying pollen to the box')) {
          give(a, 'honey', i);
          give(a, 'wax', i);
          a.cargo = 0;
          a.action = 'Storing honey and wax';
          a.wait = 25;
        }
        break;
      }
      case 'lanternfly-world': {
        const frog = actors.find((b) => b.kind === 'frog');
        if (
          frog &&
          beside(at(frog), (k) => k.wet) &&
          (i === at(frog) || neighbors[i].includes(at(frog))) &&
          lit(i)
        ) {
          give(a, 'frog_slick', at(frog));
          frog.action = 'Catching a lanternfly';
          frog.wait = 20;
          leave(a, 'Darting away');
          break;
        }
        if (go(a, (j) => tiles[j].fixture === 'lamp', 'Flying toward the lamp')) {
          give(a, 'glow_dust', i);
          leave(a, 'Shedding dust at the lamp');
        }
        break;
      }
      case 'frog':
        a.action = 'Watching the bank';
        a.wait = 8;
        break;
      case 'rootsnare-calmed':
        if (t.shaded) {
          a.action = 'Awake in shade';
          a.cargo = 0;
          break;
        }
        a.action = 'Sleeping in sunlight';
        if (++a.cargo >= 45) {
          give(a, 'vine_rope', i);
          a.cargo = 0;
        }
        break;
      case 'wren':
        if (
          go(
            a,
            (j) => j !== a.visited && (j === a.home || tiles[j].plant === 'thistle'),
            'Walking the furrow',
          )
        ) {
          a.visited = i;
          a.wait = 20;
        }
        break;
      case 'boar-calmed': {
        const wren = actors.find((b) => b.kind === 'wren');
        if (
          beside(i, (k) => k.fixture === 'post') &&
          !h.hasDrop('tusk_tip', i) &&
          a.visited !== i
        ) {
          give(a, 'tusk_tip', i);
          a.action = 'Rubbing the gatepost';
          a.wait = 20;
          break;
        }
        if (!beside(i, (k) => k.fixture === 'post')) a.visited = -1;
        if (wren) go(a, (j) => j === at(wren), 'Rooting behind Wren');
        break;
      }
      case 'dax':
        if (a.cargo) {
          if (
            go(
              a,
              (j) => beside(j, (k) => k.fixture === 'stove') && !h.hasDrop('wheat', j),
              'Hauling wheat to the kitchen',
            )
          ) {
            h.unload(i);
            a.cargo = 0;
            a.action = 'Setting wheat by the stove';
            a.wait = 12;
          }
        } else if (
          tiles.some((k) => k.fixture === 'stove') &&
          go(a, (j) => tiles[j].crop === 3, 'Walking to ripe wheat')
        ) {
          a.cargo = h.harvest(i);
          t.crop = 0;
          t.growth = 0;
          a.action = 'Harvesting and replanting';
          a.wait = 20;
        }
        break;
      case 'hobb': {
        if (a.cargo >= 2) {
          if (
            go(a, (j) => beside(j, (k) => k.fixture === 'stove'), 'Bringing grain to the stove') &&
            !h.hasDrop('bread', i)
          ) {
            give(a, 'bread', i);
            a.cargo -= 2;
            a.action = 'Bread out of the oven';
            a.wait = 20;
          }
        } else if (
          go(
            a,
            (j) => beside(j, (k) => k.fixture === 'stove') && h.hasDrop('wheat', j),
            'Walking to the delivered grain',
          )
        ) {
          a.cargo += h.useGrain(i);
          a.action = 'Mixing dough at the stove';
          a.wait = 24;
        }
        break;
      }
    }
  }
}
