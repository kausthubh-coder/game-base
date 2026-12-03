# The build controls cover the lesson at 320 px wide

Tested in Chrome with a 320 × 700 viewport on game commit `0e6e8a23`.

## Steps

1. Open The kitchen and load V3.
2. View the page at 320 px wide with the page scrolled to the top.

## Expected

The header grows to fit its wrapped controls. The lesson name, instructions and field begin below them.

## Actual

The farm picker covers the title. The build buttons cover the second instruction line. The 4× button sits over the field beside the rate and chest tags. The same controls fit above the field at 390 px.

Reproduce with `bun tools/slot.mjs --look -- bun tools/play-lab-lessons.mjs controls` against the served demo. Compare `narrow.speedBottom` with `narrow.sceneTop` in `.artifacts/test-lab/controls.json`.

Pictures: `.artifacts/test-lab/phone-320.png` and `.artifacts/test-lab/phone-390.png`.

Fixed in 11f60867. The header and workbench no longer shrink in the page's column, so the header grows to fit its wrapped controls: at 320 px the 4× button ends at 178 px and the field starts at 185 px. No unit test; checked in Chrome. Picture: `.artifacts/fc-s1/phone-320.png`.
