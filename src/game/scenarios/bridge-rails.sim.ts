// A bug a playtest found (docs/bugs/round-bridge-rail-collision.md): the timber bridge into Hollowmere draws
// rails, but a hero who walked sideways across one fell off the plank deck into the Mere. The rails stop the
// hero at the deck's edge on both sides, and the deck is still walked end to end, dry.
import { groundHeight } from '../../features/world/terrain.sim.ts';
import { REGION } from '../content/region.ts';
import { onPath } from '../region/land.sim.ts';
import { WATER_Y } from '../region/greenhollow-land.sim.ts';
import { WORLD_SEED, type Play } from '../play/harness.sim.ts';
import type { Scenario } from '../play/scenario.sim.ts';

/** The plank cells of the road from the grant to town, where it crosses the Mere: the cells the bridge model is fitted to. */
const road = REGION.paths[0]!, [ax, az] = road.points[1]!, [bx, bz] = road.points[2]!;
const angle = Math.atan2(bx - ax, bz - az), ux = Math.sin(angle), uz = Math.cos(angle);
const DECK = WATER_Y + 2;
let start = Infinity, end = -Infinity;
for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) {
  if (!onPath(x, z) || groundHeight(WORLD_SEED, x, z) >= DECK) continue;
  const along = (x - ax) * ux + (z - az) * uz;
  start = Math.min(start, along); end = Math.max(end, along);
}
/** A point on the deck's middle line, `along` blocks from the road's bend and `side` blocks to its right. */
const on = (along: number, side = 0): { x: number; z: number } => ({ x: ax + .5 + ux * along + uz * side, z: az + .5 + uz * along - ux * side });
const middle = (start + end) / 2;

/** Seconds of walking straight one way, with what the hero did on the way. */
function push(p: Play, dx: number, dz: number, seconds: number): { lowest: number; wet: boolean; side: number; along: number } {
  let lowest = Infinity, wet = false;
  for (let t = 0; t < seconds; t += 1 / 60) {
    p.tick({ x: dx, z: dz });
    lowest = Math.min(lowest, p.game.player.pos.y);
    wet ||= p.game.player.inWater;
  }
  const pos = p.game.player.pos;
  return { lowest, wet, side: (pos.x - ax - .5) * uz - (pos.z - az - .5) * ux, along: (pos.x - ax - .5) * ux + (pos.z - az - .5) * uz };
}

const walks: Record<string, ReturnType<typeof push>> = {};

export const bridgeRails: Scenario = {
  name: 'bridge-rails',
  about: 'On the timber bridge into Hollowmere a hero walking sideways stops at the rail on either side and stays on the deck; walked along, the deck carries the hero to the far bank dry.',
  seed: 7,
  start: { quest: 'blessing' },
  inputs: [
    { do: 'check', what: 'the road crosses the Mere on a plank deck', that: () => end - start > 10 },
    { do: 'teleport', to: on(middle) },
    { do: 'check', what: 'the hero stands on the deck', that: (p) => Math.abs(p.game.player.pos.y - DECK) < .05 },
    { do: 'run', name: 'walk at the right rail', run: (p) => { walks.right = push(p, uz, -ux, 3); } },
    { do: 'teleport', to: on(middle) },
    { do: 'run', name: 'walk at the left rail', run: (p) => { walks.left = push(p, -uz, ux, 3); } },
    { do: 'teleport', to: on(start + 1) },
    { do: 'run', name: 'walk the deck end to end', run: (p) => { walks.along = push(p, ux, uz, (end - start + 4) / 4.4); } },
    // A walker's route (Tamsin, the crowd, a walk to a place) still finds its way over the deck between the rails.
    { do: 'teleport', to: on(start - 2) },
    { do: 'walk', to: on(end + 2) },
  ],
  expect() {
    const along = walks.along!.along;
    const rail = road.half + 1;
    return [
      ['the right rail held the hero on the deck', walks.right!.lowest > DECK - .05 && !walks.right!.wet && walks.right!.side < rail],
      ['the left rail held the hero on the deck', walks.left!.lowest > DECK - .05 && !walks.left!.wet && walks.left!.side > -rail],
      ['walked along, the deck reached the far bank dry', !walks.along!.wet && walks.along!.lowest > DECK - .05 && along > end],
    ];
  },
};
