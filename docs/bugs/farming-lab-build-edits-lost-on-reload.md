# Reloading a reference build discards the player's edits

Tested in desktop Chrome at 1280 × 800 on game commit `0e6e8a23`.

## Steps

1. Open Mossling stones, click V3, and choose Load it.
2. Select Mound and raise a tile. The counter shows 1 stroke.
3. Reload the page.

## Expected

The same build opens with the raised tile and one stroke.

## Actual

The tile returns to its original height and the counter goes back to 0. The page saves the edit, then skips restoring saved state when the browser address contains a tier. Loading a tier through the page itself adds that tier to the address.

Reproduce with `bun tools/slot.mjs --look -- bun tools/play-lab-lessons.mjs controls` against the served demo. Check `afterV3Reload` in `.artifacts/test-lab/controls.json`.

Pictures: `.artifacts/test-lab/v3-edit-before-reload.png` and `.artifacts/test-lab/v3-edit-after-reload.png`.

Fixed in 11f60867. A reload restores the saved meadow when the address names the same build as the save. Test: `restoreOnLoad` in `src/game/farming-lab/guide.test.ts`. Picture: `.artifacts/fc-s1/v3-edit-after-reload.png` (1 stroke after the reload).
