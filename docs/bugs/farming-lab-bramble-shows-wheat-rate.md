# Bramble's V3 shows the wheat rate and omits the tusk rate

Tested in desktop Chrome at 1280 × 800 on game commit `0e6e8a23`.

## Steps

1. Open Bramble's furrow and load V3.
2. Let it run for about 3 minutes and 20 seconds, or open `?farm=bramble&build=V3&skip=200`.
3. Compare the board's rate tag with the lesson objective and counter.

## Expected

The lesson lets the player read the rate and pips for tusk tips, the good its objective names.

## Actual

The HUD shows 5 tusk tips made and collected. The only rate tag says Wheat, 55.3/min. It has three pips. The same lesson also shows only Wheat around 3 and 5 minutes. The farm finder groups nearby outputs and labels the group with the good produced in the greatest quantity.

Reproduce with `bun tools/slot.mjs --look -- bun tools/play-lab-lessons.mjs controls` against the served demo. Check `brambleRates` and `brambleCount` in `.artifacts/test-lab/controls.json`.

Picture: `.artifacts/test-lab/bramble-v3-tags.png`.

Fixed in 604ecf00, by the registry rule that counts earned goods only: Bramble's furrow wheat is what the untouched land makes anyway. At 3:20 the tag reads "Tusk tip · 1.3/min · ●●● · hands-free". Test added in 11f60867: `Bramble V3 shows tusk tips` in `src/game/farming-lab/guide.test.ts`. Picture: `.artifacts/fc-s1/bramble-v3-tusk-tag.png`.
