# The gold guide splits single strokes into several clicks

Tested in desktop Chrome at 1280 × 800 on game commit `0e6e8a23`.

## Steps

1. Open Wheat field and load Reset.
2. Follow each gold tile with the tool the page selects.
3. Read the stroke count after the guide says to watch the wheat.

## Expected

Wheat field completes in two strokes: dig the line, then sow the line. Check 3 of [the farming design](../round-nov29/farming-design.md#acceptance-checks) allows at most two strokes for each V1.

## Actual

Wheat field asks for four Dig clicks and four Sow wheat clicks. The counter reads **8 strokes**. The first wheat still ripens. Thistle run, Fox hedge, Lamp pond and Rootsnare patch also exceed two strokes.

The guide makes one step for each tile in a multi-tile stroke. The page's tools send a stroke for just the clicked tile. The rule test applies each authored multi-tile stroke as a single operation, so it passes.

Reproduce with `bun tools/slot.mjs --look -- bun tools/play-lab-lessons.mjs roster wheat` against the served demo. Compare `results.wheat.v1.moves.length` and the on-screen counter with the two-stroke limit.

Picture: `.artifacts/test-lab/wheat.png`.

Fixed in 11f60867. A guide step is one authored stroke: a click with its tool on its line plays the whole line. Wheat field takes 2 strokes, and every V1 takes at most 2. Test: check 3 on the page in `src/game/farming-lab/guide.test.ts`. Picture: `.artifacts/fc-s1/guide-two-strokes.png`.
