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

## Play it

`bun tools/demo.mjs build farming-lab`, then `bun tools/serve.mjs dist/demos/farming-lab <port>` (your port
from `bun tools/doctor.mjs --quick`), and open it. Pick a farm, then Reset (unbuilt), V1, V2 or V3. In an
unbuilt lesson the gold marker shows each tile of the first farm, and the page picks the tool for it. Each click
is one stroke. Tags over the board show each creature's mood, what each chest holds, and each living farm's
goods a minute and pips. The URL takes `farm`, `build`, `speed=4` and `skip=<seconds>`.

Chests and tables are storage inventories. A Chute placed beside a chest carries its goods to the chest at the
end of the line, 2 a second; the Chute tool on a chute turns it. Click a chute to set its filter (Everything, Only
these, Everything else), and the storehouse to search, take from and deposit into every chest it links. The
Sorting store place shows both: Bramble's furrow at V3 with its wheat sorted from the rest.

The page keeps the old lab's look. Parts with no model of their own yet (floodgate, water clock, bridge, den,
table, big chest, hatch) borrow the nearest existing one until the lab's world is drawn.

## Check it

| Command | What it proves |
|---|---|
| `bun test src/game/farming-lab` | The design's acceptance checks 1 to 24 and 27, each test named after its check |
| `bun tools/sim.ts scenarios farming-lab` | Prints the tier table: every farm's V1, V2 and V3 over 5 lab minutes with the standard hand, then the sorting store's line |
| `bun test src/game/storage` | Inventories, chutes and filters, overflow, the storehouse's take and deposit |
| `bun tools/sim.ts scenarios farm-roster` | Every lesson's first farm is one or two strokes away and answers in time |
| `bun tools/play-farm-roster.mjs <url>` | Every lesson's V1 built by clicking the gold marker in Chrome, a picture each |
| `bun tools/play-farming-lab.mjs <url>` | The Mossling lesson played by mouse and keys with a clip, every place at every build loaded with a picture, and the page at phone width |

Pictures and clips land in `.artifacts/farming-lab/`.
