# The Lodge prompt overlaps Calm on a portrait phone

**Severity P3.** The Lodge still opens and closes through Talk. The instructions overlap a touch control while the player stands by the door.

## Steps

1. Open the built game with `?interiors=3d` in a 390 × 844 touch viewport.
2. Approach the Lodge door and tap Talk when "Go into the Lodge" appears.
3. Stand just inside and look at the "Go outside" prompt.

Expected. The prompt stays clear of the touch controls and identifies the action the player can tap.

Actual. The "E Go outside" pill overlaps Calm. The tooltip at the top can also say "Press E to talk to someone close by." The Talk button still worked on the doorstep and by the mat. Moving away from the exit cleared the overlap.

Both portrait Lodge runs showed the overlap. The touch run let the temporary Almanac notice finish before taking the picture. In that shot, the `Go outside` text intersects Calm's screen rectangle.

[Settled room and overlapping prompt](../../.artifacts/test-game/phone-touch-room-settled.jpg) · [After walking away](../../.artifacts/test-game/phone-touch-stick-walk.jpg) · [Recorded screen bounds](../../.artifacts/test-game/phone-room.json)

Run `bun .artifacts/test-game/probe.mjs phone-room` against the built game on port 5447. The reproduction uses the real Talk button and touch stick after positioning the hero at the door.

## Fixed

Fixed in 311823d6. The prompt sits on the quick slots and is 40 px tall. The touch stick and action pad stood 150 px up, so the prompt's row lay over the pad's bottom row (Calm). The stick and the pad now stand above the prompt row (`--ui-hud-clear` + 52 px). On a touch screen, the prompt's keycap reads Talk, the button that answers it. The nearby-person hint says "Tap Talk to talk to someone close by."

Check: `bun tools/play-ui.mjs --only touch` (in the `slow` part of `bun run verify --full`). It stands at the Lodge's door inside on a 390 × 844 touch screen. Before the fix it failed with "under Calm" and keycap "E". After the fix it passes. [Before](../../.artifacts/fixes-1/lodge-prompt-before.png) · [After](../../.artifacts/fixes-1/lodge-prompt-after.png)

Still there: the item toasts at the left (Axe, Spade) lie over the stick for a moment after they are given.
