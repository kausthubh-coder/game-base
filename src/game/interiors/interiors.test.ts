// Going through the Lodge's door and back, through the real rules (src/game/play's harness). The view's part,
// the body waiting on the doorstep and the picture, is checked in the browser (docs/round-nov29/interiors.md).

import { expect, test } from 'bun:test';
import { newPlay, type Play } from '../play/harness.sim.ts';
import { FADE, install, type InteriorsApi, type InteriorsOptions } from './interiors.sim.ts';
import { ROOMS, doorOf, isSolid, sizeOf } from './rooms.sim.ts';

/** A new game standing on the Lodge's doorstep, past the first night so the town is at home. */
function atTheLodge(options: InteriorsOptions = {}): { p: Play; rooms: InteriorsApi } {
  const p = newPlay();
  const rooms = install(p.kernel, options);
  p.sys.quests.skipTo('ground');
  p.teleport('lodge');
  p.advance(0.2);
  // Up to the doorway, past the doorstep where Tamsin stands by day.
  const door = rooms.doorAt('lodge');
  p.walkTo({ x: door.x, y: door.y, z: door.z + 0.5 }, { within: 0.3 });
  return { p, rooms };
}

/** Walks the room's grid straight at a spot, as far as the walls let it. */
function walkTo(rooms: InteriorsApi, x: number, z: number): void {
  for (let i = 0; i < 400; i++) {
    const at = rooms.inside()!, gx = x - at.x, gz = z - at.z;
    if (Math.hypot(gx, gz) < 0.05) return;
    rooms.walk(gx, gz, Math.min(0.05, Math.hypot(gx, gz) / 4.4));
  }
}

/** Plays steps until the picture is clear again. */
function settle(p: Play): void {
  p.advance(FADE * 2 + 0.2);
}

function goIn(p: Play, rooms: InteriorsApi): void {
  expect(p.prompt()).toBe('Go into the Lodge');
  expect(p.interact()).toBe('Go into the Lodge');
  settle(p);
  expect(rooms.inside()?.room).toBe('lodge');
}

test('every room is closed by walls, has one door, and its spawn, things and keeper stand on floor', () => {
  for (const room of Object.values(ROOMS)) {
    const { w, d } = sizeOf(room);
    for (const row of room.grid) expect(row.length, room.id).toBe(w);
    for (let x = 0; x < w; x++) {
      expect(room.grid[0][x], `${room.id} north wall`).toBe('#');
      expect(['#', 'D'], `${room.id} south wall`).toContain(room.grid[d - 1][x]);
    }
    for (let z = 0; z < d; z++) expect([room.grid[z][0], room.grid[z][w - 1]], `${room.id} side walls`).toEqual(['#', '#']);
    expect(room.grid.join('').split('D').length - 1, room.id).toBe(1);
    expect(isSolid(room, room.spawn.x, room.spawn.z)).toBe(false);
    for (const t of room.things) expect(isSolid(room, t.x, t.z), `${room.id}:${t.id}`).toBe(false);
    if (room.keeper) expect(isSolid(room, room.keeper.x, room.keeper.z), `${room.id} keeper`).toBe(false);
  }
});

test('in through the door and out again: the same place in the world and the same facing', () => {
  const { p, rooms } = atTheLodge();
  p.game.player.facing = 2.1;
  const before = { ...p.game.player.pos, facing: p.game.player.facing };
  goIn(p, rooms);
  // Walk about the room: up to the table and back toward the door.
  for (let i = 0; i < 20; i++) rooms.walk(-1, -1, 0.05);
  expect(rooms.inside()!.moving).toBe(true);
  expect(rooms.inside()!.x).toBeLessThan(ROOMS.lodge.spawn.x);
  expect(rooms.leave()).toBe(true);
  settle(p);
  expect(rooms.inside()).toBeNull();
  const back = rooms.takeReturn();
  expect(back).toEqual({ x: before.x, y: before.y, z: before.z, facing: before.facing });
  // Taken once.
  expect(rooms.takeReturn()).toBeNull();
  expect(p.game.player.pos).toEqual({ x: before.x, y: before.y, z: before.z });
});

test('the picture goes dark before the room and clears after it, and the hero cannot walk in the dark', () => {
  const { p, rooms } = atTheLodge();
  rooms.enter('lodge');
  p.advance(FADE / 2);
  expect(rooms.inside()).toBeNull();
  expect(rooms.fade()).toBeGreaterThan(0.3);
  expect(rooms.refusal()).toBe('fading');
  p.advance(FADE / 2 + 0.05);
  const inside = rooms.inside()!;
  expect(inside.room).toBe('lodge');
  expect(rooms.fade()).toBeGreaterThan(0.6);
  const { x, z } = inside;
  rooms.walk(0, -1, 0.05);
  expect([rooms.inside()!.x, rooms.inside()!.z]).toEqual([x, z]);
  settle(p);
  expect(rooms.fade()).toBe(0);
  rooms.walk(0, -1, 0.05);
  expect(rooms.inside()!.z).toBeLessThan(z);
});

test('walls stop the hero, and walking onto the door goes out', () => {
  const { p, rooms } = atTheLodge();
  goIn(p, rooms);
  for (let i = 0; i < 80; i++) rooms.walk(-1, 0, 0.05);
  expect(rooms.inside()!.x).toBeCloseTo(1.3, 3);
  // Back to the door's column, then south onto the door.
  const door = doorOf(ROOMS.lodge);
  walkTo(rooms, door.x, 8);
  for (let i = 0; i < 40 && !rooms.fading(); i++) rooms.walk(0, 1, 0.05);
  expect(rooms.fading()).toBe(true);
  settle(p);
  expect(rooms.inside()).toBeNull();
  expect(rooms.takeReturn()).not.toBeNull();
});

test('walking at the door from a little to one side still goes out through it', () => {
  for (const off of [-0.8, -0.45, 0.45, 0.8]) {
    const { p, rooms } = atTheLodge();
    goIn(p, rooms);
    const door = doorOf(ROOMS.lodge);
    walkTo(rooms, door.x + off, 7.5);
    for (let i = 0; i < 60 && !rooms.fading(); i++) rooms.walk(0, 1, 0.05);
    expect(rooms.fading(), `${off}`).toBe(true);
  }
});

test('inside, E answers only the room: its things, its keeper and its door', () => {
  const { p, rooms } = atTheLodge({ home: () => true });
  goIn(p, rooms);
  // Nothing within reach at the spawn but the door.
  expect(p.prompt()).toBe('Go outside');
  walkTo(rooms, 6.5, 2.4);
  walkTo(rooms, 2.5, 2.4);
  expect(p.prompt()).toBe('Warm your hands');
  const said = p.said.length;
  p.interact();
  expect(p.said.slice(said)).toContain(ROOMS.lodge.things[0].says);
  // Over to the counter, where Tamsin stands behind it.
  const keeper = ROOMS.lodge.keeper!;
  walkTo(rooms, 6.5, 6.5);
  walkTo(rooms, keeper.x, 6.5);
  expect(p.prompt()).toBe('Talk to Tamsin');
  p.interact();
  expect(p.sys.talk.active).toBe(true);
  // Mid-conversation the door will not open and nothing else is offered.
  expect(rooms.leave()).toBe(false);
  expect(rooms.refusal()).toBe('talking');
  p.talkThrough();
  expect(rooms.refusal()).toBeNull();
});

test('the keeper, when home, is in the way: the hero walks round them, not through', () => {
  const { p, rooms } = atTheLodge({ home: () => true });
  goIn(p, rooms);
  const keeper = ROOMS.lodge.keeper!;
  // Behind the counter from the west, then straight east at them.
  walkTo(rooms, 6.5, 3.6);
  walkTo(rooms, 7.5, keeper.z);
  for (let i = 0; i < 60; i++) rooms.walk(1, 0, 0.05);
  expect(rooms.inside()!.x).toBeLessThan(keeper.x - 0.6);
});

test('with nobody home the keeper is not there to talk to', () => {
  const { p, rooms } = atTheLodge({ home: () => false });
  goIn(p, rooms);
  const keeper = ROOMS.lodge.keeper!;
  walkTo(rooms, 6.5, 6.5);
  walkTo(rooms, keeper.x, 6.5);
  expect(rooms.inside()!.x).toBeCloseTo(keeper.x, 1);
  expect(p.prompt()).not.toBe('Talk to Tamsin');
});

test('the door will not open mid-conversation or mid-fight', () => {
  const { p, rooms } = atTheLodge();
  p.sys.talk.talkTo('tamsin');
  expect(p.sys.talk.active).toBe(true);
  expect(rooms.refusal()).toBe('talking');
  expect(rooms.enter('lodge')).toBe(false);
  p.talkThrough();
  // A keeper's trial: the fights system's own test room, begun where the hero stands.
  const fights = (p.sys as unknown as { fights: { begin(n: number): boolean; active(): number | null; leave(): void } }).fights;
  expect(fights.begin(7) || fights.begin(8) || fights.begin(9)).toBe(true);
  expect(fights.active()).not.toBeNull();
  expect(rooms.refusal()).toBe('fighting');
  expect(rooms.enter('lodge')).toBe(false);
  expect(p.prompt()).not.toBe('Go into the Lodge');
  fights.leave();
  expect(rooms.refusal()).toBeNull();
});

test('time goes on while the hero is inside', () => {
  const { p, rooms } = atTheLodge();
  goIn(p, rooms);
  const { seconds, timeOfDay, day } = p.game.clock;
  p.advance(120);
  expect(rooms.inside()?.room).toBe('lodge');
  expect(p.game.clock.seconds).toBeGreaterThan(seconds + 119);
  expect(p.game.clock.timeOfDay !== timeOfDay || p.game.clock.day !== day).toBe(true);
});

test('saved inside and loaded again: still in the room, at the same spot, and out to the same doorstep', () => {
  const { p, rooms } = atTheLodge();
  p.game.player.facing = 0.7;
  const before = { ...p.game.player.pos, facing: 0.7 };
  goIn(p, rooms);
  for (let i = 0; i < 15; i++) rooms.walk(1, -1, 0.05);
  const spot = { ...rooms.inside()! };
  const file = p.save();
  // The save holds the body on the doorstep, so a game without the flag continues at the door.
  expect(file.game.player).toMatchObject({ x: before.x, z: before.z });
  expect(file.game.systems.interiors).toMatchObject({ room: 'lodge', x: spot.x, z: spot.z });

  const q = p.reload();
  const again = install(q.kernel);
  q.kernel.load(file.game);
  expect(again.inside()).toMatchObject({ room: 'lodge', x: spot.x, z: spot.z, facing: spot.facing });
  // It comes back from dark.
  expect(again.fade()).toBe(1);
  settle(q);
  expect(again.leave()).toBe(true);
  settle(q);
  expect(again.takeReturn()).toEqual({ x: before.x, y: before.y, z: before.z, facing: before.facing });
});

test('a save made while going out, or a broken one, loads in the world', () => {
  const { p, rooms } = atTheLodge();
  goIn(p, rooms);
  rooms.leave();
  p.advance(0.1);
  expect(p.save().game.systems.interiors).toBeNull();
  const q = p.reload();
  const again = install(q.kernel);
  for (const bad of [{ room: 'nowhere', x: 1, z: 1, facing: 0, back: { x: 0, y: 0, z: 0, facing: 0 } }, { room: 'lodge', x: 'a' }, 7]) {
    q.kernel.load({ ...p.save().game, systems: { ...p.save().game.systems, interiors: bad } });
    expect(again.inside()).toBeNull();
  }
});

test('past the first night Tamsin is home: the doorway still opens, and she is inside to talk to', () => {
  const p = newPlay();
  const rooms = install(p.kernel);
  p.sys.quests.skipTo('blessing');
  p.advance(1);
  p.talkThrough();
  p.teleport('lodge');
  p.advance(5);
  p.talkThrough();
  expect(rooms.keeperHome('lodge')).toBe(true);
  const door = rooms.doorAt('lodge');
  expect(p.walkTo({ x: door.x, y: door.y, z: door.z + 0.5 }, { within: 0.3 })).toBe(true);
  expect(p.prompt()).toBe('Go into the Lodge');
  p.interact();
  settle(p);
  walkTo(rooms, 6.5, 6.5);
  walkTo(rooms, ROOMS.lodge.keeper!.x, 6.5);
  expect(p.prompt()).toBe('Talk to Tamsin');
});
