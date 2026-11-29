// The rooms behind doors, as data. A room is a small place of its own: a grid of cells, a door back out,
// a few things to look at and, when they are home, the person who keeps it. Both looks draw the same room:
// `?interiors=3d` builds it in the engine (src/game/views/interior-3d.ts), `?interiors=2d` lays a painted picture
// over the same grid (src/game/views/interior-2d.ts). The rules (interiors.sim.ts) walk the hero on the grid.
//
// The grid: one character a block, x east from the west wall, z south from the north wall.
//   #  wall          .  floor        D  the door out (walk onto it, or press E beside it)
//   h  hearth        r  rack         b  bunk          t  table         c  counter
// Every letter but `.` and `D` is solid. A new room is one more entry in ROOMS and nothing else.

import type { NpcId } from '../content/ids.ts';

export type RoomId = 'lodge';

/** Something in the room the player can walk up to and press E at. */
export interface RoomThing {
  id: string;
  /** Where its prompt is reached from: the middle of its front, in the room's blocks. */
  x: number;
  z: number;
  /** The words after "E:". */
  prompt: string;
  /** What it says, as a toast. */
  says: string;
}

/** The person who keeps the room. They stand here while they are at home in the world. */
export interface RoomKeeper {
  npc: NpcId;
  sprite: string;
  x: number;
  z: number;
  /** Radians, as `Player.facing`: 0 north, a quarter turn east. */
  facing: number;
}

export interface RoomDef {
  id: RoomId;
  /** The prompt outside says "Go into" this, and the prompt inside "Back out to" the place. */
  name: string;
  /**
   * The world's door: the region place it is found by (its doorstep), how far the doorway is from it in blocks east
   * and south, and the prompt's reach from the doorway. The keeper of the room may stand on the doorstep itself, so
   * the doorway is where the door's prompt wins.
   */
  door: { place: string; x: number; z: number; reach: number };
  grid: readonly string[];
  /** Where the hero stands after coming in, and the way they face. */
  spawn: { x: number; z: number; facing: number };
  things: readonly RoomThing[];
  keeper: RoomKeeper | null;
  /** Lamp light inside, 0 to 15, as the world's block light. It lights the sprites. */
  light: number;
}

export const SOLID = new Set(['#', 'h', 'r', 'b', 't', 'c']);
export const DOOR = 'D';

export const ROOMS: Readonly<Record<RoomId, RoomDef>> = {
  // Tamsin's Lodge on the Lantern Green: the town's inn, where she keeps the spare axe (hints.ts, `axe.lost`).
  lodge: {
    id: 'lodge',
    name: 'the Lodge',
    door: { place: 'lodge', x: 0, z: -1.5, reach: 1.8 },
    grid: [
      '#############',
      '#hhh...rr.bb#',
      '#.........bb#',
      '#...........#',
      '#..tt.......#',
      '#..tt...cccc#',
      '#...........#',
      '#...........#',
      '#...........#',
      '######D######',
    ],
    spawn: { x: 6.5, z: 8.2, facing: 0 },
    things: [
      { id: 'hearth', x: 2.5, z: 2.4, prompt: 'Warm your hands', says: 'The fire is banked low. The kettle over it is still warm.' },
      { id: 'rack', x: 8, z: 2.4, prompt: 'Look at the rack', says: 'A spare axe on two pegs. Tamsin keeps it for people who lose theirs.' },
      { id: 'bunk', x: 10, z: 3.4, prompt: 'Look at the bunks', says: 'Two bunks, made tight. Ten coin a night, says a card on the post.' },
      { id: 'table', x: 4, z: 6.4, prompt: 'Look at the table', says: 'A ledger of lodgers. The last name in it is three winters old.' },
    ],
    keeper: { npc: 'tamsin', sprite: 'tamsin', x: 10, z: 4.4, facing: Math.PI },
    light: 13,
  },
};

/** The cell's character, or a wall outside the grid. */
export function cellAt(room: RoomDef, x: number, z: number): string {
  const row = room.grid[Math.floor(z)];
  if (!row) return '#';
  return row[Math.floor(x)] ?? '#';
}

export const isSolid = (room: RoomDef, x: number, z: number): boolean => SOLID.has(cellAt(room, x, z));

/** The middle of the door cell, on its inner edge: where the prompt to leave is reached. */
export function doorOf(room: RoomDef): { x: number; z: number } {
  for (let z = 0; z < room.grid.length; z++) {
    const x = room.grid[z].indexOf(DOOR);
    if (x >= 0) return { x: x + 0.5, z };
  }
  throw new Error(`room ${room.id} has no door`);
}

export function sizeOf(room: RoomDef): { w: number; d: number } {
  return { w: room.grid[0].length, d: room.grid.length };
}
