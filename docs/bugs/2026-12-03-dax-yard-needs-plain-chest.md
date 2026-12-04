# Dax's yard job could not be chosen with the farm board's chests

Found by FC-S9 in Chrome (`tools/check-farm-land.mjs`, the `dax` part) on the earned quest 5 save. Fixed on
`t3/farm-campaign-replay-checks` in `src/game/settlement/index.sim.ts`, with a test in
`src/game/settlement/settlement.test.ts` ("Dax's yard is ready with the farm board's chests").

## What happened

With two collector chests on the land, each marked by a job post, Dax's card showed "The yard" greyed out
(`aria-disabled`), so the player could not give him the job. The card asks for "a chest": the job's room is
`{ kinds: ['chest'] }` (`src/game/content/people.ts`), and the settlement's survey of the land only counted the plain
`chest`. The hauling itself (`src/game/settlement/workers.sim.ts`) runs on the farm board, where only the collector
chest and the big chest are chests (`src/game/farms/sampler.sim.ts`, `PART_OF`); a plain chest is an obstacle there.
So the one chest that opened the card was one he could not haul from, and the chests he hauls between did not open
the card. The settlement tests set `job.dax = 'yard'` directly, so none of them chose the job from the card.

## The fix

The settlement counts the plain chest, the collector chest and the big chest as "a chest" when a room asks for one
(`CHESTS` in the survey and in `roomAt`). Nothing else in the settlement reads a chest building.
