# A player cannot point at the cells beside quest 5's lesson stone: the oaks' hit boxes cover them

Found by FC-S9 on `round/nov29` at 5a293a36 (with FC-S9's commits), replaying quest 5 by real input in Chrome
(`tools/play-homestead.mjs`). Fixed by the ground-tool picker in 931716c0 and verified in Chrome after merge 30108fb3.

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

## Browser verification

A fresh Begin chain reached the lesson with keyboard and mouse. A right click placed the fence. After 20.288 seconds the stone was still dry, with zero moss and the pen step incomplete. The spade then reached both dig cells with real right clicks. A Mossling arrived 2.378 seconds after the second dig and its tuft appeared after 6.775 seconds. Walking onto it completed the pen step. The clock ran at normal speed throughout.

[Film](../../.artifacts/fc-s9/fresh/home/film-moss-stone.mp4) · [First dig](../../.artifacts/fc-s9/fresh/home/lesson-dig-10_-230.png) · [Second dig](../../.artifacts/fc-s9/fresh/home/lesson-dig-10_-231.png) · [Fence check](../../.artifacts/fc-s9/fresh/home/fence-by-dry-stone.json) · [Moss and tuft timings](../../.artifacts/fc-s9/fresh/home/moss-stone.json)
