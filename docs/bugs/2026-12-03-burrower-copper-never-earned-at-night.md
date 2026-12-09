# Copper from a ringed carrot is never earned at night on the land

Found by FC-S9 on `round/nov29` at 5a293a36 (with the thistle fix 22fe83e5), probing quest 8 before updating the
copper replay.

## What happened

Quest 8's `bait` step ("Shut a carrot in with stone so the Burrower circles it, and pick up its copper") needs
`farm.copper.got` at least 3. On the land, a carrot planted by the Burrower's wood and shut in by four flush stones
brings the Burrower after dark, and it comes up round the ring and leaves copper, nine pieces in ten minutes. None
of it counts: `farm.copper.made` and `farm.copper.got` stay unset, so the step never finishes. Three bare carrots
fail the same way.

Cause: `src/game/farming-lab/burrower.sim.ts` marked copper earned only where the untouched land could not be come
up on (soft, dry and dark). The lab's bait meadow is always day, so the darkness was the player's roof and the rule
held there. The campaign's land has night, when every grass tile of the untouched land is dark, so every piece of
night copper read as one the untouched land would have given, though the untouched land has no carrot to draw a
Burrower.

Expected (design 1.8): goods count unless the untouched land would have made them anyway.

## Reproduce

Headless, deterministic (1 of 1): a new play with `fight.3.won`, a carrot tilled and sown at
`FARM_PLAN.comeFrom.burrower` + (4, 0), four stones laid flush round it, then wait to night (time of day 0.8) and
300 s. Before the fix: copper lies on the ring, `farm.copper.made` unset.

## Fix

Small and inside the farm rules, so FC-S9 fixed it: copper is earned unless the untouched land could be come up on
there and has a root crop at that tile or two steps from it (the root itself, or its ring). The lab's 174 tests
still pass. Test: `quest 8 on the land: a hedge by the den brings a seed packet, and a carrot ringed in stone gives
copper after dark` in `src/game/farms/land.test.ts`; it fails at the copper wait without the fix.
