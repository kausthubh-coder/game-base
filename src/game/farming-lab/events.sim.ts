// The lab's one list of events (section 7): `made` when a good appears, `got` when it reaches a hand, a chest or
// a table, `seen` when the player stood near a creature that gave.
import type { Grid } from './board.sim.ts';
import { FARMS } from './numbers.sim.ts';
import type { GotBy, Item, LabState, Producer } from './state.sim.ts';

export function recordMade(
  g: Grid,
  s: LabState,
  item: Item,
  count: number,
  at: number,
  by: Producer,
  earned: boolean,
  also?: Item,
) {
  const id = s.nextId++;
  s.events.push({ kind: 'made', id, tick: s.tick, item, count, at, by, earned });
  s.made[item] += count;
  if (also) s.made[also] += 1;
  if (s.watch >= 0 && g.within(s.watch, at, FARMS.seen))
    s.events.push({ kind: 'seen', tick: s.tick, at, by });
  return id;
}

export function recordGot(
  s: LabState,
  made: number,
  item: Item,
  count: number,
  by: GotBy,
  at: number,
  also?: Item,
) {
  s.events.push({ kind: 'got', tick: s.tick, made, item, count, by, at });
  s.got[item] += count;
  if (also) s.got[also] += 1;
}
