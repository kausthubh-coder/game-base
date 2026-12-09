# The thistlehog's thistle patches are never on the farm board

Found by FC-S9 (the farming campaign's checks) on `round/nov29` at 5a293a36, while updating the bench replay.

## What happened

Quest 7's `posts` step ("Set a post beside the thistlehog's path between two thistle patches, and pick up a
quill") cannot be finished. The land's plan (`FARM_PLAN.thistles` in `src/game/content/region.ts`) names two
patches, west at x -27 to -25 and east at x -19 to -17 along z -244, but no block, crop or system puts a thistle
there. The board's tiles at those columns read `plant: none`. Once fight 2 is won the thistlehog comes onto the
land at its home by the west patch and stays in `seek`, lacking "thistles". A post set between the patches makes
nothing, so `farm.quill.made` and `farm.quill.got` stay unset.

Expected: the patches grow on the untouched land; the thistlehog grazes them and sheds a quill at a post on its
path.

## Reproduce

Headless, every time (1 of 1, deterministic): a new play, `quests.skipTo('bench')`,
`flags.set('beast.thistlehog.home', true)` (fight 2's win sets it in a real play), a post at -22, 21, -245, then 300 s.
Before the fix the thistlehog stays in `seek` and no quill is made.

## Fix

Small and inside the farm rules, so FC-S9 fixed it: `src/game/farms/land-system.sim.ts` plants the plan's thistles,
grown, on the untouched land and on a new board, and on a loaded save that has none of them (a save from before).
Test: `the thistlehog home from fight 2 grazes the plan's thistle patches, and a post on its path gives a quill
(quest 7)` in `src/game/farms/land.test.ts`. It fails without either half of the fix.

## Not fixed

The pond's reeds (`FARM_PLAN.reeds`) are also only a spawn point; no `reeds` plant is put on the board. Frogs and
lanternflies are quest 12, outside this check, so this is noted and left.
