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

## Fixed

Fixed in 93200985 and cfd0d0cd. The film's pointerdown handler ignored presses inside a button, and the pill is its only button, so holding the pill never started the hold. A press on the pill now starts the hold, the ring fills, and the film ends when it is full. A short tap still skips at once. With the hold working, the finger is still down when the bunk room appears, and on a touch screen lifting it clicked the conversation's Log button, which sits where the pill was. The click after a hold that skipped is now dropped.

Check: `bun tools/play.mjs replay tools/play/scenarios/opening-hold-skip-pill.json` (part of `replay all`). It failed before the fix ("Hold to skip was still on the screen after 3000 ms") and passes after. On a touch screen, `.artifacts/fixes-1/probe-two-taps.mjs phone` reports `heldSkipClosed: true`, and the first conversation then ends in 13 taps. [After the held skip](../../.artifacts/fixes-1/phone-after-skip.jpg).
