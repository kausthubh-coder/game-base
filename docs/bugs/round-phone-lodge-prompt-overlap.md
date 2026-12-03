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
