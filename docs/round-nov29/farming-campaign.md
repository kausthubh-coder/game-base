# Farming in the campaign

Written 2026-12-03. It extends `docs/round-nov29/farming-design.md` (called "the design" below) and puts the
Farming Lab's rules into the real game. Opus builders build from section 5. Nothing here reopens the storage
design, the three taste calls of the design's section 9, or the rule that no new voice clips are made.

## 0. The summary

1. The homestead becomes one board of tiles, one tile for each block column. The board is read from the world's
   blocks, placed things and crops, and the lab's rule files run on it as they are.
2. The world stays the truth for shape. The board is the truth for ditch water, moss, loose goods, creatures and
   crops on the land.
3. The board steps all the time, wherever the player is. A sleep or a wait pays each hands-free farm its counted
   rate for the skipped time.
4. The save holds the board in about 35 KB (an estimate, with a 60 KB bar).
5. Quests read counters the farms system keeps as flags, such as `farm.moss.got`. A step is done when a creature
   answered something the player changed and the good reached them. No step looks at a shape.
6. "Build a Mossling pen" becomes "make a wet, shaded stone and pick up the moss". One fence makes nothing.
7. The Heartstone counts living farms and pips. Its numbers stay at the ones the Custodian's recorded lines say.
8. A bench step costs 10 goods, which is 10 minutes at a first build.
9. Both failing lab checks get a design call in section 4.
10. Nine slices in section 5. Four start now.

## 1. How the lab rules run on the real world

### 1.1 The choice

One board covers the whole homestead. I call it the land. A tile is one block column. The farms system keeps the
board in step with the world, and every lab rule runs on it unchanged.

I looked at two other ways and dropped them.

| Way | Why not |
|---|---|
| A small board round each farm | Farms must meet. One water clock drives Mosslings, the Thistlehog and the bees, and goods float from one farm's ditch to another's chest. A seam between boards breaks each of those. |
| Rules straight on block columns near the player | Every lab file reads tiles through a flat array and its tests are written that way. Rewriting them for blocks throws away 4,700 lines that pass, and farms would stop when the player walks off. |

The land's bounds are data in a new file, `src/game/content/farmland.ts`. My proposal is x from -96 to 31 and z
from -256 to -209, which is 128 by 48 tiles, 6,144 in all. It must hold the grant, the pond and its rocks, the
arrival field, the camp and the dead garden. The slice that builds it confirms the bounds with
`bun tools/place-check.ts`. When the freehold comes in chapter 5 the bounds grow, and the board is rebuilt from
its save by world position.

Outside the land nothing changes. The old crops rules still run there, and no creature farm works there.

### 1.2 What a tile reads from the world

The lab's tile has two kinds of field. Sampled fields come from the world and are read again whenever a block,
a placed thing or a crop changes in that column. Owned fields exist only on the board.

| Tile field | Kind | Where it comes from |
|---|---|---|
| `h` | sampled | The y of the column's top solid block. For a dug column, the y of the lowest cell the spade opened, which is where water stands. |
| `surface` | sampled | `ditch` for a column in the machines system's hole list. `spring` for a column whose top is natural water (the pond, a stream). `soil` for tilled soil. `stone` for stone, cobble, stone brick or mossy stone. `grass` for everything else. |
| `cover` | sampled | `roof` when the column is not under open sky: a block, leaves, or a roof panel. `hatch` when a hatch stands there. The sampler writes leaf shade tile by tile, so the lab's rule that a tree also shades its four neighbours is off in the campaign. |
| `part`, `face` | sampled | The placed thing in the column: fence, post, plank bridge, small chest, big chest, lamp (a lamp block or a lit switchable lamp), bee box, oven as `stove`, table, floodgate, water clock, waterwheel, den, job post. `face` is its quarter turns. |
| `plant`, `stage`, `grow`, `sown`, `soil` | owned | Crops and planted things on the land live on the board (1.3). |
| `timer`, `set` | owned | A gate's open time, a hatch's shut time, a clock's beat. |
| `moss`, `dry`, `churnAge`, `brass` | owned | As in the lab. Old brass is seeded from the land's plan. |

A dug column one deep in flat ground is a ditch at ground height, as in the lab. Dig the same column again and it
is a deepened ditch. A stone block set on the ground is a stone tile one higher, and the damp rule still reaches
it, because damp crosses a height difference of 1.

The untouched land is the same sampler run over chunks built with no saved edits
(`buildChunk(seed, cx, cz, null)`, which already holds the region's plan). It is worked out once after a load
and never saved. `earned` asks it exactly as the lab asks its untouched meadow.

### 1.3 Who owns what

| Thing | Owner on the land | What changes in today's code |
|---|---|---|
| Ground shape, stone, roofs, placed things | The world, placeables | Nothing. The board reads them. |
| Water in a dug ditch | The board | The machines system still records each hole the spade digs. It no longer fills holes on the land. The board decides which holes hold water, by reach, height and gates, and writes or removes the water block so the world looks and wades the same. |
| Natural water | The world | Each natural water column is a spring tile, a source. |
| Moss | The board | The view draws it. No block changes. |
| Loose goods | The board | One good per tile, rolling and floating as in the lab. The machines system's loose list and its drop call hand over to the board inside the land. The player picks a good up by walking within 1.1 blocks, which records `got` by hand. |
| Chests | The storage module | The board's goods rule calls storage when a good reaches a chest's mouth (5.3). The old pull of three blocks is removed. |
| Crops | The board | Inside the land the crops system keeps its API and hands sowing, growth and harvest to the board (slice S5). Wheat, carrot and sunroot grow on damp soil in sun. The watering can and rain make soil damp for 180 s. They wet soil only, never stone, so rain cannot grow moss and pass a quest for the player. |
| Thistles, flowers, hedges, reeds | The board | Planted from new items (5.2, S4), or part of the land's plan. |
| Creatures and working people | The board | Each board actor is copied to a game actor with its sprite, so the sprite layer draws it. |
| Wheels, shafts, sprinklers, pushers, clappers, sensors, arms | The machines system | They keep their shaft and power rules. They ask the board for flowing water, and act on it through four calls: add damp tiles, shove, make a sound, cut a crop. |
| Day and night | The game clock | The lab's sun dial is replaced by `isDark(clock.timeOfDay)`. |

### 1.4 Clocks and numbers

The lab's numbers stay as they are for creatures. The campaign changes only these, as a second profile in
`numbers.sim.ts`.

| Number | Lab | Campaign | Why |
|---|---|---|---|
| Crop times (wheat step, stubble, carrot, sunroot) | 4 s a step | Times 50: 200 s of damp, sunlit time a step | Taste call 2's default. Wheat sown at dawn is ripe by dusk. Night stops it, as shade does. |
| A bee's gift to a crop | 2 s | 2 s, not scaled | Keeps the lab's share, about a quarter faster. |
| Carrot and sunroot | planted grown | 4 steps of 300 s, two days of light | As chapter 30 has it. A Burrower smells a carrot from the moment it is sown. |
| Night | the dial | dusk 0.73 to dawn 0.23 of the game day | |
| A farm's hold (1.8) | 180 s | 3 game days | |
| Pips window (1.8) | 180 s | 1 game day | |
| Water reach | 10 | 10, unless the day-one trench test in S2 fails, then the smallest number that passes | The first ditch on the real map is about 10 tiles long. |

Everything else runs in seconds: a tuft every 27 s, a quill at each post, copper every 8 s from a ring.

### 1.5 Cost per frame

Measured: `bun tools/sim.ts scenarios farming-lab` runs 216,000 steps in 0.53 to 0.64 s. That is four runs on
this Mac with a load average of 3.5, every run passing with the same state hash. It comes to about 2.7
microseconds a step on a 192-tile board with up to a dozen creatures.

Estimated, not measured: the land has 32 times the tiles. If every rule's cost grew with tiles, a step would
take about 87 microseconds. The kernel steps 20 times a second, so that is under 2 ms of script in each second
of play, and one step lands in about every third frame. The frame budget is 6 ms. This says nothing yet about a
Chromebook.

The bar for slice S1 is a headless test: the full land with 40 creatures and 200 loose goods runs at least 8,000
steps a second on this Mac, which is 125 microseconds a step. To hold it, the rules that scan every tile each
step (moss, crops, parts, the chest pass) keep lists of the tiles they care about, and a lamp lights its own
five by five square, not a pass over the board. Working the board out again after an edit must take under 1 ms
on the full land with 30 lamps.

The view allocates nothing per frame and reads the board through arrays the farms system reuses.

### 1.6 Far away, asleep, and skipped time

The board never needs the world's chunks to step. It samples a column only when something changes there, and
its tiles are saved, so it runs while the homestead's chunks are unloaded.

| Case | What happens |
|---|---|
| The player is on the land | The board steps with the kernel. The view draws it. |
| The player is far away, in town or in a vault | The board steps the same. Chests fill. A farm that waits on a hand makes its one good and stops. Water blocks the board wants to change in unloaded chunks wait in a list, and are written when `world.isLoaded` says the chunk is back. |
| Sleep, or waiting until dusk | No steps are replayed. Each farm that is hands-free is paid its counted rate for the skipped time, straight into the chest that takes its goods, up to the chest's room. The registry keeps two rates for each farm, goods a minute made in the light and in the dark over the last day, and pays each for its share of the skipped time. A farm that waits on a hand is paid nothing. Crops gain the skipped sunlit seconds in one sum. Creatures carry on from where they stood. |

A skip is one small loop over the farms, so sleep does not freeze the page. The pay is recorded as ordinary
`made` and `got` events, one for each farm and good, so pips hold through the night.

### 1.7 Saving

The farms system saves under `systems.farms`.

| Part | Form | Size, estimated |
|---|---|---|
| Sampled fields | One run-length string for each row | 3 to 6 KB |
| Owned fields | A list of the tiles that differ from blank, by world x and z | about 40 bytes a tile, 16 KB for 400 tiles |
| Goods, actors, clocks | Plain lists | 15 KB with 300 goods and 40 creatures |
| The farm registry | Each farm's origin, good, counts by period | 2 KB |

The untouched land is not saved. The bar for slice S2 is that the save of the scenario with every farm at its
third build is under 60 KB of JSON, and that a save taken in mid-cycle, loaded, gives the same next 600 steps
(the lab's check 24, on the land).

A save from before this work has the old farms record. It loads. The board samples the land as it stands, and
the untouched land still comes from the seed, so a ditch dug before this work counts as the player's. The old
farm flags stay set, so a step the one-fence pen finished stays finished. Farms count for the Heartstone again
once they make goods under the new rules.

### 1.8 Farms, living and pips

This is the registry rule for the lab and the campaign. It replaces the "each of the last three periods" rule
and settles check 23 (section 4).

- A farm is a group of tiles where earned goods were made, joining tiles within 3. Goods that the untouched
  land would have made anyway never count, so the wild stones by the pond are not a farm.
- A period is 60 s. A farm is living once it has made goods in two different periods. It stays living until it
  has made nothing for one hold: 180 s in the lab, 3 game days in the campaign.
- Its pips are read from its best three periods in a row inside the pips window: 180 s in the lab, one game day
  in the campaign. So a pond that works only at night keeps its pips through the day.
- It is hands-free when at least 80 percent of its goods in the last period that had any reached a chest
  without a hand.
- Wheat is read by the day. Its pips come from wheat made in the last game day.

Pips are read against what the reference builds make, not the design's first estimates. Several reference
builds miss 60 percent of the old targets (the Gearling pit's V2 makes 35 against a target of 110). Slice S1 sets
the target table to the measured table and adds a test that each reference build earns exactly its own pips.

| Farm | Good | 1 pip from | 2 pips from | 3 pips from |
|---|---|---|---|---|
| Mossling stones | moss fiber | 3 in 5 min | 8 | 30 |
| Thistle run | quills | 3 | 9 | 47 |
| Bait field | copper | 3 | 12 | 54 |
| Fox hedge | seed packets | 3 | 32 | 63 |
| Gearling pit | gear springs | 2 | 21 | 96 |
| Lamp pond | frog slick | 3 | 9 | 28 |
| Bee boxes | honey | 3 | 25 | 141 |
| Lamp trap | glow dust | 3 | 30 | 59 |
| Rootsnare patch | vine rope | 4 | 7 | 12 |
| Bramble's furrow | tusk tips | 2 | 3 | 5 |
| Wheat field | wheat | 5 a day | 36 a day | 120 a day |

Each number is 60 percent of the measured build, rounded up. Wheat's are set by hand: 5 a day is three sown
tiles, 36 a day is what the Order's pumped field gives, and 120 a day is a terrace that people or arms sow.
Slice S2's campaign scenario measures the wheat row, and only numbers change if it is off.

The kitchen is not a farm in the campaign. Bread feeds people, and the Heartstone already asks that everyone is
fed.

### 1.9 When each creature is on the land

| Creature | Kind | On the land when | Where it comes from |
|---|---|---|---|
| Mossling | wild | From the first day | The pond's edge |
| Thistlehog | calmed | Fight 2 is won | Its thistle patch, a new named place |
| Fox at the hedge | calmed | Fight 3 is won | A den in the dead garden. This is one of the forest foxes, not the companion, who stays a pet. |
| Burrower | wild | A root crop is in the ground | The wood's edge |
| Bee | wild | A bee box has three flowers within 4 | The box |
| Gearling | wild | A wheel turns | The hill |
| Frog, lanternfly | wild | Night, a still end, a lamp | The reeds at the pond |
| Rootsnare | calmed | Fight 8 is won | A roofed bed of dry soil, a new named place |
| Wren and Bramble | person, calmed | Fight 11 is won and Wren's yard stands | The yard |
| Hobb, Dax | people | They live here and have a job | Their rooms |

### 1.10 Give or Take

Two built quest steps and Tansy's rule use it, so it stays, as one hand action. Take on a wild farm gives its
old Take count at once, marked as taken so it earns no pips, and that kind of creature stays off the land for
three days. Only farms of wild creatures can be taken from.

## 2. The quests

### 2.1 What a quest step reads

The farms system turns the board's events into flags. Quest steps stay data and need no new condition type.

| Flag | Meaning |
|---|---|
| `farm.<id>.made` | Count of earned goods of this farm's kind that were made |
| `farm.<id>.got` | Count of those that then reached the bag or a chest. "Made, earned, and got that same good." |
| `farm.<id>.built` | True from the first `got`. The old flag, with a new meaning, so nothing that reads it breaks. |
| `farm.<id>.living`, `farm.<id>.pips` | The best living farm of this kind |
| `farm.seen.<creature>` | The player stood within 6 tiles when it gave, earned or not |
| `farm.living`, `farm.pips`, `farm.handsfree` | Living farms, their pips added up, and how many are hands-free |
| `farm.handsfree.day` | True once one farm has been hands-free for a whole game day |
| `farm.soil.earned` | Count of soil tiles that are damp now and dry on the untouched land |
| `farm.wheel` | A wheel is turning |
| `farm.churned` | Count of tiles Bramble has churned |
| `farm.lamps` | Lamps standing on the land |
| `farm.arm.cut` | Count of crops an arm has cut |
| `crafted.<item>` | The player has made this at a bench. Set by the quests system. |

`<id>` is one of the eleven farm ids the game already has: `field`, `moss`, `quill`, `copper`, `seed`, `spring`,
`pond`, `bee`, `dust`, `rope`, `plough`. A step that asks for a count is done early if the player built the farm
before the step opened, as today.

### 2.2 Quest by quest

Step ids do not change, because saves and the replay tools name them. "Same" means the step and its done-when
stay as they are.

**The built first half**

| Quest | Step | New words on the tracker | Done when |
|---|---|---|---|
| 2 Ground nobody wanted | `ditch` | Same | `farm.soil.earned` at least 1. The special case in the machines system goes. |
| 5 A kitchen for Hobb | `mosslings` | Same | `farm.seen.mossling`. Seeing it still fills the field book page. |
| 5 | `pen` | Make a wet, shaded stone, and pick up the moss a Mossling leaves on it | `farm.moss.got` at least 1 |
| 5 | the rest | Same | Same |
| 7 A bench of your own | `jacket`, `kit` | Same | Same, at the new prices |
| 7 | `posts` | Set a post beside the thistlehog's path between two thistle patches, and pick up a quill | `farm.quill.got` at least 1 |
| 8 Copper in the carrots | `hedge` | Plant a berry hedge on wet ground by the fox's den | `farm.seed.made` at least 1 |
| 8 | `burrower` | Plant a carrot from the fox's seeds and watch it after dark | `farm.seen.burrower` |
| 8 | `bait` | Shut a carrot in with stone so the Burrower circles it, and pick up its copper | `farm.copper.got` at least 3. Three bare carrots pass too. The hint teaches the ring. |
| 8 | `take`, `bind` | Same | Same |
| 9 Gold on the arches | `sow` | Same | Same. The wheat now grows by the board's rules. |
| 10 What the stone remembers | `bees` | Set a bee box within four tiles of three flowers, and pick up a comb | `farm.bee.got` at least 1 |
| 12 Water uphill | `wheel` | Set a waterwheel in running water | `farm.wheel` |
| 12 | `pit` | Lay stone where a Gearling drops or runs into it, and pick up a gear spring | `farm.spring.got` at least 1 |
| 12 | `slick` | Dig a dead-end ditch, stand a lamp at its end, and pick up frog slick after dark | `farm.pond.got` at least 1 |
| 12 | `terrace` | Grow more wheat in a day than a pumped field gives | `farm.field.pips` at least 2 |
| 12 | `take`, `ledger`, `maren` | Same | Same |

Quests 1, 3, 4, 6, 11 and 13 have no farm step and do not change.

**The unbuilt second half**

| Quest | Step | New words on the tracker | Done when |
|---|---|---|---|
| 14 Light that works | `hatch` | Let the Rootsnare sleep in the sun, and pick up the rope it drops when the light goes | `farm.rope.got` at least 1 |
| 14 | `trap` | Stand a lamp where lanternflies pass, and pick up glow dust | `farm.dust.got` at least 1 |
| 14 | `sensors` | Same | `crafted.sensor` and `crafted.switch_lamp` |
| 14 | `ring` | Same | `farm.lamps` at least 6 and `farm.copper.living` |
| 16 A farm that runs itself | `arms` | Same | `farm.arm.cut` at least 1 |
| 16 | `chutes` | Carry your wheat to a chest with no hand on it | The wheat field is hands-free: the farms system sets `step.itself.chutes` |
| 16 | `stand` | Leave one farm alone for a whole day | `farm.handsfree.day` |
| 17 Three roofs | `yard` | Same | Same |
| 17 | new step `furrow`, after `yard` | Set Wren's two posts and let Bramble plough | `farm.churned` at least 12 and `farm.plough.made` at least 1 |
| 18 Three keystones | `tusk` | Same | Same, at the new prices |

Quests 15, 19, 20 and 21 have no farm step and do not change. The Rootworks' machines in quest 18 belong to the
ruins system and stay as they are.

### 2.3 What replaces the moss pen

The step keeps its id, `pen`, and its place in "A kitchen for Hobb". Everything else about it is new.

1. The land's plan gains a lesson stone: a flat stone under a tree, two tiles past the end of the day-one
   trench, dry on the untouched land. It also keeps at least two wild stones beside the pond that are damp and
   shaded, so the `mosslings` step has something to watch.
2. The gold outline marks the two tiles to dig, as the lab's lesson does. It is a hint. Any stone the player
   makes damp and shaded passes: the lesson stone, a slab laid by the ditch under a roof panel, or a drained
   row.
3. The tracker's cue follows the board. No stone is both damp and shaded: "Mosslings want stone that is wet
   and out of the sun." Moss is growing: "Moss is coming. Wait for a Mossling." A tuft lies there: "Pick up
   the tuft."
4. The step is done when the player holds a tuft that a Mossling shed on a stone the untouched land would not
   have given it.
5. After it, one line in the quest log says a collector chest costs 2 moss, so the first farm pays for its own
   better build.

Sol's proof in the browser: a fence by a dry stone does nothing and the step stays open. Two digs finish it,
with the Mossling leaving Seek within 2 s and shedding within 12 s.

### 2.4 What is removed

| Removed | Slice |
|---|---|
| `src/game/farms/sites.sim.ts`, `rules.sim.ts`, `rules.test.ts`, `tinker-expect.json`, `moss-stone.sim.ts`, and the old body of `index.sim.ts` and `farms.test.ts` | S2 |
| `src/game/scenarios/three-farms.sim.ts`, replaced by `farm-campaign.sim.ts`. `farm-roster.sim.ts` is rewritten. | S2 |
| `src/game/quests/moss-pen.sim.ts`, with its "Place 1 Fence" prompt at the pond | S3 |
| `MOSS_PEN_DIRECTIONS` and `MOSS_PEN_READY` in `content/quests.ts`, `FIRST_MOSS_PEN`, `MOSS_PEN_APPROACH` and `MOSS_PEN_ALTERNATES` in `content/region.ts` | S3 |
| The rule, route, rival and choice words of each farm in `content/farms.ts`, rewritten to the new rules. The name "Mossling pen" becomes "Mossling stones" in every written line. | S3 |
| In the machines system: filling holes on the land, the `ground.ditch` special case, the chest's reach of three blocks, loose goods on the land, the wheel's jam timer | S4 |
| `src/game/views/world-moss-pen-guide.view.ts` | S6 |
| The "a living farm" count in the settlement, replaced by pips | S7 |

## 3. The Heartstone and the bench

### 3.1 The Heartstone

The Custodian speaks a recorded line at each level: "Three farms living", "Six farms. Goods walking on their
own." No new clips are made, so the ladder keeps those numbers and adds pips beside them.

| Level | Asks for | Can a player with only first builds reach it when the story needs it? |
|---|---|---|
| 1 | Water in a field (`farm.soil.earned`), and a fire | Yes, quest 2 |
| 2 | A kitchen, three beds, and a living farm | Yes. The Mossling stone, before fight 2. |
| 3 | Three living farms with 4 pips between them, and everyone's needs met | Yes. By the lynx in quest 9 the player has moss, quills, seeds and copper: four first builds, or three with one improved. |
| 4 | A wheel turning, and a wheat field at 2 pips | Yes, with 18 tiles sown by hand each day. A flushed field does it with two pulls. |
| 5 | Three households, six living farms with 12 pips between them, 2 hands-free farms, and 60 hearts | Only with chests. Ten kinds of farm are open by then, so twelve pips need no third build. This level insists on hands-free farms, which is the act's lesson. |
| 6 | The Stag set free | Unchanged |

The design's section 7 asked for 2, 6, 10 and 16 pips. I lowered them so the first builds can carry the story
and the recorded lines stay true. The Order's pump still holds the stone one level down.

A first build keeps its pip only while someone tends it: two goods inside three minutes, at least once every
three game days. A farm with a chest never lapses. That is the pull toward the second build.

### 3.2 Bench prices

The rule from the design holds: a bench step costs about 10 minutes of a first build, which is 10 goods. A
second build pays it in about 4 minutes and a third in about 1. A fitting costs 5.

| Make | Today | New |
|---|---|---|
| Step 2 weapon | 4 copper, 1 shed pelt | 5 copper, 1 shed pelt |
| Step 2 armour | 2 shed pelts, 4 moss fiber | 2 shed pelts, 10 moss fiber |
| Step 3 weapon | 4 gear springs, 2 old brass | 10 gear springs, 2 old brass |
| Step 3 armour | 6 quills, 2 gear springs | 10 quills, 4 gear springs |
| Step 4 weapon | 2 tusk tips, 3 vine rope, 1 heartwood | 3 tusk tips, 6 vine rope, 1 heartwood |
| Step 4 armour | 4 vine rope, 1 heartwood | 10 vine rope, 1 heartwood |
| Quill edge, padded grip, spring hilt, glow cap, slick sheath | 2 or 3 of the good | 5 of the good |
| Honey binding | 1 wax, 1 honey | 3 wax, 3 honey |

Copper is 5, not 10, because a first bait field spends a carrot seed on each copper and the fox brings a
carrot seed about every two minutes. The step 4 weapon asks for two farms' goods, so each is priced at about
six minutes: Bramble's first build makes 2 tusk tips in five minutes, and the Rootsnare's makes 6 ropes.

The bench and the workbench count goods in the bag and in the storehouse's linked chests, so nobody carries
ten of anything by hand.

Parts stay cheap, because a part is how a player reaches the second build.

| New part | Cost | Known from |
|---|---|---|
| Roof panel | 2 planks | The start |
| Plank bridge | 2 planks | The start |
| Stone | Any stone block set on a tile. No new item. | The start |
| Water clock | 6 planks, 2 moss fiber | Quest 7, the bench |
| Floodgate | 4 planks, 2 copper | The first copper |
| Big chest | The storage module's recipe (proposed: 2 collector chests, 4 moss fiber) | Quest 7 |
| Job post | 1 plank | Hobb and Dax arriving |

The town's buyers already take a fixed count a day (10 of each market good, 40 wheat), so farms that run in
seconds cannot flood the market. The ledger's counts stay.

## 4. The two lab failures

### 4.1 Check 23, the Rootsnare under the Cycle dial

The fault is in the registry's rule, not the Rootsnare. "Goods in each of the last three minutes" fails any farm
whose rhythm is the day. The campaign has several: every night farm, wheat, the Rootsnare's first build.

The call is the registry rule of 1.8. A farm is living once it has made goods in two different periods, and
stays living until it has made nothing for one hold, 180 s in the lab. The Rootsnare's longest gap under Cycle
is 120 s, so it holds.

Check 23 is rewritten to match. Each second build registers as one farm at its origin by 200 s. After 30 s it
is not yet a farm. Moving its chest makes no second farm. With the water cut, the farm is gone after one hold,
181 s, not 61 s. The builder removes the `GAPPY` set and its `test.failing`.

### 4.2 Check 18 at 12 s

The fault is that a calm shed lands anywhere in the beat. The next clack then finds the Mossling unrested and
sends it to the pond, so the beat never takes hold.

The call is one small rule: a Mossling that hears a beat sheds on the beat. A calm shed, on settling or after
24 s of rest, happens only if the Mossling has heard no sound for 13 s (`MOSSLING.quiet`, one second more than
the 12 s beat). If it has heard one, it keeps its tuft for the next sound, and sheds at that sound if it has
rested 8 s since its last tuft. The 8 s rest and the 20 s at the pond do not change.

What follows, worked by hand and not yet run:

| Clock | What a Mossling does | Tufts from the row of four in 5 min |
|---|---|---|
| None | Sheds every 27 s | 50, measured |
| 12 s | Settles, waits for the clack, then sheds at every clack | about 90 |
| 6 s | Sheds at one clack, is unrested at the next, runs to the pond, comes back about 36 s after its last tuft | about 33 |
| 24 s | Sheds at every clack | about 50 |

The builder removes the `test.failing` at 12 s. If the 12 s row does not reach 75, they report it. They do not
add a rule or shift numbers to line the phases up.

In the picture this reads well: a Mossling's coat fluffs up as it rests, so on a clocked row the Mosslings sit
round and full until the clack.

## 5. Build slices

### 5.1 The contract

Slices start in parallel against these names. S2's first commit puts the types in `src/game/api.sim.ts`.

**What the farms system offers** (`game.systems.farms`), beside today's `all`, `get` and `setMode`:

| Call | Gives |
|---|---|
| `inside(x, z)` | True when the column is on the land |
| `tile(x, z)` | The lens: water as dry, damp or wet, light as sun, lamp or none, the surface, the flow direction, moss from 0 to 1, the soil state |
| `found()` | Every farm found by counting: origin, good, goods a minute, pips, living, hands-free |
| `creatures()` | Each board creature: kind, position, state, the one thing it lacks, its body meter |
| `goods()` | Each loose good: item, position, and resting, rolling, floating, queued or held |
| `sounds()` | Each sound of the last half second: position and radius |
| `pull(x, z)`, `setBeat(x, z, seconds)`, `shove(x, z, way)` | The hand's actions on a gate, a hatch, a clock, a Gearling |
| `water(x, z)`, `flowing(x, z)` | For the machines system: does this ditch hold water, and does it run |
| `dampen(id, tiles)`, `sound(x, z, radius)`, `cut(x, z)` | For the machines system: a sprinkler's damp tiles, a clapper, an arm |

The same arrays come back on every call until the board changes.

**Events.** `good.made` keeps its shape and gains `earned`. New: `good.got` with the farm, the item, the count
and `by` as hand or chest. The goods system keeps listening to `good.made`.

**Flags.** The table in 2.1.

**The chest port.** The rules reach chests through one small interface that S1 defines in the lab folder:
room, put, take and count for the chest on a tile. The lab's own store is its default. S2 binds it to the
storage module once that is merged, and until then to a store in memory that is saved with the board.

### 5.2 The slices

No two slices write the same file. A slice that needs a type from another adds it by module augmentation in
its own folder and says so in its report. The coordinator owns `src/game/systems.ts` and wires each system in
at merge.

| Slice | Who | Builds | Owns | Starts |
|---|---|---|---|---|
| S1 | Opus | The rules made size-free, the campaign's numbers, both fixes, the registry rule, the skip rule | `src/game/farming-lab/**`, `demos/farming-lab/**` | Now |
| S2 | Opus | The land: the sampler, the farms system, flags and events, the campaign scenario | `src/game/farms/**`, `src/game/api.sim.ts`, `src/game/content/farmland.ts`, `src/game/scenarios/farm-campaign.sim.ts`, `farm-roster.sim.ts`, `three-farms.sim.ts`, `all.sim.ts`, `scenarios.test.ts` | Now. Needs S1's first commit to run at full size. |
| S3 | Opus | Quests and words, the land's plan | `src/game/quests/**`, `src/game/content/quests.ts`, `farms.ts`, `flags.ts`, `almanac.ts`, `region.ts`, `src/game/region/**` | Now |
| S4 | Opus | Parts, recipes, bench prices, the machines hand-over | `src/game/machines/**`, `sprinklers/**`, `placeables/**`, `bench/**`, `crafting/**`, `src/game/content/recipes.ts`, `placeables.ts`, `items.ts`, `ids.ts`, `gear.ts` | Now. The hand-over half needs S2's contract commit. |
| S5 | Opus | Crops on the land | `src/game/crops/**`, `src/game/content/crops.ts`, the `wheat-*` and `nothing-set-down-on-a-crop` scenarios | After S2 |
| S6 | Opus | The plain view: ground states, goods, creatures, rings, the tag, the lens | `src/game/views/world-farmland.view.ts` (new), `world-machines.view.ts`, `ui-farms.view.ts`, `world-crops.view.ts`, `world-goods.view.ts`, `world-moss-pen-guide.view.ts` (deleted), `src/content/quality.ts` | After S2 |
| S7 | Opus | People as workers, the Heartstone on pips | `src/game/settlement/**`, `src/game/people/**`, `src/game/content/people.ts`, the `settlement-*` scenarios | After S2 |
| S8 | Astra | The in-world look of the ground, the water and the parts | `src/features/farmland/**` (new), `src/features/props/builders/farm/**` (new), `src/content/props.ts` | Part models now. The ground and water after S6. |
| S9 | Sol | Creature poses, bubbles and goods icons. The browser checks. The replay tools. | `public/assets/**`, `assets-src/**`, `tools/play-homestead.mjs`, `play-bench-copper.mjs`, `check-farm-guidance.mjs`, `farms-play.mjs`, `settlement-shots.mjs`, `tools/look/moments.mjs`, `docs/bugs/**`, `.artifacts/**`, the `verify-` skills | Sprites now. Checks after each merge. |
| Storage | Opus, already running | Chests, chutes, the storehouse | `src/game/storage/**` | Running |

Merge order: S1's first commit, then S2, then S3 and S4 in either order, then S5, S6 and S7, then S8 and S9's
checks. The game is playable with the new quest 5 once S1 to S4 and S6 are in.

### 5.3 What the campaign needs from the storage module

1. A system can put goods into a chest, not only the player: `put(chest, item, count)` returns how many it
   took, by the chest's size (40 or 400) and its filter.
2. `room(chest, item)`, `count(chest, item)` and `take(chest, item, count)`, for the mouth rule, the skip pay
   and Dax's hauling.
3. Each chest has a block position and a facing. Its mouth is the tile it faces. The small and the big chest
   are placed things whose kinds the sampler can read.
4. Storage never pulls loose goods by distance. A good enters by a mouth, a chute or a hand.
5. A chute tile takes a loose good the board offers it, `offer(x, z, item, count)`, and hands it back to the
   board at its far end, or into a chest.
6. `count(item)` and `spend(item, count)` across the storehouse's linked chests near a bench, so bench and
   workbench prices can be paid from storage.
7. An event when a chest's contents change, for the chest's lid and the tag.
8. Its own save, with chest ids that stay the same across loads.

### 5.4 Each slice's work and its checks

Every slice ends with `bun tools/typecheck.mjs <its folder>` clean, its own tests green, and one
`bun run check` at the end. Checks are headless unless they say Sol.

**S1, the rules.** Two commits, in this order.

1. Size-free, with no rule changed. The grid (width, depth, neighbours, `within`, `cell`, `point`) moves from
   module constants onto the run. Night comes from a function on the run. Crop times are multiplied by a
   number on the run, 1 in the lab. Chests are reached through the chest port, with the lab's own store as the
   default. Scratch arrays are sized by the run. The rules that scan every tile keep tile lists.
   - `bun tools/sim.ts scenarios farming-lab` prints the same table and the same state hash, `1b72fca7`.
   - Every lab test passes untouched. The lab page still builds.
   - A 128 by 48 board with 40 creatures and 200 goods runs at least 8,000 steps a second. Working the board
     out again with 30 lamps takes under 1 ms.
2. The rule changes: the Mossling's quiet rule (4.2), the registry rule with earned goods only (1.8, 4.1), the
   measured target table, the campaign number profile (1.4), and `skip(run, lightSeconds, darkSeconds)` (1.6).
   - Checks 18 and 23 pass with no `test.failing` left for them.
   - Check 5's ratios still hold for all twelve farms.
   - Each reference build earns exactly its own pips under the standard hand.
   - A skip of 300 s on the Mossling row's third build pays within 20 percent of stepping 300 s. On its first
     build it pays nothing.
   - If counting earned goods only breaks a lab test, the builder keeps it as a campaign switch and reports it.

**S2, the land.** Depends on S1's first commit.

- The sampler turns a `World` and the placed things into tiles, and reads a column again on `block.placed`,
  `block.broken`, `placeable.placed`, a removal, and `tree.felled`. Tests build small worlds headless.
- The farms system steps the board, copies creatures to game actors, forwards events to `good.made`,
  `good.got`, `creature.gave` and the flags of 2.1, keeps `FarmView` for each of the eleven ids, spawns each
  creature by the table in 1.9, picks goods up when the player walks over them, and writes ditch water back to
  the world.
- Checks, on a test homestead cut from the real seed:
  - One fence beside a dry stone: no goods in 5 minutes, and `farm.moss.got` stays 0.
  - Two digs to the lesson stone: the Mossling leaves Seek within 2 s, sheds within 12 s, and walking over
    the tuft sets `farm.moss.got` to 1.
  - The day-one trench, dug as the replay digs it, sets `farm.soil.earned`.
  - On the untouched land a Mossling sheds on a wild pond stone within 60 s, unearned, and no farm is found.
  - Three designs pass the `pen` step: the lesson stone, a slab with a roof panel, a drained row.
  - Save in mid-cycle, load, and the next 600 steps match. The save of every farm at its third build is under
    60 KB.
  - With the land's chunks unloaded, 5 minutes of steps fill the chest as they do loaded. Loading the chunks
    again leaves every ditch's water block where the board has water.
  - `bun tools/sim.ts scenarios farm-campaign` builds each farm's three builds on the land by the calls a
    player's tools make, and prints goods and pips for each. Each second build beats the first by 1.5 times and
    each third build beats the second by 1.5 times.

**S3, quests and words.** No dependency: it tests against a fake that sets the flags.

- The steps of 2.2, the cue of 2.3 as a directions function that reads `farms.tile` and `farms.goods`, the
  `crafted.<item>` flags, the farm panel's words, and the field book facts where the rules changed.
- The land's plan: the lesson stone, two wild moss stones at the pond, the thistle patch, the fox's den, the
  reeds, the Rootsnare's bed, and the three places wild creatures come from.
- Checks: the quest tests pass with every changed step finished by its flag and by nothing else.
  `quests.skipTo` still walks the whole act. `bun tools/place-check.ts` is clean. No written line says
  "Mossling pen". No spoken line in `dialogue.ts` or `cast.ts` changes, so `bun --env-file=.env.local
  tools/voice.ts --dry` lists nothing to make.

**S4, parts and prices.**

- New placed things and items: roof panel, plank bridge, floodgate, water clock, job post, a thistle cutting
  and flower seeds (each picked from a grown plant by hand). Their recipes and the prices of 3.2.
- E on a floodgate or hatch pulls it. E on a water clock steps its beat through 6, 12 and 24 s. The spade digs
  the bed of a wet ditch on the land, which deepens it.
- The machines hand-over of 1.3 and 2.4. A wheel turns where `farms.flowing` says so. A working sprinkler
  calls `farms.dampen`. A pusher, a clapper and an arm call `shove`, `sound` and `cut`.
- Checks: the machines and bench tests pass on the new rules. A scenario shows a player can hold one stone
  block by quest 5 and four by quest 8 with the tools they own then. Outside the land a dug hole still fills as
  it does today. Each bench make costs what 3.2 says.

**S5, crops on the land.** Depends on S2.

- Inside the land, `crops.plant`, `harvest`, `at`, `all`, `soil`, `cut`, `pull` and `wet` read and write the
  board. Outside, the old rules run. A hand harvest and a flush both leave stubble.
- Checks: wheat sown at dawn on damp, sunlit soil is ripe by dusk and gives 2. Under a roof it does not grow.
  A gate pulled on ripe wheat sends it to the chest, and on growing wheat sends none. Stubble gives 1, churned
  soil 1 more. The crop tests for ground outside the land pass untouched. `WHEAT_SHORT` still holds its
  never-stuck rule.

**S6, the plain view.** Depends on S2. Flat and readable first, so the game can be played tonight. S8 makes it
good.

- Damp soil, moss, churned soil and stubble as ground decals. Goods as their icons, tumbling or bobbing.
  Creatures by their sprites with one bubble picture. A ring for each sound. A lamp's pool. The rate tag with
  the good's picture, one number and pips. The lens on a held key.
- Every value comes from `src/content/quality.ts`. It allocates nothing per frame.
- Checks: at low the view adds at most 10 draw calls and 15,000 triangles with every farm at its third build,
  and at high 20 and 40,000, from `window.__game.costs()` (Sol).

**S7, people and the Heartstone.** Depends on S2.

- The ladder of 3.1 in `ladder.sim.ts`, with the `asks` words updated and the `says` lines untouched.
- Dax's yard job hauls between two chests the player marks with job posts, 4 a trip, on the board's paths.
  Sow and tend as the lab has them. Hobb bakes from the pantry chest, which is the chest beside the oven. A fed
  person works at full speed. Wren and Bramble when fight 11 is won.
- Checks: the settlement tests pass on the new ladder. Moving Dax's field chest from 8 tiles to 2 raises bread
  by 1.5 times (the lab's check 20, on the land). Each level's row in 3.1 is a test.

**S8, Astra, the in-world look.** The brief is the design's section 6.

- Parts, each with its states, as code builders: roof panel (thatch on four thin posts, faded to a third while
  something stands under it), plank bridge, floodgate shut and open, water clock filling and tipping, hatch
  open and shut, big chest with its lid by fullness, den, job post.
- The ground and the water, as a feature in `src/features/farmland`: the damp stain that spreads a third of a
  tile, moss that creeps in from the water's side over 3 s, flowing streaks and still lilies, foam at a drop,
  the thinning end of reach, a furrow awash.
- Budget: inside S6's numbers. Astra reports what each state costs.

**S9, Sol.** Sprites first: the seven poses each creature lacks, the bubble pictures, the three body meters,
the goods icons, all listed in the manifest. Then, in Chrome, after the merges:

1. A new game to the end of quest 5 by real input. A film and pictures of the two digs, the moss, the Mossling
   and the tuft.
2. One fence by a dry stone does nothing.
3. From one screenshot with no lens, at high and at low, name the state of 10 marked tiles and 5 creatures,
   and get at least 14 of 15.
4. S6's budget numbers.
5. Save and Continue in mid-cycle: goods and creatures are where they were.
6. Walk to Hollowmere and back. The chest has grown, and no ditch has lost its water.
7. Sleep with a hands-free farm. The chest gains, and no frame takes over 100 ms.
8. The replay tools for the homestead, the bench and the copper quest, updated and earned again from a fresh
   Begin. `bun run verify --full` once at the end.
9. The six approved scenes with `bun tools/shots.mjs all --check`. A scene that shows the homestead and
   changed goes to the coordinator with both pictures.

## 6. Ask-him list

Each has a default, and the build goes ahead on it.

| # | The call | Default | The other way |
|---|---|---|---|
| 1 | Scaring a creature to make it shed | Yes, with a price | Sounds only drive creatures off |
| 2 | How fast farms run | Creature farms in seconds, crops on the day clock | Everything on the day clock |
| 3 | Numbers on screen | Pictures in the world, one number and pips on the tag | Pictures only |
| 4 | Does an untended first build stop counting? | Yes, after three game days with no goods | A farm counts for good once it has worked |
| 5 | The Heartstone's numbers | One farm, then three farms and 4 pips, then wheat at 2 pips, then six farms, 12 pips and 2 hands-free. They keep the Custodian's recorded lines true. | The design's harder 2, 6, 10 and 16 pips, with the lines re-recorded |
| 6 | Give or Take | Kept, as one hand action on wild farms | Dropped, and the two choice steps rewritten |
| 7 | How dear the bench is | A step is 10 goods, about 10 minutes at a first build | 5 goods, or 20 |
| 8 | Which fox works the hedge | A calmed forest fox from fight 3. Your companion stays at your side. | Your companion, who goes to the hedge when you are home |
| 9 | Crops off your land | The old rules still work there | Crops grow only on your land |

## 7. What I am least sure of

- **The crops hand-over (S5).** It is the widest seam. The crops system keeps its API while its rules on the
  land change under it, and the queen's-seed quest in the accepted first half grows wheat through it. If it
  slips, the game still plays with S1 to S4 and S6: creature farms on the new rules, wheat on the old.
- **Speed at the land's size.** 87 microseconds a step is arithmetic from a board 32 times smaller. S1's test
  is the first real number, and nothing here says how a Chromebook does.
- **The real map.** The day-one trench is about as long as water reaches, and I have not checked that the
  pond's wild stones are damp and shaded by the new rule. S2's and S3's tests settle both.
- **The lapse.** A first build that stops counting after three days may feel like a chore on a long vault
  trip. Call 4 is the switch.
- **Wheat's pips.** The day numbers are set by hand. Level 4 on a hand-sown field is 18 tiles a day, which may
  be too much or too little.
- **The 12 s beat.** The table in 4.2 is worked by hand.
- **The untouched land.** It rests on `buildChunk` with no edits giving back the pond, the rocks and the
  arrival field. The terrain code reads the region's plan, so it should. S2's wild-stone test is the proof.
- **The skip pay.** It is a formula, not the rules. A farm that fills its chest in the night, or one whose
  rate was counted on a bad day, will be paid a little wrong. It never pays a farm that waits on a hand.
