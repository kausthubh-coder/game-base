# Reloading an unbuilt lesson repeats the first instruction

Tested in desktop Chrome at 1280 × 800 on game commit `0e6e8a23`.

## Steps

1. Open an unbuilt Mossling stones lesson.
2. Click the first gold tile with Dig. One step remains.
3. Reload the page, then click the gold tile again.

## Expected

The first ditch and one completed guide step both restore. The next marker is over the second ditch.

## Actual

The first ditch restores, but the guide again says "2 to go" and points to that ditch. Clicking it reports "Dig." and counts a second stroke for the same tile. The third click is needed to finish a lesson that normally takes two.

Reproduce with `bun tools/slot.mjs --look -- bun tools/play-lab-lessons.mjs controls` against the served demo. Check `reloaded`, `afterRepeatedDig` and `beforeCancel` in `.artifacts/test-lab/controls.json`.

Picture: `.artifacts/test-lab/guide-after-reload.png`.

Fixed in 11f60867. The save keeps the guide step, and a reload carries on from it. Test: `savedStep` in `src/game/farming-lab/guide.test.ts`. Picture: `.artifacts/fc-s1/guide-progress-after-reload.png` (after the reload: Sow wheat, 1 to go, 1 stroke).
