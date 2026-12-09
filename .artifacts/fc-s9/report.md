# FC-S9 farm campaign checks

**ISSUES.** The fresh campaign passed through quest 8. The blind reader scored 8/15 at both graphics levels. The two historical farms also offer an interaction with no tag visible. The twelve-farm render budget passed at both levels.

Branch `t3/farm-campaign-checks` includes the previous replay work through c9da8bec and the integration branch with canopy fix 931716c0 at merge 30108fb3. The tested code revision is d36783fd. Major changes are the farm-tag reader (dcb6acd3), twelve-farm budget (3a5f72cb), blind-read bug (6d48ea62), pointer-only lesson (d9225539), ditch-bed camera (e961d2cd), last pelt and idle accounting (9812707d), and the Dax card check (d36783fd). All browser measurements here used Chrome on the Mac mini's Apple M4 Metal renderer. The budget counts the draw calls and triangles attributed to both the farmland and farm-parts batches in a frame. Frame timings apply to the recorded sleep interaction on this machine.

| Check | Verdict | Observation and evidence |
|---|---|---|
| 1. Fresh Begin through quest 5 | PASS | The homestead replay finished quest 5, earned Heartstone 2 and unlocked Greywood. [Replay](fresh/home/replay.json) · [Earned save](fresh/home/earned-homestead.save.json). Both spade clicks hit the authored cells. The Mossling reached the stone 2.378 s after the second dig. The tuft appeared after 6.775 s and walking onto it completed the pen step. [Film](fresh/home/film-moss-stone.mp4) · [First dig](fresh/home/lesson-dig-10_-230.png) · [Second dig](fresh/home/lesson-dig-10_-231.png) · [Moss](fresh/home/moss-on-lesson-stone.png) · [Mossling](fresh/home/mossling-on-lesson-stone.png) · [Tuft](fresh/home/tuft-on-lesson-stone.png) |
| 2. Fence beside a dry stone | PASS | After placing one fence with a mouse click and waiting 20.288 s, the lesson stone was dry, moss was zero and the pen step was incomplete. [State](fresh/home/fence-by-dry-stone.json) · [Picture](fresh/home/fence-did-nothing.png) |
| 3. Read the farm without the lens | FAIL | 8/15 at high and low, against 14/15 required. Six ground features and two moods read correctly. Both seeking frogs were assigned the wrong need. [All 15 answers and truth](blind-reading.md) · [High picture](read-high/read-high-marked.png) · [Low picture](read-low/read-low-marked.png) |
| 4. Cost with every farm at its third build | PASS | Across twelve V3 views, the peak at low was 8 draws and 9,583 triangles (limit 10 and 15,000). High peaked at 13 and 20,856 (limit 20 and 40,000). Diagnostic fixture with all twelve farms together. [Low samples](budget/low.json) · [High samples](budget/high.json) |
| 5. Mid-cycle save and Continue | PASS | Three goods and eight creatures matched at the first step and over the following 30 game seconds. [Exact comparison](land/continue-exact.json) · [Browser Continue and controls](land/report.json) |
| 6. Walk to Hollowmere and back | PASS | The home board unloaded in town. The chest rose from 6 to 12 and all 13 wet ditches retained their water. [State and route](land/report.json) · [Back at home](land/hollowmere-2-back.png) |
| 7. Hands-free farm through sleep | PASS | The tent's sleep action raised the chest from 7 to 20. The longest of 391 measured animation-frame gaps was 17 ms, with zero over 100 ms. [Measurements and setup](land/report.json) · [Morning](land/sleep-1-morning.png) |
| 8. Earn homestead, bench and copper again | PASS | All five stage input/output hashes matched. The player earned the jacket, strip and padded copper grip, restored Dax to watch and unlocked Gold on the arches. Zero debug clicks. [Chain and hashes](fresh/chain-audit.json) · [Copper audit](fresh/copper-final/audit.json) · [Earned copper save](fresh/copper-final/earned-copper.save.json) |
| 9. Six approved pictures | PASS | All six passed. The farm scene differed in 0.02% of pixels. [Shot comparison](shots-final/report.json) · [Current farm](shots-final/farm.png) · [Approved farm](shots-final/approved-farm.png) |
| Dax hauls between job-post chests | PASS | Dax moved eight goods in two four-good trips. [Film](land/dax-haul.mp4) · [Timeline](land/dax-timeline.json) |
| Sound from the first input | PASS | Chrome's no-input control stayed suspended. A click after load, a click about 6.05 s before the audio engine arrived, and W before load all produced a running AudioContext and a measured audio signal. [Signal samples](sound/report.json) · [Summary](sound.log) |
| Farm tag readers | PASS on the counted farm; FAIL on both historical layout fixtures | Each reader uses the shared tag selector and reads the good icon, rate, pips and optional hands-free indicator. Mossling V1, V2 and V3 passed at high and low. The old bee boxes and uphill spring still offered a usable farm and displayed no corresponding tag. [New farm high](read-high/farms-play.json) · [Low](read-low/farms-play.json) · [Bee failure](presentation-final/report.json) · [Uphill failure](uphill/report.json) |
| Chapters and workflow | PASS | 43 chapter tests, including the Seed Vault prices, and 38 workflow tests. [Chapters](chapters-final.log) · [Workflow](workflow-final.log) |

The Continue, Hollowmere, sleep, Dax and sound rows use the inherited browser runs. The land report lists every diagnostic setup action. Save/reload, the walk, sleep and the job assignment were exercised in Chrome. Only the fresh-chain rows establish earned campaign progress.

## Regression checks

Types, boundaries, 1,724 game tests and 14 Convex tests passed. Lint reported 14 warnings and two informational notices. All 37 rule scenarios passed. [Check](check.log) · [Lint](lint.log) · [Scenarios](scenarios-final.log)

The standard verification passed 9/9, including the six approved scenes and normal input recordings. [Verification log](verify-final.log)

The final `bun run verify --full` ran once. **12 of 13 passed.** Cloud save, scene framing, smoke and UI all passed. The beta gate failed because this checkout had no accepted fresh-Begin-through-Lamp-Gallery report at `.artifacts/beta-final/report.json`. Earned coverage here ends with quest 8. [Full verification](verify-full.log) · [Beta gate error](full-beta.log)

Inherited rule fixes include the thistle patches (22fe83e5), Burrower copper (27f11b85), west-gate approach (83c95348), dry-fence living count (0efa0197) and Dax's two job-post chests (5f39013b). The Seed Vault prices changed in e4440323 and the sound input check in f5ac4b28.

## Accelerated waits in the passing replay

Quest 5 used the normal game clock throughout. In quests 7–8 the runner checked idle state every 0.05 game seconds, stopped at an available pickup, visitor or relevant event, and used normal keys and mouse for every interaction and fight. The four waits added 3,095.35 game seconds in total. [Per-wait accounting](fresh/copper-final/audit.json) · [Inputs and wall timestamps](fresh/copper-final/replay.json)

| Quest | Waiting for | Game seconds advanced |
|---|---|---:|
| 7 | Thistlehog to pass the post and shed a quill | 13.60 |
| 8 | Fox to eat the hedge berries and produce seeds at its den | 130.65 |
| 8 | Night and the Burrower at the carrot | 671.50 |
| 8 | Ordinary night visitor at the home fence | 2,279.60 |

The failed first copper attempt is preserved in [fresh/copper](fresh/copper/replay.json). It earned the visitor's pelt, then timed out opening Dax's card. The passing attempt restarted quests 7–8 from the same Greywood save. The four waits above are from that passing attempt alone.

## Blind answers

| Mark | Reader at high | Reader at low | Game state at high and low | Credit |
|---|---|---|---|---|
| T1 | Hidden by canopy | Hidden by canopy | Dry grass | Miss |
| T2 | Stone | Stone | Dry stone | Hit |
| T3 | Mossy stone | Mossy stone | Damp stone with full moss | Hit |
| T4 | Damp grass | Damp grass | Damp stone with full moss | Miss |
| T5 | Wet ditch | Wet ditch | Wet spring | Miss |
| T6 | Reeds | Reeds | Reeds on damp grass | Hit |
| T7 | Chest | Chest | Chest on dry grass | Hit |
| T8 | Hidden by tag | Hidden by tag | Damp grass | Miss |
| T9 | Chest | Chest | Chest on damp grass | Hit |
| T10 | Flowing wet ditch | Flowing wet ditch | Wet ditch | Hit |
| C1 | Seeking | Seeking | Blocked Mossling | Miss |
| C2 | Seeking light | Seeking light | Frog seeking a still ditch end | Hit for mood |
| C3 | Seeking | Seeking | Blocked Mossling | Miss |
| C4 | Hidden by tag | Hidden by tag | Resting Mossling | Miss |
| C5 | Seeking light | Seeking light | Frog seeking a still ditch end | Hit for mood |


Secondary replay screenshots were compacted as WebP previews. The [capture index](compact-captures.json) maps the original PNG names and hashes. The five requested lesson images, blind-test images, input traces and earned saves are retained.
