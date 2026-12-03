// The tracker's cue for the Mossling step of "A kitchen for Hobb" (`kitchen.pen`), read from the land as it is
// now (docs/round-nov29/farming-campaign.md 2.3). It only points: the step is done by `farm.moss.got` and nothing
// else, so a cue can never finish it.
//
//   no stone the player made is damp and dark  ->  "Mosslings want stone that is wet and out of the sun."  at the lesson stone
//   moss grows on such a stone                 ->  "Moss is coming. Wait for a Mossling."                  at that stone
//   a tuft lies on the land                    ->  "Pick up the tuft."                                     at the tuft

import type { Vec3 } from '../../engine/types.ts';
import type { Game, QuestStepView } from '../api.sim.ts';
import { MOSS_STONE_CUES } from '../content/quests.ts';
import { FARM_PLAN } from '../content/region.ts';
import { landOf, type Land } from './land.sim.ts';

/** How far round the player and round the lesson stone the cue looks for a mossy stone. */
const LOOK = 8;

const key = (x: number, z: number): number => (x + 4096) * 8192 + (z + 4096);
/** The wild stones: damp and shaded on the untouched land, so moss there is not the player's. */
const WILD = new Set(FARM_PLAN.wildStones.map(([x, z]) => key(x, z)));
const [LESSON_X, LESSON_Z] = FARM_PLAN.lesson.stone;

/** A stone the player made damp and dark, with moss on it, nearest the centre within LOOK; null when none. */
function mossyStone(land: Land, cx: number, cz: number): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null;
  let bestDistance = Infinity;
  const x0 = Math.floor(cx), z0 = Math.floor(cz);
  for (let x = x0 - LOOK; x <= x0 + LOOK; x++) {
    for (let z = z0 - LOOK; z <= z0 + LOOK; z++) {
      if (WILD.has(key(x, z))) continue;
      const tile = land.tile(x, z);
      if (!tile || tile.surface !== 'stone' || tile.moss <= 0) continue;
      const d = (x - x0) * (x - x0) + (z - z0) * (z - z0);
      if (d < bestDistance) {
        bestDistance = d;
        best = { x, z };
      }
    }
  }
  return best;
}

function feet(game: Game, x: number, z: number): Vec3 {
  return { x: x + 0.5, y: game.world.heightAt(x, z), z: z + 0.5 };
}

/** Sets the open `pen` step's cue and waypoint from the land. Without a land it leaves the step as the data has it. */
export function mossStoneCue(game: Game, step: QuestStepView): void {
  const land = landOf(game);
  if (!land) return;
  const { pos } = game.player;

  let tuft: { x: number; z: number } | null = null;
  let tuftDistance = Infinity;
  for (const good of land.goods()) {
    if (good.item !== 'moss_fiber' || good.state === 'held') continue;
    if (WILD.has(key(Math.floor(good.x), Math.floor(good.z)))) continue;
    const d = Math.hypot(good.x + 0.5 - pos.x, good.z + 0.5 - pos.z);
    if (d < tuftDistance) {
      tuftDistance = d;
      tuft = good;
    }
  }
  if (tuft) {
    step.cue = MOSS_STONE_CUES.tuft;
    step.at = feet(game, Math.floor(tuft.x), Math.floor(tuft.z));
    return;
  }

  const stone = mossyStone(land, pos.x, pos.z) ?? mossyStone(land, LESSON_X, LESSON_Z);
  if (stone) {
    step.cue = MOSS_STONE_CUES.growing;
    step.at = feet(game, stone.x, stone.z);
    return;
  }
  step.cue = MOSS_STONE_CUES.find;
}
