# The timber bridge rail lets the hero fall through

**Severity P2.** The town crossing works down the center. A player who steers sideways can walk through the visible rail and fall off the deck.

## Steps

1. Follow the road from the grant toward Hollowmere until you reach the timber bridge beside the spillway.
2. Walk to the middle of the bridge.
3. Walk sideways across the right-hand rail without jumping.

Expected. The rail stops the hero at the deck edge.

Actual. The hero passed the rail and dropped below deck height. On the fresh run the hero splashed into the river and could swim to the town bank. I repeated the lateral walk from mid-deck on High and Low. In both runs the hero left the deck at y=20 and was already airborne at y≈18 when the replay took the next picture. Walking along the middle reached the far bank dry in both settings.

The bridge drawing adds rails over the original plank deck. The rail geometry does not contribute to the original walkable plank collision. See `src/game/views/world-landmarks.view.ts` where the road bridge mesh is installed.

[On the deck](../../.artifacts/test-game/high-rail-before.jpg) · [High after the fall](../../.artifacts/test-game/high-rail-after.jpg) · [Low after the fall](../../.artifacts/test-game/low-rail-after.jpg) · [Fresh-run splash](../../.artifacts/test-game/bridge-human-in-water.jpg) · [Position samples](../../.artifacts/test-game/repeat.json)

Run `bun .artifacts/test-game/probe.mjs rooms rail` against the built game on port 5447. The fixture positions the hero on the intact deck then uses browser keys for the lateral move. The expected check is that the hero stops at the rail and stays on the deck. The setter only chooses the starting position.

## Fixed

Fixed in 87c6cd7e. The bridge model draws rails, but the only collision was the plank deck, so a sideways step left it. Terrain now puts an invisible `rail` block, two high, on the low columns beside the region road's plank deck. Only the town crossing is such a deck, on every seed checked (1, 7, 41). It is a new block, not `barrier`, because walker routes keep a spare cell from every barrier (meant for tree roots), and with barrier rails Tamsin and the crowd could no longer cross the three-wide deck.

Check: `bun tools/sim.ts scenarios bridge-rails` (part of `bun run check`). It fails before the fix on both rails and passes after. It also walks the deck end to end and has a walker's route cross it. In the browser, the tester's lateral walk now stops on the deck at y=20 on High and Low: [High after](../../.artifacts/fixes-1/high-rail-right-after.jpg), [Low after](../../.artifacts/fixes-1/low-rail-right-after.jpg), [High before](../../.artifacts/fixes-1/bridge-before-high.jpg).

A broken deck plank still leaves the invisible rails beside it.
