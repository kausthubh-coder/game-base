# The wheat guide confirms the next tool before it is used

On `cc585715`, open an unbuilt Wheat field at 390 px wide. Dig is already selected. Click the first gold tile once.

Water fills the ditch and the guide advances to Sow wheat. The feedback at the bottom of the meadow already says "Sow wheat." The player has only dug the ditch. That makes the next instruction look as if it has been carried out.

Reproduced in both manual tries and in the Chrome controls probe. The same feedback order occurs in The kitchen, where placing the stove displays "Put."

In `demos/farming-lab/main.ui.ts`, a successful guided stroke calls `follow()` and changes the selected tool before the feedback reads `tool.label`. To reproduce the symptom, click Dig on the first wheat tile and check that the feedback says "Sow wheat." while the inspected tile is Ditch and the guide still says one step remains.

[First Dig and its feedback](../../.artifacts/test-lab-2/phone-wheat-dig.png) · [Controls probe](../../.artifacts/test-lab-2/controls-probe.json)

Fixed in 1aab1ffb. `guidedClick` in `src/game/farming-lab/guide.sim.ts` builds the feedback from the tool that played the stroke, and the page moves the hand to the next step's tool after. Test: "the feedback names the tool that played the stroke" in `src/game/farming-lab/guide.test.ts` (Wheat field and The kitchen). `play-lab-lessons.mjs controls` now asserts "Dig." at 1280 and 390 px; on the old build it fails with `actual: "Sow wheat."`. Pictures: `.artifacts/fixes-2/before-phone-wheat-dig.png`, `.artifacts/fixes-2/after-phone-wheat-dig.png`.
