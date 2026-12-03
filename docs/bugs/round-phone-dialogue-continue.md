# Tapping Continue leaves Hobb on the same line

**Severity P2.** A new touch player can get stuck at the first conversation. Tapping the body of the dialogue moves it forward.

## Steps

1. Open a fresh game on a touch device. The reproduction used Chrome touch emulation at 390 × 844.
2. Tap Begin, then skip the opening film.
3. Wait for Hobb to finish typing the first line in the dorm.
4. Tap "Continue" at the bottom right.

Expected. The dialogue moves to Hobb's next line.

Actual. Hobb stays on the first line. Tapping the dialogue body advances the conversation and eventually gives control back. One browser attempt reproduced the failure.

The cue is a span inside a container that stops clicks from reaching the dialogue. The neighboring Log control is a button. See `src/game/views/ui-talk.view.ts` under the dialogue cues.

[Continue after a tap](../../.artifacts/test-game/phone-tap-continue-no-effect.jpg) · [Controls after tapping the dialogue body](../../.artifacts/test-game/phone-first-controls.jpg) · [Gesture result](../../.artifacts/test-game/repeat.json)

Run `bun .artifacts/test-game/probe.mjs phone` against the built game on port 5447. The expected regression condition is `cueAdvanced: true`. The recorded result is `false`.

## Fixed

Fixed in c1362009. The cue was a `span` inside the cues row, and the row stops every click so the box under it does not take it twice. A tap on Continue reached nothing. Continue is now a button that moves the line on, as E does. The first tap on a line still typing shows the rest of it, and the next tap moves on.

Check: `bun tools/play.mjs replay tools/play/scenarios/talk-continue-click.json` (part of `replay all` in `bun run verify`). It failed before the fix ("nothing to press named Continue") and passes after. On a touch screen, `.artifacts/fixes-1/probe-two-taps.mjs phone` reports `cueAdvanced: true`.

The tester's probe also hit a second cause: after the held skip (round-phone-hold-to-skip.md), lifting the finger opened the Log, and an open Log stops Continue. That is fixed in cfd0d0cd.
