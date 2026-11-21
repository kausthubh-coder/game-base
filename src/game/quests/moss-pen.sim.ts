import { AIR, BLOCKS } from '../../content/blocks.ts';
import type { Vec3 } from '../../engine/types.ts';
import { judge, toolOf } from '../build/plan.sim.ts';
import type { Game, Placed, QuestStepView } from '../api.sim.ts';
import { FLAG } from '../content/flags.ts';
import { MOSS_PEN_DIRECTIONS, MOSS_PEN_READY } from '../content/quests.ts';
import { FIRST_MOSS_PEN, MOSS_PEN_ALTERNATES, MOSS_PEN_APPROACH } from '../content/region.ts';
import { hasMossStone } from '../farms/moss-stone.sim.ts';
import { bagCount } from './rules.sim.ts';

const SITES = [FIRST_MOSS_PEN, ...MOSS_PEN_ALTERNATES];
const INTERACT_RADIUS = 2.3;

function fenceAlreadyPlaced(game: Game): Placed | null {
  for (const at of SITES) {
    const x = Math.floor(at.x), z = Math.floor(at.z);
    const fence = game.systems.placeables?.at(x, at.y, z);
    if (fence?.kind === 'fence' && hasMossStone(game.world, x, at.y, z)) return fence;
  }
  return null;
}

function fenceSite(game: Game): Vec3 | undefined {
  const { world, systems } = game;
  if (!world.isLoaded(FIRST_MOSS_PEN.x, FIRST_MOSS_PEN.z)) return FIRST_MOSS_PEN;
  for (const at of SITES) {
    const x = Math.floor(at.x), y = at.y, z = Math.floor(at.z);
    if (!BLOCKS[world.getBlock(x, y - 1, z)].solid || world.getBlock(x, y, z) !== AIR
      || systems.placeables?.at(x, y, z) || systems.crops?.at(x, y - 1, z) || systems.region?.isProtected(x, y, z)) continue;
    if (hasMossStone(world, x, y, z)) return at;
  }
  return undefined;
}

/** Directions for the same saved pen step, based on what the player already built or has in the bag. */
export function mossPenDirections(game: Game, step: QuestStepView): void {
  if (fenceAlreadyPlaced(game)) {
    step.text = 'Fence placed. Wait for the Mosslings to settle.';
    step.at = undefined;
    return;
  }
  if (bagCount(game, 'fence') > 0) {
    const at = fenceSite(game);
    if (!at) {
      Object.assign(step, MOSS_PEN_DIRECTIONS.pond);
      return;
    }
    Object.assign(step, MOSS_PEN_DIRECTIONS.place);
    step.at = at;
    const bag = game.systems.inventory;
    const slot = bag.slots.findIndex((item) => item?.id === 'fence');
    if (bag.held()?.id === 'fence') {
      step.cue = game.systems.build?.active ? 'Left-click the outlined spot once.' : 'Press G for Build mode.';
    } else {
      step.cue = slot >= 0 && slot < 9 ? `Press ${slot + 1} to select Fence.` : 'Press I and move Fence to a quick slot.';
    }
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

export function mossPenAftercare(game: Game, step: QuestStepView): void {
  const pen = game.systems.farms?.get('moss');
  if (pen?.living && pen.at && Math.hypot(pen.at.x - game.player.pos.x, pen.at.z - game.player.pos.z) < 10) {
    step.cue = MOSS_PEN_READY;
  }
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
      const existing = fenceAlreadyPlaced(game);
      if (existing) {
        placed = existing;
        return;
      }

      const tool = toolOf(game, fence, tools);
      const preferred = fenceSite(game);
      if (preferred) {
        // Keep the preview and the assist on the same tile.
        const at = preferred;
        const x = Math.floor(at.x), y = at.y - 1, z = Math.floor(at.z);
        if (judge(game, tool, x, y, z, 0) === 'ok') {
          const hit = { x, y, z, nx: 0, ny: 1, nz: 0, id: world.getBlock(x, y, z), distance: 0 };
          systems.actions.use({ hit, held: fence, button: 'secondary' });
          const result = systems.placeables.at(x, at.y, z);
          if (result?.kind === 'fence') {
            placed = result;
            systems.build?.setActive(false);
            return;
          }
        }
      }
      events.emit('toast', { text: preferred ? 'Stand beside the fence outline to place it.' : 'Leave clear ground beside the damp, shaded stones.' });
    },
  });
}
