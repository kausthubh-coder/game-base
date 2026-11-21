import { judge, toolOf } from '../build/plan.sim.ts';
import type { Game, Placed, QuestStepView } from '../api.sim.ts';
import { FLAG } from '../content/flags.ts';
import { MOSS_PEN_DIRECTIONS } from '../content/quests.ts';
import { FIRST_MOSS_PEN, MOSS_PEN_ALTERNATES, MOSS_PEN_APPROACH } from '../content/region.ts';
import { hasMossStone } from '../farms/moss-stone.sim.ts';
import { bagCount } from './rules.sim.ts';

const SITES = [FIRST_MOSS_PEN, ...MOSS_PEN_ALTERNATES];
const INTERACT_RADIUS = 2.3;

/** Directions for the same saved pen step, based on what the player already built or has in the bag. */
export function mossPenDirections(game: Game, step: QuestStepView): void {
  if (bagCount(game, 'fence') > 0) {
    Object.assign(step, MOSS_PEN_DIRECTIONS.place);
    step.at = MOSS_PEN_APPROACH;
    return;
  }

  let bench: Placed | undefined, fence: Placed | undefined;
  let benchDistance = Infinity, fenceDistance = Infinity;
  for (const placed of game.systems.placeables?.all() ?? []) {
    const x = placed.x + 0.5, z = placed.z + 0.5;
    const distance = Math.hypot(x - game.player.pos.x, z - game.player.pos.z);
    if (placed.kind === 'workbench' && distance < benchDistance) {
      bench = placed;
      benchDistance = distance;
    }
    if (placed.kind === 'fence' && distance < fenceDistance && Math.hypot(x - FIRST_MOSS_PEN.x, z - FIRST_MOSS_PEN.z) < 8) {
      fence = placed;
      fenceDistance = distance;
    }
  }
  Object.assign(step, fence ? MOSS_PEN_DIRECTIONS.recover : bench ? MOSS_PEN_DIRECTIONS.craft : MOSS_PEN_DIRECTIONS.bench);
  const at = fence ?? bench;
  step.at = at && { x: at.x + 0.5, y: at.y, z: at.z + 0.5 };
}

/** A pond interaction places one ordinary fence, without needing a pointer ray through the trees. */
export function joinMossPen(game: Game): void {
  const { world, flags, systems, events, player } = game;
  let placed: Placed | null = null;
  const tools = new Map();
  const fence = { id: 'fence', count: 1 } as const;
  const canPlace = (): boolean => flags.get('quest.kitchen.step') === 'pen' && !flags.is(FLAG.farmBuilt('moss'))
    && !player.busy && bagCount(game, 'fence') > 0
    && !(placed && systems.placeables.at(placed.x, placed.y, placed.z)?.id === placed.id);

  systems.interact?.add({
    id: 'quest:moss-pen',
    pos: () => MOSS_PEN_APPROACH,
    radius: INTERACT_RADIUS,
    prompt: () => canPlace() ? 'Place 1 Fence' : null,
    act() {
      if (!canPlace()) return;
      // A manually placed fence or one restored by Continue may still be waiting for the farm's next scan.
      for (const at of SITES) {
        const x = Math.floor(at.x), z = Math.floor(at.z);
        const existing = systems.placeables.at(x, at.y, z);
        if (existing?.kind === 'fence' && hasMossStone(world, x, at.y, z)) {
          placed = existing;
          return;
        }
      }

      const tool = toolOf(game, fence, tools);
      for (const at of SITES) {
        const x = Math.floor(at.x), y = at.y - 1, z = Math.floor(at.z);
        if (judge(game, tool, x, y, z, 0) !== 'ok' || !hasMossStone(world, x, at.y, z)) continue;
        const hit = { x, y, z, nx: 0, ny: 1, nz: 0, id: world.getBlock(x, y, z), distance: 0 };
        systems.actions.use({ hit, held: fence, button: 'secondary' });
        const result = systems.placeables.at(x, at.y, z);
        if (result?.kind !== 'fence') continue;
        placed = result;
        systems.build?.setActive(false);
        events.emit('toast', { text: 'Fence placed. The mosslings are settling in.' });
        return;
      }
      events.emit('toast', { text: 'Leave clear ground for a fence beside the damp, shaded stones.' });
    },
  });
}
