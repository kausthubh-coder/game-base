# A honey rate tag covers the chest count

Tested in desktop Chrome at 1280 × 800 on game commit `0e6e8a23`.

## Steps

1. Open Bee boxes and load V3.
2. Let it run for about 3 minutes and 20 seconds, or open `?farm=bees&build=V3&skip=200`.
3. Read the count over the left chest.

## Expected

The chest count and the nearby Honey rate can both be read.

## Actual

The Honey rate overlaps the chest label. Only the beginning of the count is visible. The right chest's count is clear.

Reproduce with `bun tools/slot.mjs --look -- bun tools/play-lab-lessons.mjs controls` against the served demo. The overlapping labels are in `overlappingTags` in `.artifacts/test-lab/controls.json`.

Picture: `.artifacts/test-lab/bees-v3-tags.png`.
