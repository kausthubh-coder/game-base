# Farming Lab

The lab is where the farming rules of `docs/round-nov29/farming-design.md` are played before the campaign uses
them. No part makes goods. Only a creature or a crop does, and only while its tile gives it what it needs.

## Where things are

| What | Where |
|---|---|
| The rules: board, water, light, goods, creatures, people, farms by counting | `src/game/farming-lab/*.sim.ts` |
| Every number, and the three taste switches | `src/game/farming-lab/numbers.sim.ts` |
| The twelve lesson meadows, their V1, V2 and V3, the open meadow, the sorting store and check 2's bare meadow | `src/game/farming-lab/meadows.sim.ts` |
| Chests, chutes with filters and the storehouse (`docs/round-nov29/storage.md`) | The rules in `src/game/storage/`; which tiles make a chute line and which chests a storehouse links in `src/game/farming-lab/storage.sim.ts` |
| The standard hand and the tier table | `hand.sim.ts`, `tiers.sim.ts` |
| What is built differently from the design, and why | Section 12 of `docs/round-nov29/farming-design.md` |
| The page | `demos/farming-lab/`; the chute and storehouse panels in `storage-panel.ui.ts` |

## The same rules on the campaign's land

The rules run on a board of any size (`docs/round-nov29/farming-campaign.md`, 1.1 and 5.4). A run carries:

| On the run | What it is | The lab's |
|---|---|---|
| `g` | The board's `Grid`: width, depth, `cell`, `point`, `toward`, `neighbors`, `within`, `apart`, `square`. Make one with `makeGrid(width, depth)` and pass it as `createRun(..., { grid })`. | `LAB_GRID`, 16 by 12. The names `cell`, `point` and the rest exported by `board.sim.ts` are its arithmetic. |
| `isNight(s)` | Whether it is night now. The campaign passes its clock's `darkAt(timeOfDay)`. | The dial |
| `profile` | The numbers the lab and the campaign read differently: crop times, root crops, a farm's hold, the pips window, the pip lines, the day. `LAB_PROFILE` and `CAMPAIGN_PROFILE` in `numbers.sim.ts`. | `LAB_PROFILE` |
| `cropScale` | Crop growth times are multiplied by it: 50 in the campaign. | 1 |
| `chests` | The chest port (`chests.sim.ts`): `room`, `count`, `stacks`, `put` and `take` for the chest or table on a tile. | The lab's own stores |

A rule that would scan every tile scans `land.busy` (stone, moss, plants, churned soil, parts, hatches), the
lamp or water lists, or the square its reach already limits it to. A caller that writes tiles itself sets
`run.dirty` so the board is worked out again. A 128 by 48 board with over 100 creatures and 200 goods runs about
15,000 steps a second here, and working it out again with 30 lamps takes about 0.2 ms (`size.test.ts`).

Farms are counted in a registry, `LabState.tally`: earned goods by tile and period, so the campaign keeps a day
of counts instead of a day of events. A farm is living once it has made earned goods in two different periods and
stays living until it makes nothing for longer than one hold (180 s in the lab, three game days in the
campaign). Its pips come from its best three periods in a row inside the pips window, against `PIP_LINES`.
`skip(run, lightSeconds, darkSeconds)`, or `lab.skip`, pays each hands-free farm its counted rates for skipped
time and grows the crops, with no steps played.

## Play it

`bun tools/demo.mjs build farming-lab`, then `bun tools/serve.mjs dist/demos/farming-lab <port>` (your port
from `bun tools/doctor.mjs --quick`), and open it. Pick a farm, then Reset (unbuilt), V1, V2 or V3. In an
unbuilt lesson the gold marker shows the first tile of each stroke of the first farm, and the page picks the tool
for it; a click there with that tool plays the whole stroke, up to a line of four, so a V1 takes its one or two
strokes. Every other click is one stroke on one tile. Once the guide is done, a wheat farm whose ripe crop waits
on a hand moves the gold marker to the floodgate to pull or the wheat to cut (`guide.sim.ts`). Tags over the
board show each creature's mood, what each chest holds, and each living farm's goods a minute and pips. The URL
takes `farm`, `build`, `speed=4` and `skip=<seconds>`. A reload opens the meadow as it was saved, with its guide
step, unless the URL names another build or has `skip`.

Chests and tables are storage inventories. A Chute placed beside a chest carries its goods to the chest at the
end of the line, 2 a second; the Chute tool on a chute turns it. Click a chute to set its filter (Everything, Only
these, Everything else), and the storehouse to search, take from and deposit into every chest it links. The
Sorting store place shows both: Bramble's furrow at V3 with its wheat sorted from the rest.

The page keeps the old lab's look. Parts with no model of their own yet (floodgate, water clock, bridge, den,
table, big chest, hatch) borrow the nearest existing one until the lab's world is drawn.

## Check it

| Command | What it proves |
|---|---|
| `bun test src/game/farming-lab` | The design's acceptance checks 1 to 24 and 27, each test named after its check; each reference build's pips; skipped time; the speed at the land's size |
| `bun tools/sim.ts scenarios farming-lab` | Prints the tier table: every farm's V1, V2 and V3 over 5 lab minutes with the standard hand, then the sorting store's line |
| `bun test src/game/storage` | Inventories, chutes and filters, overflow, the storehouse's take and deposit |
| `bun tools/sim.ts scenarios farm-roster` | Every lesson's first farm is one or two strokes away and answers in time |
| `bun tools/play-farm-roster.mjs <url>` | Every lesson's V1 built by clicking the gold marker in Chrome, a picture each |
| `bun tools/play-farming-lab.mjs <url>` | The Mossling lesson played by mouse and keys with a clip, every place at every build loaded with a picture, and the page at phone width |

Pictures and clips land in `.artifacts/farming-lab/`.
