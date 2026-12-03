# The open meadow's still picture misses the readability target

Tested in desktop Chrome at 1280 × 800 on game commit `0e6e8a23`.

## Steps

1. Open Open meadow in daytime at about 9.55 lab seconds.
2. Use the marked screenshot with the lens and text tags hidden.
3. Guess each tile's requested state and each creature's mood. Compare with the snapshot of the same frame.

## Expected

At least 14 of 15 states can be read from the still picture, per [check 25](../round-nov29/farming-design.md#acceptance-checks).

## Actual

11 of 15 were correct. The stream at tile 5 looked still. The lamp at tile 10 drew a bright pool even though the tile was in sun. The Thistlehog and Rootsnare poses did not distinguish the guessed moods from the real moods.

| Mark | Guess | Simulation |
|---|---|---|
| 1, height at (0, 0) | +1 | +1 |
| 2, moisture at (2, 2) | Dry | Dry |
| 3, water at (2, 6) | Flowing | Flowing |
| 4, water at (9, 6) | Flowing | Flowing |
| 5, water at (12, 6) | Still | Flowing |
| 6, stone at (3, 5) | Moss-covered | Moss-covered |
| 7, light at (6, 5) | Shade | Shade |
| 8, light at (4, 7) | Sun | Sun |
| 9, moisture at (8, 7) | Damp | Damp |
| 10, light at (12, 7) | Lamp | Sun |
| A, Mossling | Rest | Rest |
| B, Thistlehog | Rest | Seek |
| C, Fox | Seek | Seek |
| D, Gearling | Seek | Seek |
| E, Rootsnare | Settle | Rest |

Recreate the marked exercise with `bun tools/slot.mjs --look -- bun tools/play-lab-lessons.mjs readability` against the served demo. The answers were recorded before reading the captured tile and actor state.

Picture: `.artifacts/test-lab/readability.png`. Guesses and truth: `.artifacts/test-lab/readability-score.json`.
