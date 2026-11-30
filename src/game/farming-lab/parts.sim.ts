// Parts that act on a beat (section 3.5). A pulled floodgate opens for 3 s and shuts itself; a pulled hatch
// shuts for 3 s. A water clock in flowing water tips on its period, makes a sound, and knocks every gate and
// hatch beside it. A waterwheel turns in flowing water unless a Gearling jams it.
import { makeSound } from './actors.sim.ts';
import { SIZE, neighbors, within } from './board.sim.ts';
import { PARTS, SOUND, steps } from './numbers.sim.ts';
import type { Run } from './state.sim.ts';

/** Pulls or knocks a gate or hatch: a gate opens, a hatch and every hatch touching it shut. */
export function knock(r: Run, i: number) {
  const t = r.s.tiles[i];
  if (t.part === 'gate') {
    t.timer = steps(PARTS.gateOpen);
    r.dirty = true;
  } else if (t.cover === 'hatch') {
    const group = [i];
    for (let k = 0; k < group.length; k++)
      for (const j of neighbors[group[k]])
        if (r.s.tiles[j].cover === 'hatch' && !group.includes(j)) group.push(j);
    for (const j of group) r.s.tiles[j].timer = steps(PARTS.hatchShut);
    r.dirty = true;
  }
}

/** A wheel turns while it stands in flowing water and no Gearling jams it. */
export const wheelTurns = (r: Run, i: number) =>
  r.s.tiles[i].part === 'wheel' && r.land.flow[i] >= 0 && !r.s.actors.some((a) => a.kind === 'gearling' && a.target === i && a.mood === 'blocked');

export function stepParts(r: Run) {
  const { s } = r;
  for (let i = 0; i < SIZE; i++) {
    const t = s.tiles[i];
    if (t.part === 'gate' || t.cover === 'hatch') {
      if (t.timer > 0 && --t.timer === 0) r.dirty = true;
      continue;
    }
    if (t.part !== 'clock') continue;
    // A clock fills only from flowing water.
    if (r.land.flow[i] < 0) continue;
    if (++t.timer < steps(t.set || 12)) continue;
    t.timer = 0;
    makeSound(r, i, SOUND.clock, 'clock');
    for (let j = 0; j < SIZE; j++) if (j !== i && within(i, j, 1)) knock(r, j);
  }
}
