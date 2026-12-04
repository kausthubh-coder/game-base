# Reading the Mossling farm with the lens closed

**High and low both went from 8/15 to 14/15.** A fresh reader saw each final screenshot in isolation. Both readers recognized the blocked Mosslings, the moss on the stone, the stone water feature and the exposed grass behind the canopy. At high the reader could not choose between resting and settling. At low the reader called damp grass wet.

## Blind test

The original `tools/farms-play.mjs` built the three Mossling farm tiers in order, then captured each quality at the default camera. All ten tile records and all five creature records, including mark positions, match their FC-S9 counterparts exactly. Each reader had only the marked PNG, the mark instructions and the mood vocabulary. Both answer files were sealed with SHA-256 before the final truth files were opened. The answers, including uncertainty, are available verbatim. [High answers](high-answers.json) · [Low answers](low-answers.json) · [Answer hashes](answers.sha256) · [High key](high/read-high-truth.json) · [Low key](low/read-low-truth.json) · [Original scoring](../fc-s9/blind-reading.md)

| Mark | Game state | High reader | Low reader |
|---|---|---|---|
| T1 | Dry grass | Dry grass in shade | Dry grass in shade |
| T2 | Dry stone | Plain gray stepping stone | Dry gray stepping stone |
| T3 | Full moss on damp stone | Moss-covered stone | Gray stone with a moss patch, possibly damp |
| T4 | Full moss on damp stone | Moss-covered stone with an animal at the edge | Moss-covered gray stone beneath an animal, possibly damp |
| T5 | Spring | Stone spout or fountain | Stacked-stone water feature with water at its base |
| T6 | Reeds | Reeds or cattails on damp bank | Cattails on damp bank |
| T7 | Chest | Gray box with a raised lid | Gray box with a raised top |
| T8 | Damp grass | Damp grassy tile | **Miss.** Wet grass with blue droplets |
| T9 | Chest | Wooden crate with angled lid | Banded chest or crate |
| T10 | Wet ditch | Flowing water in channel | Rippling irrigation water |
| C1 | Blocked Mossling | Blocked | Blocked |
| C2 | Seeking frog | Seek, insect above pond or lily pad | Seek, insect or pond |
| C3 | Blocked Mossling | Blocked | Blocked |
| C4 | Resting Mossling | **Miss.** Rest or settle | Rest, tentative |
| C5 | Seeking frog | Seek, insect above pond or lily pad | Seek, insect or pond |

Scoring follows FC-S9's identifying ground feature and creature mood. A lidded box identifies a chest. A stone water feature at the head of the pool identifies the spring in this scene, although the low reader did not say that water emerged from it. Both readers saw a pond in the frog's picture. Neither specified the exact still ditch end, and neither could name the crossed-out tuft. The scores come from two image-only model readers, one per quality. The earlier design passes and their answers are preserved in round1 through round3.

I inspected both full-frame comparisons. The former canopy covers T1 and the old tag crosses T8 and C4. In the final images the soil, stone edges, spring rings and resting animal are visible with the lens closed. [High before and after](before-after-high.png) · [Low before and after](before-after-low.png)

## Changes

- The rate tag uses the projected farm beds, water and creature positions when choosing a clear space. A leader connects the tag to the farm. The farm nearest the interaction takes priority when phone space is tight.
- The camera cuts away tree crowns where they hide a nearby working farm. The ground shadow stays visible. Single-cell pond boulders and reeds leave the adjacent beds in view.
- A blocked Mossling stands beside its tuft with a barred tuft above it. A seeking frog shows a fly above a lily-pad pool. The new pictures share the farm atlas.
- Worked stone keeps its chipped gray edge under the moss. The renderer lifts low stones and their occupants above the water. Damp grass takes a dark stain. Spring tiles share a stone mouth with expanding foam rings.
- Old farm sites show their interaction tag even before the new board has measured production. The panel explains that no goods have been counted. The legacy presentation check now verifies that the active prompt has a visible matching tag.
- The design follows section 6's preference for a picture that reads in a still frame. The barred tuft, lily-pad bubble and rock mouth were the design choices made here. [Farming design](../../docs/round-nov29/farming-design.md)

## Local commits

Branch `t3/improve-farm-readability` starts at `991ac69a`. The tested game revision is `d0a89f9e`.

| Commit | Change |
|---|---|
| `53a1374d` | Blocked hand and pond-fly pictures |
| `2f3c23c9` | Stone rim and spring marker |
| `c4194b4e` | Plot-aware rate tags and legacy sites |
| `3fb946df` | Farm canopy cutaway |
| `02bcdd55` | Active tag priority and watercourse bounds |
| `7179203c` | Bed height, nearby rocks and spring art |
| `16913499` | Barred tuft, lower frog cue and shared spring mouth |
| `731f45c4` | Legacy interaction and visible-tag assertions |
| `d0a89f9e` | Moss cushions, blocked pose, spring rings and tag placement |

## Rendering cost and legacy saves

| Scene | Low draws | High draws | Low triangles | High triangles |
|---|---:|---:|---:|---:|
| Lens-closed Mossling farm, final frame | 6 | 9 | 2,105 | 4,146 |
| Twelve V3 farms together, peak across twelve viewpoints | 8 | 13 | 8,845 | 19,426 |
| FC-S9 twelve-farm baseline | 8 | 13 | 9,583 | 20,856 |

Counts sum the farmland and farm-parts batches in Chrome on the Apple M4 Metal renderer. The packed fixture used the earned copper save and had 84 placed objects, 38 creatures and 37 goods, matching the original sample counts. The limits are 10 draws at low and 20 at high. The single-farm reading was sampled separately using a copy of the original capture tool with a read-only cost query after the clean screenshot. The allocation guard passed across all twelve V3 farms. [Low live](live-low/live.json) · [High live](live-high/live.json) · [Cost query](measure-live.patch) · [Low packed](budget/low.json) · [High packed](budget/high.json) · [Allocation guard](alloc.log)

Both historical presentation probes passed on desktop and phone at both quality levels. The bee-box run checked 16 states. The uphill run checked 28, including arrival and all four turns at each size and quality. The active farm tag was visible beside its interaction. [Bee-box report](bee/report.json) · [Phone at the bee boxes](bee/390-low-bees.png) · [Uphill report](uphill/report.json) · [Uphill arrival](uphill/1366-high-continued.png)

## Verification

**PASS.** `bun run check` passed 1,725 tests plus 14 Convex tests. Lint reported the same 14 warnings as before. All 37 simulation scenarios, all six approved screenshot comparisons and all nine standard verification stages passed. Asset verification passed all ten checks with six existing warnings. The optional full chapter replay, human-reader study and hardware frame-rate measurements were outside this run. [Check totals](check-summary.txt) · [Scenarios](scenarios.log) · [Screenshot comparisons](shots.log) · [Verification](verify.log)
