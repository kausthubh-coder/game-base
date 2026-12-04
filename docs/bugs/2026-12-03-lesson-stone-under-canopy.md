# A player cannot point at the cells beside quest 5's lesson stone: the oaks' hit boxes cover them

Found by FC-S9 on `round/nov29` at 5a293a36 (with FC-S9's commits), replaying quest 5 by real input in Chrome
(`tools/play-homestead.mjs`). Not fixed: the cause is in `src/game/trees/index.sim.ts` or in the content
(`src/game/content/region.ts`), both outside FC-S9's folders.

## What happened

Quest 5's pen step ("Make a wet, shaded stone, and pick up the moss a Mossling leaves on it") asks for two digs
from the day-one trench to the lesson stone at (10, -232): `FARM_PLAN.lesson.dig` = (10, -230) and (10, -231).
With the spade in hand the mouse can aim at (10, -230), but never at (10, -231). No cell next to the stone can be
aimed at: (9, -232), (11, -232) and (10, -231) all aim at an oak instead. A player cannot finish the step.

Cause: the aim tests each standing tree's hit box before the ground (`takeAim` in `src/game/shell/game.ts` calls
`trees.raycast` up to the block hit's distance). The box (`src/game/trees/index.sim.ts`, `sync`) runs from the
ground (`y0 = t.y`) to `6.6 * size` and reaches `2.2 * size` from the trunk on each side. The oaks at (12, -233) and
(7, -233) sit 2 tiles from the stone, so their boxes cover every cell beside it from the ground up, and any ray
from the camera to those cells meets a box first.

## Reproduce

Chrome, dist built from this branch, the checkpoint `.artifacts/fc-s9/chain/03-home-b/last-earned-checkpoint.save.json`
(just after the Mosslings step). Stand at (10.5, -228.5), (12.5, -229.5), (13.5, -231.5) or (7.5, -231.5); for each
of the four camera turns (Q), move the mouse over five points on the top face of (10, -231), (9, -232),
(11, -232) or (10, -232). Every reading of `__game.view.aim` is (12, 22, -233), (7, 22, -233) or (3, 22, -229).
(10, -230) is aimed at on turns 0 and 3. Two runs of the probe gave the same readings.

The debug door's `click('secondary', 10, 21, -231)` with the spade held digs the cell, and with a fence held
places it, so the rules accept the cell. Only the aim refuses it.

## What the replay does meanwhile

`tools/play-homestead.mjs` tries the mouse first. When the pointer cannot reach a cell and the aim is on a tree, it
clicks the cell through the debug door with the same held item, records a `door-click` input, and ends with
`ASSISTED` instead of `PASS`. So the homestead stage is not wholly earned until this is fixed.

## Proposed fix (for the coordinator)

Either of:

1. In the aim (`src/game/shell/game.ts` `takeAim`, or `trees.raycast`): count a tree's box only above the trunk's
   first block, or only when the held item is an axe or nothing, so the ground under a canopy can be dug and built
   on. The canopy-aiming check from e9c57f05 (`tools/trees-shots.mjs`) needs rerunning after.
2. In the content: move the oaks at (12, -233) and (7, -233) out to 3 tiles or more from the lesson stone
   (the box reaches 2.2 tiles at size 1), while something still shades it. Then a `farm-plan.test.ts` case could assert no tree box covers a lesson dig cell.

The first fixes every shaded farm, not only this one: any Mossling stone a player builds under a tree meets the
same wall.
