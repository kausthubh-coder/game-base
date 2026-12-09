# The gold guide tells players to use the currently selected tool

Tested in desktop Chrome at 1280 × 800 on game commit `0e6e8a23`.

## Steps

1. Open Mossling stones and click the first gold tile.
2. Select Look.
3. Click the next gold tile as instructed.

## Expected

The guide still says Dig, which completes the indicated step. Players can inspect tiles and resume building when ready.

## Actual

The prompt changes to "use Look on the gold tile (1 to go)." Looking updates the inspector, and the same guide step stays up. The prompt takes its tool name from the active tool. Guide progress requires the tool the step was authored for.

Reproduce with `bun tools/slot.mjs --look -- bun tools/play-lab-lessons.mjs controls` against the served demo. Check `wrongTool` in `.artifacts/test-lab/controls.json`.

Picture: `.artifacts/test-lab/guide-wrong-tool.png`.

Fixed in 11f60867. The instruction names the guide step's tool, whatever tool is picked. Test: `guideText` in `src/game/farming-lab/guide.test.ts`. Picture: `.artifacts/fc-s1/guide-names-step-tool.png` (Look picked, the guide still says Sow wheat).
