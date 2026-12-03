# The first quest has no marker at Hobb's breakfast

**Severity P2.** The opening asks the player to eat breakfast, then leaves them to find a small bowl through two doorways.

## Steps

1. Start a fresh seed-7 game and finish or skip the opening film.
2. Advance Hobb's conversation in the dorm until the tracker reads "Eat Hobb's breakfast."
3. Follow the gold diamond and look for the interaction prompt. Then walk around the divider into the kitchen.

Expected. The quest marker or a direction cue points to the kitchen or the bowl.

Actual. The only gold diamond in the dorm points to the optional mirror. The bowl has no marker even once it is in view. A player can find breakfast by spotting the bowl and walking close enough for "Eat Hobb's porridge" to appear. I saw the same dorm cue on desktop and phone. I reached and ate the porridge on desktop.

[Dorm](../../.artifacts/test-game/breakfast-dorm.jpg) · [Bowl and porridge prompt](../../.artifacts/test-game/breakfast-kitchen.jpg) · [Phone](../../.artifacts/test-game/phone-first-controls.jpg) · [Desktop input journal, steps 6–15](../../.artifacts/test-game/desktop-human-journal.jsonl)

The check is visual. Reach the breakfast tracker in a fresh game and check that its marker leads to the bowl.

## Cause, and the fix waiting on the quest owner

Not fixed here, because the fix belongs in `src/game/content/quests.ts`, which FC-S3 holds this round.

The waypoint reads a step's `place`, the region's name for a spot (`src/game/quests/index.sim.ts`, `waypoint()`). Every grant-day step has only `at`, the map's id, so no step in Saltgate has had a waypoint since the beta. The opening already answers `saltgate.*` names as region places (`PLACE_SPOTS`). The gold diamond by the east bunk is the mirror's own cue, not a quest marker.

The change: give each grant-day step a `place`. Breakfast is the minimum (`place: 'saltgate.kitchen'`). The rest follow the scenes' spots in `src/game/content/scenes.ts`. The patch is [bug3-quests-place.patch](../../.artifacts/fixes-1/bug3-quests-place.patch):

| Step | place |
|---|---|
| wake | `saltgate.bunks` |
| breakfast | `saltgate.kitchen` |
| lock | `saltgate.locks` |
| map | `saltgate.maps` |
| rack | `saltgate.rack` |
| spar | `saltgate.yard` |
| deed | `saltgate.deed` |
| quay | `saltgate.quay` |

With the patch applied locally, the quests, scenarios and region tests pass (141), and a gold beam with "11 blocks" stands on the porridge table: [before](../../.artifacts/fixes-1/breakfast-before.jpg) · [with the patch](../../.artifacts/fixes-1/breakfast-after-with-place.jpg).

The check, failing until the patch lands. It goes in as a test once `quests.ts` is free, for example at `src/game/opening/breakfast-waypoint.test.ts`:

```ts
import { expect, test } from 'bun:test';
import { FLAG } from '../content/flags.ts';
import { newPlay } from '../play/harness.sim.ts';

test('the breakfast step has a waypoint at Hobb\'s porridge', () => {
  const p = newPlay();
  p.game.flags.set(FLAG.opening, true);
  p.game.flags.set(FLAG.scene(1), true);
  p.advance(0.5);
  const step = p.sys.quests.tracked()?.steps.find((s) => !s.done);
  expect(step?.id).toBe('breakfast');
  const porridge = p.sys.region.place('saltgate.kitchen').at;
  expect(step?.at, 'the step has no waypoint').toBeDefined();
  expect(Math.hypot(step!.at!.x - porridge.x, step!.at!.z - porridge.z)).toBeLessThan(1);
});
```

It fails today with "the step has no waypoint" and passes with the patch.
