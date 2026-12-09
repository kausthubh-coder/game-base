# Round of 2026-11-29

Kausthubh's asks for this round, in his words: redo the farming lab; try a Pokemon-style "separate independent
thing so when the player goes to the door it teleports into another" place; improve bridges and water; improve
the characters' personas and the loading screens; take less memory and improve the tooling. And: "try not to use
all my usage", use Opus for most things, and don't take too much of the Mac mini's resources.

The coordinator (the thread Kausthubh talks to) owns this file, the branch `round/nov29`, every merge and every
brief. Helpers write only inside the paths their brief names.

## Where things stand (checked 2026-11-29)

- `main` (live) has not moved since 2026-11-11.
- `release/act1-first-half-beta` is the first half of Act 1 through Lamp Gallery: sprites only, real combat,
  digging and water fixed, mobile controls. Never published. Its tracker is `docs/act1-beta-tracker.md`.
- `t3/farming-lab` is that beta plus the Farming Lab (`demos/farming-lab`, `src/game/farming-lab/`,
  `docs/farming-lab.md`): eleven farms on shared water, shade and flow rules. Kausthubh has not played it and wants it
  redone with a real game design.
- `round/nov29` starts from `t3/farming-lab`. Every helper's worktree is cut from it.
- The campaign still uses the one-fence Mossling pen (`src/game/farms/sites.sim.ts`,
  `src/game/quests/moss-pen.sim.ts`). He called it "so stupid". His plan for farming is in
  `docs/round-nov29/his-farming-plan.md`.

## Who does what this round

Kausthubh set this on 2026-11-29. It replaces the split in the `coordinate-game` skill for this round.

| Model | Use it for | Cost |
|---|---|---|
| Fable 5.2 | Game design and deep thinking: the farming design, the cast's personas (both done) | Very expensive. Not used from 2026-11-30 on his word: open design calls go to Kausthubh |
| Astra 6.2 | 3D worlds: water, bridges, rooms, the lab's ground | Expensive: look work only |
| Opus 5.5 | Most building: systems, rules, interface, tools | The default builder |
| Sol 6.2 | Testing, playing in the browser, checks, 2D art, chores | Cheap: every builder is followed by a Sol tester |

## Workstreams

| # | Work | Who | Branch | Owns (writes only here) | Wave |
|---|---|---|---|---|---|
| F1 | Farming design | Fable | `round/farm-design` | `docs/round-nov29/farming-design.md` | merged 9ba5ba77 |
| F2 | Cast personas | Fable | `round/personas` | `docs/round-nov29/personas.md` | merged e29c0ea0 |
| I1 | Interiors: a door takes you to a separate place and back | Opus | `round/interiors` | `src/game/interiors/`, new `src/game/views/interior*.ts`, `docs/round-nov29/interiors.md`; one hook at the door interaction, reported | merged 8eac82ee; leave by the mat or E (his call 11-30); 3D room merged d40fe9d6, 2D room merged 87fe664d; he picked 3D for every room (11-30), 2D stays behind its switch, Sol paints 2D (round/interior-2d) |
| W1 | Water and bridges look | Astra | `round/water-bridges` | `src/features/water/`, `src/features/painted/water.ts`, a small river hook in `src/game/views/world-painted.view.ts`, the regional crossing's bridge placement in `src/game/views/world-landmarks.view.ts`, the bridge code wherever it lives under `src/features/props/builders/` (city-2, hall, rooms, valley), their entries in `src/content/props.ts`, `docs/round-nov29/water-bridges.md` | merged 9c403548 |
| T1 | Lighter tools, less memory | Opus | `round/tooling` | `tools/`, `docs/round-nov29/tooling.md`, `docs/fast-everywhere.md`; game-side memory fixes only in `src/features/assets/` | merged 6fcfead8, full verify passes |
| F3 | Farming Lab rebuilt to F1's design | Opus (rules, slices 1-11) then Astra (its world) and a builder for the page (slice 12) | `round/farm-lab` | `src/game/farming-lab/`, `demos/farming-lab/`, `docs/farming-lab.md` | rules + page merged df42e870, all 12 farms hold; live at https://mac-mini.taile36082.ts.net:15438/ (old site kept as `~/box/jobs/farming-lab/site-2026-11-21`); waiting on his play before Astra's world |
| L1 | Loading screen: honest progress, Gilded Hearth look | Opus | `round/loading` | `src/main.ts` and the loading node in `index.html` (granted), `src/game/boot.ts`, progress parts of `src/game/shell/art.ts` and `game.ts`, new screen files under `src/game/ui*`, the film-start wait in `story-opening.view.ts` and `demos/opening/sound/index.ts`, `docs/round-nov29/loading.md` | merged cfe6f4f0, dusk softened on his pick; sounds held during the film: Begin wait 5.9 s -> 2.8 s at 10 Mbps |
| P1 | Dialogue rewritten to F2's personas | Opus | `round/dialogue` | `src/game/content/dialogue.ts` and the scene line files | paused 2026-11-30 on his word; merge only with new voice clips |
| S* | Test each finished build like a player | Sol | `round/test-<x>` | `docs/bugs/`, `.artifacts/` | 2-3 |
| F4 | Farming into the campaign: design for the real world, quests, pips, bench, build slices | Fable (his OK 12-03) | `round/farm-campaign` | `docs/round-nov29/farming-campaign.md` | merged fcf7680e (`docs/round-nov29/farming-campaign.md`) |
| S2 | Storage: small and big chests, chutes with filters, a storehouse with one searchable inventory | Opus | `round/storage` | `src/game/storage/`, lab `.sim.ts` and `main.ui.ts`, `lab.css`, `docs/round-nov29/storage.md`, `docs/farming-lab.md` | merged b1f66ee6, all 12 farms unchanged plus the sorting store |
| F5 | The Farming Lab's 3D world (section 8, "What Astra builds") | Astra | `round/lab-world` | lab `*.view.ts`, `src/features/props/builders/lab-*.ts` | merged 4a07f21c: all 12 V3 at most 24 draws and 38,264 triangles at low; live on the lab link with storage (12-03, old site kept as `site-2026-12-02`); check 25 waits on the new poses |
| I2 | Three more 3D rooms behind doors | Astra | `round/rooms` | `src/game/interiors/rooms.sim.ts` entries, new room builders, `interiors.md` | merged cbeeffca: granary, farmhouse, kennel cottage, 5 draw calls each at low; verify 9/9 with rooms on |
| S3 | Play the lab like a player, checks 25 and 26 | Sol | `round/test-lab` | `docs/bugs/farming-lab-*`, `.artifacts/test-lab/` | merged 30e52bfd: 12 lessons answer, check 25 at 11/15, ten bug files; 7 page bugs go to FC-S1, 3 look bugs to F5 |
| S4 | Play the round's game build end to end | Sol | `round/test-game` | `docs/bugs/round-*`, `.artifacts/test-game/` | done fdad915a: six bugs, fixing in B1 (`round/fixes-1`) |
| FC-S1 | Lab rules size-free, the two rule fixes, the lab page bugs | Opus | `round/fc-s1` | farming-campaign.md 5.2 | merged 7555a4ca: 17,495 steps/s at 128x48, 7 lab bugs fixed; open: Gearling V1 and Bramble V1/V2 never count as living in a 180 s hold |
| FC-S2 | The land: sampler, farms system, flags and events | Opus | `round/fc-s2` | farming-campaign.md 5.2 | merged 33985cc9 (with FC-S3 inside): homestead board, Mossling V1/V2/V3 10/25/48 moss; spade turns up stone only at a ditch end (coordinator call) |
| FC-S3 | Quests and words, the land's plan, the moss pen replaced | Opus | `round/fc-s3` | farming-campaign.md 5.2 | merged inside FC-S2 (33985cc9) |
| FC-S4 | Parts, recipes, bench prices, chests and the storehouse in the game | Opus | `round/fc-s4` | farming-campaign.md 5.2 | merged 198620d2: parts, prices, small/big chest, chutes, storehouse panel in the game, 1644 tests; open: `tools/chapters/seed-vault.test.mjs` has old prices (FC-S9 replay tools), Almanac toast covers the storehouse title |
| FC-S9a | Creature poses, bubbles, goods icons | Sol | `round/fc-s9-sprites` | `public/assets/**` new files | merged cf36bcf4: 60 poses, 7 need bubbles, meters, 2 icons |
| B1 | Fix the six bugs S4 found: phone Continue, bridge rail, breakfast marker, hold to skip, Lodge prompt, dotted lines | Opus | `round/fixes-1` | anything outside the farming slices | merged 468f737a: 5 of 6 fixed; breakfast marker merged e213b18a with its test (join test taught Saltgate spots, edffdd1c) |
| F6 | The new poses, bubbles and meters in the lab; wet ground and a tile grid readable again | Opus | `round/lab-poses` | lab `*.view.ts` | merged cc585715, live on the lab link; peak 24 draws / 37,570 triangles at low |
| FC-S8 | Farm parts as game models (part models first; ground and water after FC-S6) | Astra | `round/fc-s8` | `src/features/props/builders/farm/**` | merged a06ce650 and wired into the S6 view (t3/wire-farm-ground-water): low 9 draws, high 15; verify 9/9 |
| FC-P1 | Farm speed and script size | Opus | `t3/farm-performance-load-size` | crops, farms, settlement rules | merged: crops step ~38 to ~7 µs (M4); entry chunk 2.80 to 2.70 MB, sound engine its own chunk; act 1 (props builders, views) is most of the 3.9 MB |
| FC-W1 | The board seeds the den, thistles, reeds and the Rootsnare bed | Opus | `t3/seed-farm-wild-features` | `src/game/farms/**` | merged 9042ab69: wild-farms scenario (fox hedge, thistle run, lamp pond each count at 1 pip) |
| FC-P2 | Prop builders loaded on demand (402 KB of the entry chunk) | Astra | `t3/lazy-load-prop-builders` | `src/features/props/**` | merged f4f6a29e: entry chunk 2.75 to 2.25 MB, builders preload 48 blocks ahead, farm kit eager; first-playable bytes only -35 KB |
| FC-M1 | The fox den and the farm lamp remodelled | Astra | `t3/remodel-farm-den-lamp` | `src/features/props/builders/farm/**` | merged: den a mossy mound, lamp a hanging lantern (farm only; town lamps unchanged); low 9 draws, verify 9/9 |
| FC-A1 | The farm frame allocates nothing (Opus, then Astra) | Opus | its own branch | farm views, `src/features/farmland` | merged: Chrome samples 1,375 to 1-3 per 180 live frames, 0 on the packed board; guard test world-farmland.alloc.test.ts; 37 samples left in mood marks, feet and poses on a long run |
| FC-S9b | Replay tools and checks (Opus, then Astra); canopy aim fix (Astra) | Astra | `t3/farm-campaign-checks`, `t3/fix-canopy-ground-aim` | `tools/**` | merged: fresh Begin to quest 8 by real input (4 idle waits accelerated), 8 of 9 S9 checks pass, verify 9/9, --full 12/13 (beta report missing); blind reading FAIL 8/15 |
| FC-R1 | Farm readability: tag off the farm, canopy cutaway, blocked bubble, mossy stone, spring | Astra | `t3/improve-farm-readability` | farm views, sprites | merged: blind reading 14/15 at high and low (was 8/15); live farm 6 draws low, 9 high; legacy bee/uphill tags fixed. Taste call for him: faded crowns leave bare trunks over the farm |
| FC-S5 | Crops on the land | Opus | `round/fc-s5` from `round/fc-s2` | farming-campaign.md 5.2 | merged 6dd9b545: wheat on the land by day clock, stubble, flush, lab crops, queen seed still grows |
| FC-S6 | The farm view in the game: ground, goods, creatures, tags, lens, parts; farm panel fixed | Opus | `round/fc-s6` from `round/fc-s2` | farming-campaign.md 5.2 | merged (t3/farming-plain-view 68652676, Astra finishing the stalled Opus branch): low 10/10 draws, high 19/20; touch lens; Almanac clear of the storehouse |
| FC-S7 | Workers on the land, the Heartstone on pips, old farm reader retired | Opus | `round/fc-s7` from `round/fc-s2` | farming-campaign.md 5.2 | merged 89924cf7: ladder on pips, Dax hauls (check 20 on the land 1.67x); Tansy test fixed to till through crops (4e041c0b) |
| S5 | Blind check 25, lab roster and controls replay, kitchen guide marker | Sol | `round/test-lab-2` | `docs/bugs/farming-lab-*`, `.artifacts/test-lab-2/` | merged 679957f1: check 25 passes blind 14/15; three small lab bugs to B2 |
| B2 | Lab guide polish: kitchen arrow, wheat feedback, moss pickup hint, controls replay, resting pose | Opus | `round/fixes-2` | `demos/farming-lab/**`, guide, lab tool | merged: six lab guide fixes; lab link redeployed 12-03. Taste calls: pickup hint in every lesson, the hint does not pick the tool, sleep mark on every resting creature |

**Wave 3 (2026-12-03).** His words: "just implement the farm labs or new farm stuff and implement the rest of the
game and make it better use a bunch of agents dont care about usage limits care about computer resources ... use
fable if needed". He is away, so open taste calls take a default and stay changeable: farming-design section 9 takes
its recommended options (A; seconds for creature farms and the day clock for crops; pictures plus one number), and
the storage sketch he saw is built as drawn. The laptop was unreachable (T3 link and SSH), so all of it runs on the
Mac mini.

Rooms behind doors are 3D by default since 93ea681a (`?interiors=2d`, `?interiors=off`). Then FC-S5 to S7 (crops,
the plain view, people and the Heartstone) start after FC-S2, and S8 (Astra, parts and ground in the game) after F5.

Wave 2 starts as wave 1 frees room. Nothing in this round touches the campaign's farm quest: that waits until
Kausthubh has played the new lab.

## Rules for every helper this round

**Mac mini first.** It has 16 GB and is shared with other threads.

- Run `memory_pressure` before you start Chrome or a full check. Below 35% free, wait five minutes and look again.
- One Chrome per helper, through `bun tools/play.mjs start` or `bun tools/shot.mjs`. Close it when you finish a look.
- No dev server with hot reload left running. Serve a build, and stop every server you start by the pid it printed.
- `bun run verify` (or `--full`) once, at the end. During work use `bun tools/typecheck.mjs <feature>` and
  `bun test <your folder>`.
- Keep `.artifacts/` under 300 MB. Delete failed captures you won't cite.

**Usage.** When a choice is unclear or is Kausthubh's (a look, a scope, a design gap), stop and ask in your report instead of building both or guessing. Don't spawn helpers of your own. Don't use fast mode. Keep exploring reads targeted: `git grep`, not
whole-folder dumps.

**Branches.** Commit on your branch as you go, one commit per slice. Never push, never merge, never touch `main`
or `release/*`: the coordinator merges. The repo's `AGENTS.md` rules hold (`.sim.ts` purity, quality table,
draw budgets, bun only, your own port from `bun tools/doctor.mjs`).

**Sounds and voices.** Never run `tools/voice.ts` or `tools/sound.ts` without a `--dry` first, and never spend on
ElevenLabs in this round: changed lines get new clips only after Kausthubh says yes.

**Report** in this order: PASS, ISSUES or BLOCKED; what changed for a player, in plain words; the proof (commands
and their output, screenshots with paths, commit SHAs); what you did not check; and any taste call you made, with
the other option, so the coordinator can show him both.

## For Kausthubh when he's back (defaults already built in)

| # | Call | Default in the build | Other option |
|---|---|---|---|
| 1 | Farming design section 9: scaring a creature to make it give | Yes, with a price | Gentle only |
| 2 | Farm speed | Creature farms in seconds, crops on the day clock | Everything in seconds, or everything by day |
| 3 | Numbers on screen | Pictures plus one number and pips on the tag | Pictures only |
| 4 | An untended first build stops counting | After three game days with no goods | Never stops |
| 5 | Heartstone levels | 1 farm; 3 farms and 4 pips; wheat at 2 pips; 6 farms, 12 pips, 2 hands-free | Other numbers need new Custodian voice lines |
| 6 | Bench prices | 10 goods a step | Cheaper or dearer |
| 7 | Chest room | 40 or 400 goods of any mix | Minecraft-style slots (27 of up to 64) |
| 8 | Storehouse reach | Chests within 6 tiles plus chests chuted to them | Only chuted chests, or a range he sets |
| 9 | Lesson stone | Pond end of the day-one trench, with its own small oak | Field end |
| 10 | Thistle patches | Inside the grant, north-west | Outside, so the whole plot stays free to build |
| 11 | Wren's voiced dinner line "Your mossling pen's on Take" | Unchanged (a new clip costs ElevenLabs money) | Rewrite it and make one clip |
| 12 | Hobb's line `hobb.hall.0` has no clip yet (from before this round) | Plays as text | Make the clip |
| 13 | Tansy's hive bonus ("half again on the hives") | Gone with the old farm reader; Tansy comes for three bee boxes and twenty flowers | Bring a hive bonus back on the land |
| 14 | When people work | 6:00 to 18:00, then home or to the table | Around the clock, as in the lab |
| 15 | Where Hobb's loaves go | The larder, then the pantry chest | Left by the oven for the player |
| 16 | Berry hedge on the land | Fruits after 10 s of damp sun, as in the lab | Slower, as before (2 days) |
| 17 | Sowing over stubble | Allowed | Pull the stubble first |
