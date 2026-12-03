# Wheat V2 asks the player to wait when it needs a harvest

Tested in desktop Chrome at 1280 × 800 on game commit `0e6e8a23`.

## Steps

1. Open Wheat field and load V2.
2. Follow "Watch the wheat come" and wait after the crop ripens.
3. Inspect the ripe crop and the counter. The same state is visible at `?farm=wheat&build=V2&skip=200`.

## Expected

The objective says what to do once the wheat is ripe. It tells the player how to get wheat out of the field.

## Actual

The crop is marked Ripe and the counter remains at 0 made. The chest is empty and there is no rate tag. The tool hints for Pick up and Pull explain those actions only after the player selects a tool.

Reproduce with `bun tools/slot.mjs --look -- bun tools/play-lab-lessons.mjs controls` against the served demo.

Picture: `.artifacts/test-lab/wheat-v2-no-tag.png`.

Fixed in 11f60867. Ripe wheat behind a shut floodgate says "Use Pull on the gold floodgate to flush it down to the chest" and moves the gold marker to the gate; ripe wheat on a bank says to cut it. Test: `waitHint` in `src/game/farming-lab/guide.test.ts`. Picture: `.artifacts/fc-s1/wheat-v2-pull-prompt.png`.
