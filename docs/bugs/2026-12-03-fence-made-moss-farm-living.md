# One fence by the dry lesson stone made the moss farm "living"

Found by FC-S9 on its branch (round/nov29 9042ab69 merged), in the earned homestead replay's check 2
(`.artifacts/fc-s9/check1/fence-by-dry-stone.json`). **Fixed** on the branch, with a test.

## What happened

A player sets one fence beside the dry lesson stone at (10, -232). As the design says, no moss comes, the stone
stays dry and quest 5's pen step stays open. But `farm.moss.living` turned true within seconds.

Cause: `src/game/farms/index.sim.ts` writes `farm.<id>.living` from the old farm reader (`legacy.sim.ts`) OR the
land's count. The old reader still runs its pen rules (`sites.sim.ts`, "the mossling pen") and calls one fence near
the pond a built, living pen at 10 moss a minute. Nothing in the land made it.

Who reads the flag: quest 9's `ring` step (`farm.copper.living`), so an old-rules bait field on the land could
finish it without a farm the land counts; the replay tools; the old farm panel.

## Reproduce

Headless, 1 of 1: a new play at "A kitchen for Hobb", one fence placed at (11, 21, -232) from (13.5, -231.5), 30 s.
Before the fix: the old view is `{built: true, living: true, rate: 10}` and `farm.moss.living` is true.

## The fix

In `merge`, a farm the old reader finds on the land, with no farm of that id counted by the land, is not living.
Off the land the old reader still decides. Test: `src/game/farms/land.test.ts`, "one fence by the dry lesson stone
does nothing", which fails without the fix.
