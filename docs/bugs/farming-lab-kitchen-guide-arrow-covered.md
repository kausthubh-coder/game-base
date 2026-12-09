# Kitchen labels cover the second guide arrow

On `cc585715`, at 1280 × 800 in Chrome, choose The kitchen on a fresh lab page. Use Stove on the first gold tile. The guide switches to Put and says one step remains.

The chest still has a thin gold outline. Its 0/40 label and the Hobb seeking label cover the floating gold arrow. The second step is easy to miss when looking for the arrow from the first step. Clicking the outlined chest completes the step and Hobb makes bread.

Reproduced in the full roster, by hand, and in a separate browser probe. In the probe, hiding only the overlaid tags exposed the arrow over the same chest. The roster's pixel check went from 4 matching pixels with the tags visible to 172 with them hidden. Its threshold is more than 8. The game rendered the arrow throughout.

Run `LAB_URL=<served lab URL> LAB_ARTIFACTS=.artifacts/test-lab-2 bun tools/slot.mjs --look -- bun tools/play-lab-lessons.mjs roster kitchen` to reproduce the existing assertion.

[Labels visible](../../.artifacts/test-lab-2/kitchen-marker-covered.png) · [Tags hidden for diagnosis](../../.artifacts/test-lab-2/kitchen-marker-tags-hidden.png) · [Probe](../../.artifacts/test-lab-2/kitchen-probe.json)

Fixed in 3b92cd1c. The scene reports the gold arrow's box on screen, and any tag over it moves the short way out, then past any tag it would land on (`clearOfMarker` in `src/game/farming-lab/guide.sim.ts`). Test: "a tag over the gold marker moves the short way out of it, past the other tags" in `src/game/farming-lab/guide.test.ts`. The roster's kitchen check failed before (`the gold marker is visible`) and passes after; gold pixels on the Put step went from 15 to 173. Pictures: `.artifacts/fixes-2/before-kitchen-put-arrow-close.png`, `.artifacts/fixes-2/after-kitchen-put-arrow-close.png`.
