# The controls replay expects a second Mossling guide step

On `cc585715`, run `LAB_URL=<served lab URL> LAB_ARTIFACTS=.artifacts/test-lab-2 bun tools/slot.mjs --look -- bun tools/play-lab-lessons.mjs controls`.

The replay clicks the starting Mossling stones marker and reloads. The one Dig stroke already completed the guide, and the page correctly restores "Watch the moss fiber come." The replay still calls `clickGold()` and exits at "the gold marker is visible," leaving the rest of the controls run unchecked.

A follow-up probe confirmed that the completed Mossling guide comes back with zero arrow pixels. It used Wheat field for the separate tests that need a partially completed guide, then continued through the remaining controls. Wheat restored the Sow wheat step and kept the correct instruction when Look was selected. Both reload behaviors worked in the browser.

[Original failure](../../.artifacts/test-lab-2/controls-run.log) · [Follow-up results](../../.artifacts/test-lab-2/controls-probe.json)

Fixed in cb1b9f95. `controls` checks that the finished Mossling guide comes back after a reload, then uses Wheat field for the part-done guide: the reload keeps the Sow wheat step, and Look on the gold tile leaves it up. It runs green end to end (`.artifacts/fixes-2/controls.json`).
