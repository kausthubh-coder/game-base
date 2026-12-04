# No Burrower ever comes to a carrot a player can plant before quest 9

Found by FC-S9 on `round/nov29` at 5a293a36 (with 22fe83e5 and 27f11b85), probing quest 8 before updating the
copper replay. **Fixed** by FC-S9 on its branch after the merge of `round/nov29` 9042ab69: see "The fix" below.

## What happened

Quest 8's `burrower` step ("Plant a carrot from the fox's seeds and watch it after dark", done by
`farm.seen.burrower`) and so its `bait` step cannot be finished in a real play. A carrot sown in the dead
garden's soil beds never brings a Burrower, by day or at night.

Cause: a Burrower comes onto the land only while a root crop lies within 6 tiles (a square) of its source
(`burrowerArrivals` in `src/game/farming-lab/burrower.sim.ts`, `BURROWER.smell`). The source is
`FARM_PLAN.comeFrom.burrower = [-92, -230]`. Before quest 9 gives the hoe, the only soil a carrot goes on is the
garden's four authored beds, at x -83..-81 and -77..-75, z -235..-234 and -230..-229. The nearest is 9 tiles from
the source. Carrot seeds cannot be sown on grass. So no Burrower is ever spawned. (The arrival field at the
grant is tilled too, but 100 tiles away.)

## Reproduce

Headless, deterministic (1 of 1): a new play, carrot seeds sown at -82, 20, -230 (a garden bed), four stones laid
round it, wait to night and 600 s. No Burrower, `farm.seen.burrower` unset. The same play with the board's
burrower source moved to -88, -232 brings one at once: `farm.seen.burrower` true and copper made.

## Proposed fix (for the coordinator or the S3 builder)

In `src/game/content/region.ts`, move `comeFrom.burrower` to the wood's edge within 6 of the west beds, for
example `[-88, -232]` (5 tiles from the bed at x -83). Its comment already says "nearest the beds where carrots
go". Then `farm-plan.test.ts` could assert that every bed tile lies within `BURROWER.smell` of the source. With
that move, FC-S9's land test for quest 8 can sow in a bed instead of tilling by the source.

## The fix

`FARM_PLAN.comeFrom.burrower` moved from (-92, -230) to (-87, -232): one tile outside the garden fence's west
side (x -86), beside its west gate. No single source outside the fence reaches all four beds (they span x -83 to
-75), so it reaches the two west beds: every west bed tile is within 6 (a square). Tests:

- `src/game/region/farm-plan.test.ts`: finds the garden's 24 sunny tilled tiles on the untouched land and asserts
  each of the 12 west ones lies within `BURROWER.smell` of the source.
- `src/game/farms/land.test.ts`, "quest 8 on the land, with no hoe": hedges in the east bed by the spring bring a
  seed packet; a carrot sown in the west bed at (-82, -230), ringed in stone, brings a Burrower after dark
  (`farm.seen.burrower`, which finishes the quest's `burrower` step) and three copper. It fails with the old source.
