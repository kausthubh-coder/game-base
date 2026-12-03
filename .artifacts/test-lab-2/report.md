# Farming Lab test on cc585715

ISSUES. The blind still passed check 25. The kitchen's second guide arrow disappears behind labels, the wheat guide confirms the next tool before it is used, and the Mossling lesson leaves the first pickup unexplained.

## Blind still

14 of 15. All 10 tiles and 4 of 5 creatures were right. I called A, the Mossling, settling. It was resting. Its lowered body was on the mossy stone under a roof, and the marker covered part of the pose. The three water questions all showed flowing water. The light questions covered sun and shade. The mood questions covered seek and rest.

The answers were committed before the truth was opened in `521d4583`. [Answers](answers.md) · [Score and coverage](readability-score.md) · [Marked still](readability.png)

## Browser runs

Built with `bun tools/demo.mjs build farming-lab` and served the build on the checkout's port, 5695. Ran `readability`, `roster`, and `controls` with `LAB_URL` set to that server and `LAB_ARTIFACTS=.artifacts/test-lab-2`, each through the look slot.

- **Roster.** 11 of 12 V1 guides completed. Ten produced goods, and Wheat field ripened. The kitchen failed its second marker check, after Stove. Clicking the thin gold outline around the pantry chest by hand completed Put and Hobb made bread. Hiding the labels in a browser probe exposed the same arrow.
- **V2 observations.** Wheat field, Thistle run, Gearling pit, Lamp pond and Bramble's furrow had no farm rate tag at any of the three sampled times. Bait field, Bee boxes and Rootsnare patch had a tag at some sampled times. The roster did not exercise the manual actions in V2. Wheat V2 showed the prompt to Pull the ripe crop through the floodgate.
- **Check 26.** All 36 V3 low-quality samples fit the budget across 12 lessons. The maxima were 24 draw calls and 37,570 triangles. The roster recorded no page, console or request errors.
- **Controls.** The original runner stopped at the second Mossling marker check. Mossling finishes in one stroke and correctly reloads without a marker. A separate probe used Wheat field for the partial-guide reload and wrong-tool checks. Both worked. Cancel preserved the edit, a Mossling V3 edit survived reload, the low quality setting loaded, Bee boxes tags had no overlap in the sampled frame, and Bramble's tag showed Tusk tip. An emulated touch tap finished Mossling at 390 px. The 320 px header fit above the board. The probe recorded no page, console or request errors.

[Roster output](roster.json) · [Kitchen probe](kitchen-probe.json) · [Controls failure](controls-run.log) · [Controls follow-up](controls-probe.json)

## Manual play at 390 × 844

- **Mossling stones.** Followed the Dig marker and made one fiber. The guide stayed on Watch. Found Pick up in the Hand group and collected the fiber by clicking the stone under the Mossling.
- **Wheat field.** Followed Dig and Sow, waited for ripe wheat, selected Pick up and cut the marked tile. It put two wheat in the bag and moved the marker to the next ripe tile. The earlier Dig showed "Sow wheat." as its feedback. That happened again on a fresh start. The harvest step tells the player which tool to use, but leaves Sow wheat selected after the build steps had picked their tools automatically.

[First moss pickup](phone-moss-pick-result.png) · [First wheat cut](phone-wheat-cut.png)

## Findings by player impact

1. [The kitchen's second arrow is covered](../../docs/bugs/farming-lab-kitchen-guide-arrow-covered.md).
2. [The wheat Dig shows feedback for the next tool](../../docs/bugs/farming-lab-guide-confirms-next-tool.md).
3. [The first moss pickup has no hint](../../docs/bugs/farming-lab-moss-pickup-hint.md).

The [controls runner failure](../../docs/bugs/farming-lab-controls-replay-expects-second-moss-step.md) affects the test. It leaves no player stuck.

The other ten lessons were not played by hand. This run did not use a physical phone, play the campaign, check cloud saves, or test the visual cues outside the marked sample.

The Farming Lab typecheck and all 169 lab tests passed. The final `bun run verify` passed all nine parts. [Verification log](verify.log)
