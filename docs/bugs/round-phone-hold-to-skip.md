# Holding the phone's skip button leaves the opening running

**Severity P2.** The first action offered while the film loads gives the wrong feedback. Lifting the finger or tapping the button does skip.

## Steps

1. Open a fresh session on a touch device. The reproduction used Chrome touch emulation at 390 × 844.
2. Tap Begin. Use a slower connection so "Preparing the opening" stays visible.
3. Press and hold the bottom-right "Hold to skip" button for over a second. Keep your finger down and watch the ring.

Expected. The ring fills and the wait ends while the finger is still down.

Actual. The ring stays empty and the wait continues. Releasing the finger skips the film and wakes the hero in the dorm. The hold failed in two fresh sessions. The second session captured the release succeeding while the network was still throttled.

The button click ends the film. The pointer-down handler skips every event inside a button, so the hold timer never starts on the pill itself. See `src/game/views/story-opening.view.ts` under the skipping handlers.

[While the button was held](../../.artifacts/test-game/phone-still-waiting-while-held.jpg) · [After release](../../.artifacts/test-game/phone-after-skip.jpg) · [Gesture result](../../.artifacts/test-game/repeat.json)

Run `bun .artifacts/test-game/probe.mjs phone` against the built game on port 5447. The expected regression condition is `heldSkipClosed: true`. The recorded result is `false`, with `releaseClosed: true`.
