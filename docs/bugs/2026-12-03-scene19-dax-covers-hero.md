# Scene 19's framing check sometimes fails: Dax stands over the hero's chest

Found by FC-S9 replaying quest 5 by real input in Chrome (`tools/play-homestead.mjs`). It failed in one of two full
runs on the same commits: on `dist-fcs9c` the replay stopped at `19-thistlehog-calm` with
`player: chest overlapped by fight-companion:dax`; on `dist-fcs9d` (dbc6e2a1) the same step passed. Not fixed: no
cause was found in the farm rules, and the fight and story code are outside FC-S9's folders.

## What happened

When the thistlehog is calmed, the framing check for scene 19 found Dax, the fight companion, drawn across the
hero's chest. The thistlehog fight is played by real input, so where Dax ends up depends on how the fight ran.
None of the round/nov29 merges FC-S9 took touched the fight, the companion or the story stage.

## Evidence

`.artifacts/fc-s9/scene19/`: the frame (`19-thistlehog-calm-line-0.png`), the state at the failure (`failed.json`,
hero at (-34.9, -222.4), day 2, 0.79 of the day) and the replay record (`replay.json`).

## What would fix it

The stage could move the companion out of the hero's sight line when the scene's first line opens, as the first
night's custodian scene keeps the crowd clear (`tools/lib/firstnight-framing.mjs` checks the same overlap). Until
then a replay that fails here should be run again before it is counted as a regression.
