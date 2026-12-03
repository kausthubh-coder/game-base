# The lab has no low graphics setting

Tested in desktop Chrome at 1280 × 800 on game commit `0e6e8a23`.

## Steps

1. Open the Farming Lab and load Mossling stones V3.
2. Look for a graphics setting in the header or workbench.
3. Compare `?farm=moss&build=V3&skip=200` with the same address plus `&quality=low`.

## Expected

Check 26 of [the farming design](../round-nov29/farming-design.md#acceptance-checks) calls for measuring every V3 with the lab at low quality.

## Actual

The lab has no graphics control. Its page reads `farm`, `build`, `speed` and `skip`. The renderer uses the same scene settings when the URL asks for low quality.

The browser run recorded the lab's own Three.js counters for every V3. Treat the counts as default graphics. The per-lesson readings are in `.artifacts/test-lab/roster.json`.

Reproduce with `bun tools/slot.mjs --look -- bun tools/play-lab-lessons.mjs roster moss` against the served demo. Compare the default frame sample with the 200-second V3 sample requested with `quality=low`.

Picture: `.artifacts/test-lab/quality-low.png`.
