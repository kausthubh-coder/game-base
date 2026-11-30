# Farming design

Written 2026-11-29 for the round's workstream F1. Opus builds the new Farming Lab from this (F3), Astra builds
its look, Sol tests it. It replaces the rules in `docs/farming-lab.md` and the shape checks in
`src/game/farms/sites.sim.ts`. It follows `docs/round-nov29/his-farming-plan.md`. Section 10 lists where it
departs from handbook chapter 30.

## 1. The summary

**The one idea.** No part makes goods. Only a creature or a crop makes goods, and only while the tile it is on
gives it what it needs. Every part you place changes the ground, blocks a path, or moves a thing. So one fence
makes nothing. It only stops a creature walking through.

**What you do.** You change the ground and a creature answers.

1. You dig two tiles of ditch to a rock under a tree.
2. The rock goes dark and wet. Moss creeps over it.
3. A Mossling walks over, sits down, and sheds a tuft.

You placed no "farm". You made a wet, shaded stone, and that is what a Mossling wants.

**Why you keep building.** A creature will not give again while its last good still lies there. This one rule
holds for every farm. So the first build always works, and it always waits on your hands. The second build
clears the spot without you. The tuft rolls off a ledge into a deeper ditch and floats to a chest. The third
build runs many creatures at once, faster, with nobody there.

**What the builds look like.**

| | Who clears the spot | What you see | Moss in five minutes, if you come by once a minute |
|---|---|---|---|
| First build | You | One Mossling, waiting beside its tuft | about 5 |
| Better build | Water | Tufts float down the ditch to a chest | about 12 |
| Engineered build | Water, with four creatures | A roofed row of stones, a stream of tufts, a full chest | about 50 |

**What makes it engineering.** Six choices, all visible on the ground.

- Where the water goes. Water runs level or down, never up, and only 10 tiles from its source.
- What gets sun and what gets shade. One roof helps a Mossling and stops wheat.
- Where a good lands, and what carries it away.
- What a creature can smell, hear and see. A lamp pulls flies and turns Burrowers back.
- When things happen. A floodgate opened on ripe wheat harvests the row. Opened early, it wastes the row.
- How far your people walk. Dax carries four at a time, so a short path makes more bread.

**The farms meet.** A water clock that tips every 12 seconds makes a loud clack. The clack makes a rested
Mossling shed at once. The same clack sends the Thistlehog running past its posts, and sends the bees home.
One part, three farms, and you choose where it stands.

**The whole act.** All eleven farms and the kitchen run on these same rules. Each has a first build of at most
two strokes, a better one, an engineered one, and a link to another farm. Quests stop looking at shapes. They
ask whether a creature answered something you changed, and whether the good reached you.

**What I need from you.** Three taste calls, in section 9: whether scaring a creature to make it shed is fine,
how fast farms run in the real game, and how much the game says in numbers.

## 2. The fun

### The decisions

| Decision | The rule behind it | How it goes wrong, visibly |
|---|---|---|
| Route the water | Level or down, only in a ditch, 10 tiles of reach, a drop restarts the reach | The stream thins and stops short. A deepened ditch can never feed higher ground again. |
| Choose sun or shade | Each tile has sun, lamp light or no light | Wheat under the Mossling's roof stays a seedling. |
| Clear the spot | One good per spot on land. Goods roll to lower ground and float downstream. | A creature stands beside its last good and waits. |
| Pull and turn creatures | Each creature has one pull and one fear, each with a radius | Flies go to the wrong lamp. A Burrower surfaces at the neighbour's dark carrots. |
| Time it | Gates, the water clock and hatches act on a beat | A flush on unripe wheat makes nothing. A clack on an unrested Mossling sends it to the pond. |
| Shorten the walk | People carry goods at walking speed | Dax spends the day crossing the yard. |

### Why an engineered farm is visibly better

A player, or Kausthubh watching over a shoulder, can tell the three builds apart with no numbers.

- **Hands.** In the first build the player picks up every good. In the third nobody touches anything.
- **Count.** One creature at work, then four.
- **Motion.** Goods sit still, then goods stream down the water to one chest.
- **The pile.** The chest shows how full it is. The rate tag over the farm shows one, two or three pips.

### Why one fence can no longer be a farm

Three rules close that hole for every farm.

1. Goods come only from a producer whose need is met on its tile at that moment.
2. A part never changes a rate by standing near something. It changes a tile state, blocks a path or moves a thing.
3. Every producer has a limit that packing cannot beat: spacing, distance rolled, nectar, a finite number of flies.

## 3. The rules

All times are lab seconds. The lab runs the kernel's 20 steps a second. Every constant in this section goes
in one file, `src/game/farming-lab/numbers.sim.ts`, and tuning changes only that file.

### 3.1 The board

The lab board is 16 by 12 tiles. Neighbours are the four sides unless a rule says "the eight around".

**What a tile stores**

| Field | Values |
|---|---|
| height | -2 to +3 |
| surface | grass, soil, stone, ditch |
| soil state | plain, churned, stubble |
| cover | none, tree, roof, hatch open, hatch closed |
| fixture | none, or one part |
| plant | none, or one crop or planted thing |

**What the board works out from that**, again after every edit, gate move or hatch move:

| State | Rule | Number |
|---|---|---|
| Water | A spring tile is water. Water spreads to a neighbouring ditch tile at the same height or lower. It never enters a higher tile and never leaves a ditch. A closed floodgate stops it. | Reach is 10 tiles on the level, counted from the spring or from the last drop |
| Flowing or still | A water tile with a water neighbour that is lower, or level and farther from the spring, flows toward it. Otherwise it is still. | Float speed 2.5 tiles a second |
| Damp | A tile is damp when a neighbour holds water and their heights differ by at most 1. | No timer. Cut the water and it is dry. |
| Light | Sun is open sky by day. Lamp light is anywhere within 2 tiles of a lit lamp, day or night. Every other tile has no light. Shade by day and darkness at night are that same state. | Lamp radius 2 |
| Cover | A tree shades its own tile and its four neighbours. A roof or a closed hatch shades its own tile. | |
| Moss | Stone that is damp with no light grows moss. | Grows in 3 s, gone 2 s after it dries or is lit |
| Awash | A sown furrow that fills with water. See wheat. | |

Two words used below. A **furrow** is a dry ditch tile with a crop sown in it. A **deepened** ditch is a ditch
tile one or two lower than the ground beside it.

**The sun dial.** The lab has Day, Night and Cycle. Cycle is 120 s of day and 60 s of night. Checks run on
Day unless they say otherwise.

**Sound and smell** are not tile states. A sound is an event with a radius, and every creature inside it hears
it once. A smell is a radius round a plant, and it passes through fences and stone.

| Sound | Radius |
|---|---|
| Water clock tips | 3 |
| Gearling strikes stone | 2 |
| Clapper | 4 |

### 3.2 Goods

1. A good appears on the tile where its producer stands. A flier's good lands on the tile in front of the
   lamp or box it is at. A den's good lands at the den mouth.
2. **One good per spot.** A land tile holds one loose good. A producer does not give while a good lies on the
   spot where its next one would land.
3. **Goods roll.** After 0.5 s at rest, a good moves to its lowest neighbour that is strictly lower, at one tile
   every 0.3 s. Fences do not stop goods. A higher tile or a part does.
4. **Goods float.** On flowing water a good moves downstream. On still water it stays and can be picked up from
   the bank. Goods on water queue: a stopped good holds back the ones behind it, all the way up the ditch.
5. **A collector chest has a mouth**, the tile it faces. It takes a good that floats through or comes to rest
   on that tile. It has no radius. It holds 40. Full, it takes nothing and the queue shows.
6. **A stroke** is one use of one tool, dragged over at most 4 tiles in a line. A pickup stroke takes every
   loose good on those tiles. A hand harvest stroke puts the crop straight in the bag.

### 3.3 How creatures move

| Rule | Number |
|---|---|
| A walker climbs 1 and steps down 1. It will not walk off a higher drop. | |
| A creature that is rolling, bolting or shoved falls any height. | |
| A fence stops every walker. Fliers pass over everything. | |
| Mosslings, foxes and Burrowers will not enter water. The Thistlehog, Bramble and people wade at half speed. | |
| Flowing water carries a Gearling downstream to the first still tile, where it climbs out. | |
| A plank bridge lets walkers cross a ditch. Water and goods pass under it. | |
| Speeds, in tiles a second | Mossling 1.5. Thistlehog 2, and 6 at a bolt. Burrower 2. Fox 3. Gearling 3. Bees and flies 4. Wren and Bramble 2. People 2.5. |

Every creature runs the same loop, with its numbers as data: **seek** what it wants, **go** there, **settle**,
**give**, **rest**. Two more states cut in: **startled** and **blocked**. The lab shows the current state on the
creature, and the lens names the one need that is not met.

### 3.4 The producers

Each row is need, then behaviour, then output, then what disrupts it, then the limit that stops packing.

| Producer | Needs | Does | Gives | Disrupted by | Limit |
|---|---|---|---|---|---|
| **Wheat** (crop) | Damp soil and sun | Grows 3 steps of 4 s. Ripe wheat stays ripe. Cut or washed, it leaves stubble, which grows back in 16 s. | 2 a tile when sown. 1 from stubble. 1 more on churned soil. | No growth while dry, without sun, or awash. A flush washes out ripe wheat as goods and washes away seedlings in their first step. | Needs sun, so it cannot share a roof |
| **Mossling** (wild) | A moss stone it can walk to, with no good on it and no other Mossling on the eight tiles around | Walks to the nearest free moss stone, settles 3 s, sheds, rests 24 s, sheds again | 1 moss fiber | If the stone dries or is lit, it stands and seeks again. At a sound, a Mossling that has rested 8 s sheds at once and starts its rest again. One that has not runs to the pond for 20 s. | One per stone, stones not touching, 6 in a meadow, one arrives every 10 s while a stone is free |
| **Thistlehog** (calmed beast) | Thistles to graze, within 8 | Walks to the nearest grown thistle and eats it in 2 s. That grows 3 loose quills, up to 6. Passing within 1 of a post, it stops 1.5 s and scratches. | 1 quill at the foot of the post | At a sound it bolts straight away from it, up to 10 tiles or until stopped, and sheds 1 quill at every post it brushes without stopping. Then it stands winded for 4 s. | Quills come only from thistles eaten. A thistle grows back in 10 s. One quill per post per pass. |
| **Burrower** (wild) | The smell of a root crop within 6, and a soft tile with no light to come up on | Tunnels under soil and grass, shown as a moving ridge. Comes up at the root, eats it, leaves churned soil. If stone shuts the root in on all four sides, it works round the ring instead, coming up every 8 s on the next soft, unlit tile two steps from the root. | 1 copper where it comes up | Light on the tile. Stone, water and ditches block its tunnel. A sound within 3 sends it down for 5 s. | One Burrower per root. Roots closer than 5 tiles share one. 3 in a meadow. |
| **Fox** (calmed beast) | Ripe berries on a hedge within 8 of its den. A hedge needs damp soil and sun. | Walks to the nearest ripe hedge, eats 2 s, walks home, digs 2 s | 1 seed packet at the den mouth, carrot and sunroot in turn | At a sound within 3 it hides in the den for 6 s. Fences stop it. | A hedge fruits again in 10 s. One fox per den. |
| **Gearling** (wild) | The sound of a turning waterwheel within 12 | Rolls in straight lines toward the wheel, and climbs 1 like a walker. Turns at a fence or wall. Arrives wound. Rolling 6 tiles winds it again. | 1 gear spring when a wound Gearling drops 1 or more onto stone, or runs into a stone face after 3 tiles in a straight line. A stone face is a stone tile higher than the one it is on. The strike is a sound. | If it reaches the wheel it jams it. The wheel stops, the pull stops, and it sits there until it is shoved or carried off. | One spring per winding, so a short loop makes nothing. 3 in a meadow, one every 15 s while a wheel turns. |
| **Frog** (wild) | A still end: the last tile of a ditch, where the water has nowhere to go | Arrives within 5 s. Sits on the bank tile beside the still end, the one nearest a lamp. Snaps any lanternfly that passes within 2. | 1 frog slick on its own tile, 2 s after eating | Its end starts to flow. By day no flies fly. | One frog per still end. Ends closer than 2 tiles share one. 5 s between flies. |
| **Lanternfly** (wild) | Night, and a lit lamp within 8 | One leaves the reeds every 6 s, up to 4 in the air. Flies to the nearest lamp, circles 4 s, then goes on to the nearest lamp it has not visited within 5. With no lamp left it goes home. | 1 glow dust under each lamp it circles, 2 for each fly | Eaten by a frog on the way. A lamp that goes dark sends it on at once. | The supply of flies is fixed. More lamps share them. |
| **Bee** (wild) | A bee box with 3 or more flowers within 4. Thistles in flower count. | 2 bees a box fly box, flower, box. Every third load fills a comb. A crop or hedge beside a flower they visit gains 2 s of growth. | 1 honey and 1 wax on the tile in front of the box | Night. At a sound within 3 they stay in the box for 4 s. | A flower refills in 8 s. Boxes within 3 of each other share flowers. |
| **Rootsnare** (calmed beast) | Sun, to sleep | Asleep, it grows a length of vine onto a free neighbour tile every 5 s on damp soil, every 10 s on dry. When the light goes it wakes and lets go of every length. | 1 vine rope where each length lay | Awake, it grabs any loose good within 1 and holds it until it sleeps again. | 3 lengths, then it stops until it has woken once |
| **Bramble** (calmed beast) | Wren walking her route | Follows one tile behind Wren. Every soft tile he crosses becomes churned soil. He knocks ripe wheat out as goods. He eats root crops. Fresh ground wears his tusks: 1 for each tile that was grass or stubble. | 1 tusk tip at the foot of a post he passes once his wear reaches 8. Old brass, once, on a tile that has some buried. | Fences and deep water. No sound moves him. | Tips come only from fresh ground. Empty churned soil grasses over in 150 s. |
| **Hobb** (person) | A stove, and wheat in the pantry chest beside it | Bakes 2 wheat into 1 bread in 2 s | Bread on the kitchen table, which has 4 spots | No wheat. A full table. | One cook per stove |

In the lab a carrot, thistle, flower or hedge is planted full grown. Flowers and hedges need damp soil and sun
to stay in flower and fruit. Thistles and carrots need nothing more.

### 3.5 Parts

A part does one job. Parts the game already has keep their recipe from `src/game/content/recipes.ts`. The
five new parts have a proposed cost.

**By hand, from the first day**

| Part | Its one job | Cost | First used |
|---|---|---|---|
| Spade: dig | Turns a tile into ditch | The spade | Quest 2 |
| Spade: deepen, mound | Lowers or raises a tile by 1 | The spade | Quest 2 |
| Sow, plant | Puts a crop, thistle, flower, hedge or carrot on soil. In a dry ditch it makes a furrow. | The seed | Quest 2 |
| Stone slab (new) | Makes a tile stone | 1 stone, picked up loose | Quest 5 |
| Roof panel (new) | Shades one tile | 2 planks | Quest 5 |
| Fence | Stops walkers | Existing recipe | Quest 5 |
| Post | A creature scratches on it. Wren walks between two of hers. | Existing recipe | Quest 7 |
| Plank bridge (new) | Walkers cross a ditch | 2 planks | Quest 5 |
| Lamp | Lights 2 tiles round it | Existing recipe | Quest 5 |
| Bee box | Home for 2 bees | Existing recipe | Quest 10 |
| Stove, table | Where Hobb bakes, and where bread waits | Existing | Quest 5 |

**Parts that move goods or act on a beat**

| Part | Its one job | Cost | Opens with |
|---|---|---|---|
| Collector chest | Takes goods at its mouth | Chest, 2 moss fiber | Your first moss |
| Water clock (new) | Stands in flowing water. Tips every 6, 12 or 24 s, set by a click. Each tip makes a sound, and knocks every gate, hatch or lever beside it. | 6 planks, 2 moss fiber | The bench, quest 7 |
| Floodgate (new) | A gate in a ditch. Closed, it stops water. Pulled by hand or knocked, it opens for 3 s and shuts itself. On a lever it stays as set. | 4 planks, 2 copper | Your first copper, quest 8 |
| Hatch | A roof panel that opens. Pulled or knocked, it shuts for 3 s. On a lever it stays as set. Hatches that touch move together. | Existing recipe | Quest 8 |
| Waterwheel | Turns in flowing water. Makes 4 power, 6 below a drop. Its sound calls Gearlings. | Existing recipe | The Pump House |
| Gear shaft, lever | Carry power. Switch everything on the shaft. | Existing | The Pump House |
| Sprinkler | Makes the eight tiles round it damp, uphill too. 1 power. | Existing | The Pump House, your first slick |
| Pusher | Shoves the creature or good in front of it one tile. 1 power. | Existing | Your first springs |
| Clapper | A sound of radius 4, by hand or once a turn on a shaft | Existing | Your first springs |
| Sensor | Switches its shaft when it sees a creature, a good, a ripe crop, dry soil, light, dark, or room in the chest | Existing | The Lamp Gallery, your first dust |
| Switch lamp | A lamp a lever or sensor turns on and off | Existing | The Lamp Gallery |
| Chute | Carries goods along itself with no water, downhill, or uphill for 1 power | Existing | Your first rope |
| Harvester arm | Cuts the ripe crop in front of it and sows again. 2 power. | Existing | The Seed Vault |

Short of power still means slower, never stopped. The first pass of the lab needs every part down to the
waterwheel. Shafts, sprinklers, pushers, clappers, sensors, switch lamps, chutes and arms are the second pass.
No reference build in section 4 needs a second-pass part, except where a row says so.

### 3.6 People as workers

A person works where the player puts their job post, and does one job at a time. They walk real paths at 2.5
tiles a second, wade at half that, and carry goods where you can see them.

| Job | Who, in act 1 | What they do | Number |
|---|---|---|---|
| Cook | Hobb | Bakes at the stove from the pantry chest | 2 s a loaf |
| Haul | Dax | Carries goods from the chest at one post to the chest at another | 4 a trip |
| Sow | Dax, later Gus | Sows every bare or stubble tile that is damp, within 4 of the post. Never sows a furrow whose gate is open. | 1 s a tile |
| Tend | Dax | Stands at a gate or lever within 4. Pulls it when 3 or more ripe crops stand below it. | Once every 10 s at most |
| Walk a beast | Wren | Walks between her two posts with Bramble behind. She walks over stubble. She stops at a sown crop that is still growing and turns back. | 2 tiles a second |

A person who ate today works at full speed. One who did not works at half speed and walks bent. In the lab a
day's meal lasts 120 s.

## 4. The twelve builds

Each farm has a lesson meadow that starts unbuilt, with its first build two strokes away. V1, V2 and V3 are
reference builds the lab can load. The standard hand comes by once a minute. It gets up to 4 strokes a visit
for V1, up to 2 for V2, and none for V3.

### 4.1 Mossling stones

The meadow starts with a spring, a working wheat ditch, and a dry stone under a tree two tiles past the ditch's end.

```
S spring   = ditch at ground level   v ditch one lower   # stone   r roofed stone   b bridge   C chest

V1                    V2                      V3
. . . . . .           . . . . . . .           S = = b = = = = =
. . . # . .           . . . # . . .           . r . r . r . r v
S = = + + .           S = = v v v C           C v v v v v v v v
+ the two tiles you dig, beside the stone under the tree
```

| | You build | Why it is better |
|---|---|---|
| V1 | Dig the two missing ditch tiles. | Water reaches the stone. Moss grows. A Mossling settles and sheds. Its tuft blocks the stone until you take it. |
| V2 | Deepen the ditch beside the stone. Put a chest at its end. | The tuft rolls off the stone into the lower water and floats to the chest. The Mossling never waits. |
| V3 | A level feeder ditch, a row of four roofed stones with a gap between each, a deepened drain on the far side, one chest. A bridge lets Mosslings in. | Four Mosslings, one chest, no hands. The gaps are the puzzle, because stones that touch share one Mossling. |

**Synergy.** A water clock in the feeder, set to 12 s, makes every rested Mossling shed on the beat, about twice
as often. Set to 6 s it catches them unrested and empties the row.

### 4.2 Wheat field

The meadow is a hillside. The spring is one step up.

```
height +1   S = G f f f f f f f f .     upper ditch, gate G, then a sown furrow f
height  0   . = = = = = = = = = = C     lower ditch: it wets the furrow from below and carries the wheat
```

| | You build | Why it is better |
|---|---|---|
| V1 | Dig a branch ditch. Sow four tiles on its bank. | Damp soil in sun grows wheat. You cut and sow every tile yourself. |
| V2 | Sow two furrows of eight, one on each side of the lower ditch and one step above it. Put a floodgate at each head. Pull the gates when the wheat is ripe. | Two pulls harvest sixteen tiles into the chest. Stubble grows back by itself, one wheat a tile. |
| V3 | A water clock at 12 s stands in the upper ditch between the two gates and knocks both. Dax sows the stubble. A row of flowers and a bee box on the bank. | Sown wheat gives two, bees bring it on sooner, and nobody pulls anything. At 6 s the flush washes Dax's seedlings away. |

**Synergy.** A Burrower or Bramble churns the furrow, and churned soil gives one more wheat a tile.

### 4.3 Thistle run

The meadow starts with a calmed Thistlehog and one patch of thistles.

| | You build | Why it is better |
|---|---|---|
| V1 | Plant a second thistle patch six tiles away. Set a post beside the path between them. | The hog eats, walks, scratches, and leaves a quill. A post with no thistles beyond it gets nothing. |
| V2 | Three posts along the path, with a thistle patch at each end. | Each thistle grows three quills and now there are three posts to leave them at. |
| V3 | A straight lane of fences, six posts along it, thistles at both ends, a water clock at one end, a deepened ditch along the low side with a chest. | The clack sends the hog down the lane at a run. It sheds at every post without stopping, and the quills roll into the water. |

**Synergy.** Run the lane across a strip of ripe wheat and the bolting hog threshes it. The same clack that
drives the hog makes Mosslings shed.

### 4.4 Bait field

The meadow starts with one Burrower in the wood's edge, a carrot seed, and a few rival wild roots.

| | You build | Why it is better |
|---|---|---|
| V1 | Plant a carrot. Lay a roof panel over it. | The Burrower finds a root under dark soil, tunnels in, eats it and leaves copper. Each copper costs you a carrot. |
| V2 | Shut the carrot in with four stone slabs, and roof the tiles round the ring. | It smells a root it cannot reach, so it circles the ring for good, one copper every 8 s. |
| V3 | Three ringed carrots, 5 tiles apart. Round each, pave or light every tile but one, and put that one on a ledge over a ditch. | Each Burrower comes up at one known tile and the copper rolls to the chest. Under its roofs it runs by day and by night. |

**Synergy.** The tile where a Burrower comes up is churned soil. Aim that tile at a wheat furrow.

### 4.5 Fox hedge

The meadow starts with a calmed fox and its den, a hollow log.

| | You build | Why it is better |
|---|---|---|
| V1 | Branch the ditch past the den. Plant a hedge on the wet bank. | The fox eats the berries and digs up a seed packet at the den. It will not dig again until you take it. |
| V2 | Three hedges within 2 tiles of the den. Run a deepened ditch past the den mouth, with a chest downstream. | A hedge is always ripe, the walk is short, and the packet clears itself. |
| V3 | A second den 4 tiles off, sharing a ring of hedges with flowers between them and a bee box. | Two foxes. Bees bring each hedge back about a fifth sooner. |

**Synergy.** The fox's carrot seeds bait the Burrowers, and its sunroot goes to the kitchen.

### 4.6 Gearling pit

The meadow is a slope with a stream at the bottom. Gearlings come from the hill.

| | You build | Why it is better |
|---|---|---|
| V1 | Set a waterwheel in the stream. Lay a stone slab at the foot of the step on the Gearling's way down. | It rolls for the wheel, drops onto stone, and a spring jumps out. Then it reaches the wheel and jams it, and you shove it off. |
| V2 | Fences that turn it so its path crosses the stream below the wheel. | The stream carries it away before it can jam the wheel. It climbs out downstream and rolls back. Each lap is one spring. |
| V3 | A lap with three strikes, each 6 rolled tiles after the last: two stone walls at the end of straights and one drop. Every strike tile sits over the stream. One chest. | Three springs a lap from each of three Gearlings, all in one chest. A shorter lap makes fewer, because they arrive unwound. |

**Synergy.** Every strike is a sound of radius 2. Put the last strike beside the moss stones or the head of the
thistle lane and it is a free clapper. Put it by the bee boxes and the bees stay in.

### 4.7 Lamp pond

The meadow starts with a ditch and reeds at the far edge. The sun dial is on Night. A frog lives at a still
end, the last tile of a ditch.

| | You build | Why it is better |
|---|---|---|
| V1 | Dig a short dead end off the ditch. Stand a lamp beside its last tile. | Still water brings a frog. The lamp brings flies past it. The frog leaves slick, then waits for you. |
| V2 | A comb of three dead ends, 3 tiles apart, with a lamp at each. | Three frogs. Each fly goes down the line of lamps, and the first frog that is ready eats it. |
| V3 | Run a deepened ditch behind the three banks the frogs sit on, to a chest. | Slick rolls off the back of each bank into running water. The dead ends stay still, so the frogs stay. |

**Synergy.** Put two lamps before the frogs and every fly leaves two glow dust on its way to the frogs. The
lamp trap and the pond then share one line of lamps and one chest.

### 4.8 Bee boxes

The meadow starts with a clump of three wild flowers.

| | You build | Why it is better |
|---|---|---|
| V1 | Stand a bee box within 4 of the flowers. | Bees move in. Every third trip a comb drops in front of the box and waits for you. |
| V2 | Plant eight flowers on a damp bank touching the box. Run a deepened ditch past the front of the box, with a chest. | Trips take a second, nectar never runs out, and the comb clears itself. |
| V3 | Three boxes, 4 tiles apart, inside the wheat field, with a row of flowers between the furrows. | Three times the honey, and the wheat ripens sooner. |

**Synergy.** Thistles in flower feed bees, so the thistle run is also a bee garden. The water clock beside the
thistle lane keeps the bees in. Where it stands decides which farm it helps.

### 4.9 Lamp trap

The meadow starts with reeds and no water nearby. The sun dial is on Night.

| | You build | Why it is better |
|---|---|---|
| V1 | Stand a lamp in the open. | A fly circles it and sheds dust under it. The next fly sheds nothing while that dust lies there. |
| V2 | Stand the lamp on a ledge over a ditch, with a chest downstream. | The dust rolls off and every fly counts. |
| V3 | Two ledge lamps 4 tiles apart, in a line that ends at the frogs. | Each fly leaves dust twice, then feeds a frog. One supply of flies, three goods. |

**Synergy.** A lamp within 2 tiles turns Burrowers back. The lamps that make dust also decide where copper
comes up.

### 4.10 Rootsnare patch

The meadow starts with a calmed Rootsnare under a roof, on dry soil. The sun dial is on Cycle.

| | You build | Why it is better |
|---|---|---|
| V1 | Take the roof panel off. Branch the ditch to its feet. | It sleeps in sun and grows vine. At nightfall it wakes and lets the vines go. Three ropes a day. |
| V2 | Put a hatch over it. Pull the hatch once a visit. | Shade when you choose. Three ropes a pull, not three a day. |
| V3 | A water clock at 12 s knocks the hatch. The vine tiles drop to a deepened ditch and a chest. | It sheds on the beat and the rope clears itself. Second pass: a sensor on "ripe" shuts the hatch at exactly three vines. |

**Synergy.** Stand the Rootsnare on the bank beside the wheat field's water clock. The tip that opens the
floodgate also shuts its hatch, and the rope falls into the same drain as the wheat. One clock, two farms,
one chest.

### 4.11 Bramble's furrow

The meadow starts with Wren, Bramble and a field of grass.

| | You build | Why it is better |
|---|---|---|
| V1 | Set Wren's two posts ten tiles apart. | She walks, he follows, the grass behind him turns to churned soil, and he leaves a tusk tip at the far post. Then the ground is used up until it grasses over. |
| V2 | Set her posts at the two ends of a wheat row you cut by hand. Give Dax a sow post there. | Stubble is fresh ground, so every harvest wears his tusks again. Wheat sown behind him gives three. |
| V3 | Her route runs along the furrows of the flushed terrace, the post feet slope to the drain, and Dax sows behind them. | Flush, churn, sow, with nobody's hands. Tusk tips come at the pace of the harvest. |

**Synergy.** Bramble eats root crops, so his route and the bait field need a fence between them. A fence gets a
real job.

### 4.12 The kitchen

The meadow starts with Hobb, Dax, the clocked wheat field of 4.2 with nobody sowing it, and a bare kitchen
floor eight tiles from the field's chest.

| | You build | Why it is better |
|---|---|---|
| V1 | Place the stove. Carry wheat to its pantry chest yourself. | Hobb bakes what you bring. |
| V2 | Give Dax a haul post at the field chest and one at the pantry. | Bread without your hands, at the pace of his walk. |
| V3 | End the wheat field's drain at the pantry chest. Move Dax to sowing. Put the table beside the beds. | The stream does the hauling. Dax's walk goes into more wheat. Everyone eats and works at full speed. |

**Synergy.** Every person who eats bread works at full speed, so the kitchen sets the pace of every farm that
has a person in it.

### 4.13 Targets

Goods in the bag or a chest after 5 minutes. These are estimates worked by hand from the numbers in section 3.
Nobody has run them. Slice 11 measures them and tunes `numbers.sim.ts`. The bar that must hold is the ratio:
V2 at least 1.5 times V1, V3 at least 1.5 times V2 and at least 3 times V1.

| Farm | Good | V1 | V2 | V3 |
|---|---|---|---|---|
| Mossling stones | moss fiber | 5 | 12 | 48 |
| Wheat field | wheat | 40 | 80 | 290 |
| Thistle run | quills | 5 | 15 | 150 |
| Bait field | copper | 5 | 20 | 110 |
| Fox hedge | seed packets | 5 | 50 | 100 |
| Gearling pit | gear springs | 5 | 110 | 270 |
| Lamp pond | frog slick | 5 | 15 | 50 |
| Bee boxes | honey | 5 | 100 | 300 |
| Lamp trap | glow dust | 5 | 50 | 100 |
| Rootsnare patch | vine rope | 5 | 12 | 50 |
| Bramble's furrow | tusk tips | 2 | 5 | 9 |
| The kitchen | bread | 20 | 75 | 145 |

Most V1 rows read 5 because the standard hand comes by five times and the spot holds one good.

## 5. Where the systems meet

None of these is a special case in code. Each falls out of two rules from section 3.

| Kind | What happens | The two rules |
|---|---|---|
| Machine and creature | The water clock's clack makes rested Mosslings shed | A sound has a radius. A rested Mossling sheds at a sound. |
| Creature and creature | A Gearling's strike sends the Thistlehog down its lane | A strike is a sound. The hog bolts from a sound. |
| Creature and creature | A Gearling's strike keeps the bees in and the Burrowers down | The same sound, heard by a creature it does not suit |
| Creature and crop | A bolting Thistlehog or Bramble threshes ripe wheat | Heavy creatures knock ripe wheat out as goods |
| Creature and crop | Burrowers and Bramble raise the wheat yield | They leave churned soil. Churned soil gives 1 more. |
| Creature and crop | Bees ripen wheat and hedges, and feed on thistles | A visited flower speeds the crop beside it. A thistle is a flower. |
| Creature and creature | One line of lamps makes dust twice, then slick | A fly visits each lamp in turn. A frog eats what passes. |
| Light | A lamp makes dust and blocks copper | Flies fly to light. Burrowers will not come up in it. |
| Shade | One row of joined hatches on a lever runs the Rootsnare, a Burrower ring and a moss stone in turn. Second pass. | All three read the same light state |
| Creature and machine | A Rootsnare beside a ditch holds floating goods while awake and lets them go as a batch | Awake, it grabs loose goods within 1 |
| Goods | The fox's seeds are the Burrower's bait and the kitchen's sunroot | A good is a good, wherever it came from |
| Person and world | Dax sows what the flush leaves, and tends the gate | People act on tile states they can see |
| Person and world | Bread sets every worker's speed | A fed person works at full speed |
| Person and beast | Wren steers Bramble round growing crops | She stops at a growing crop |

**Rules that fight each other** are the best puzzles, and there are four. Lamps keep the yard safe at night,
pull the flies and shut out the Burrowers. A roof suits moss and stops wheat. The water clock helps Mosslings
and the Thistlehog and hurts bees. Bramble improves a wheat field and eats a bait field.

## 6. How it reads with no words

The camera tilts at about 50 degrees and characters are flat painted sprites. A player must tell every state
below from a still picture. This section is the brief for Astra (ground, water and parts) and Sol (sprites).

### Ground and water

| Thing | States | How each looks |
|---|---|---|
| Soil | dry, damp | Dry is pale ochre. Damp is dark brown with a few bright flecks. The dark spreads a third of a tile into the neighbours, so a wet bank reads as a stain from the ditch. |
| Soil state | plain, churned, stubble | Churned has rough dark clods. Stubble has short pale stalks. |
| Stone | dry, damp, moss | Grey, then dark and glossy, then green. Moss creeps in from the side nearest the water over 3 s and draws back the same way. |
| Water | flowing, still | Flowing water has pale streaks that move the way it flows. Still water has none, and has lily pads. |
| A drop | | White foam and a short fall of water on the step face. This is also where reach starts again. |
| End of reach | | The ribbon narrows over its last two tiles and ends in a damp patch. |
| Height | -2 to +3 | Each step shows a painted earth face on its low side. A deepened ditch shows its walls, with the water down inside. |
| Shade | | A cool blue-grey shadow on the ground, hard-edged under a roof, soft under a tree. The shadow is the state. The roof is only its cause. |
| Lamp light | | A warm round pool on the ground, exactly 2 tiles wide each way. |
| Night | | The scene cools and dims by about 40 percent. Every state above must still read. |
| A sound | | One ring on the ground that grows from the source to its true radius in 0.4 s. |
| Furrow awash | | Water sheets down the furrow and the wheat lies flat in it. |

A roof must never hide what is under it. Draw a roof panel as thatch on four thin posts, and fade it to about a
third while anything stands beneath.

### Creatures

Every creature has the same seven states. Each is one sprite pose and, where marked, one picture in a small
bubble. Bubbles hold a picture, never a word.

| State | Pose | Bubble |
|---|---|---|
| Seek | Head up, slow turn | The one thing it lacks: a drop, a shade, a sun, a thistle, a carrot, a berry, a flower, a lamp, a wheel |
| Go | Walk, roll or fly | None |
| Settle | Lowers itself, a small wriggle | None |
| Give | A puff, and the good pops out with a bounce | None |
| Rest | Still, slow breathing. The Mossling's coat fluffs up as it rests, so one that is ready to shed looks rounder. | None |
| Startled | A jump, with spikes round the head | None |
| Blocked | Stands beside what stops it and looks at it | Its own good with a hand, or a fence |

Three creatures carry a meter on the body. The Gearling's key turns as it rolls and stands upright when wound.
The Thistlehog's loose quills stick out, none to six. The Rootsnare's vines lie on the ground, none to three.

### Goods and parts

| Thing | States | How each looks |
|---|---|---|
| A good | on land, rolling, floating, queued | Its icon as a flat sprite with a blob shadow. It tumbles when it rolls, bobs when it floats, and bunches up nose to tail when queued. |
| Collector chest | empty to full, full | The lid lifts a little with every good. Full, the lid stands open and goods bunch at its mouth. |
| Floodgate | shut, open | A board down in the ditch with dry bed behind it, or lifted with water through it |
| Water clock | filling, tipping | A trough that sinks at one end as it fills, then swings over and knocks |
| Hatch | open, shut | Slats on edge with striped sun below, or slats flat with full shade below |
| Waterwheel | turning, jammed | Turning, or shuddering with a Gearling against it |
| Any shaft part | working, short of power, backed up, off | Its moving piece moves, moves slowly, shakes against a pile, or is still |

### The lens

Hold the lens over a tile to see four small pictures: water (dry, damp or wet), light (sun, lamp or none),
surface, and an arrow for flow. Over a creature it shows each need with a tick or a cross, and its pull as a
ring on the ground. The lens may add a short word under each picture. Nothing in the lab needs the words.

### Budget

The lab is a small scene and has to leave room for the real game around it later.

| | Low | High |
|---|---|---|
| Draw calls | 60 | 110 |
| Triangles | 60,000 | 150,000 |

Draw tiles as instances, one draw for each surface look. Draw water as one mesh, rebuilt on an edit. Draw every
shadow, light pool and ring in one decal mesh. Draw all creature and goods sprites from one atlas. Read every
level's values from `src/content/quality.ts`. At low, drop the foam and halve the streak animation.

## 7. Progression

Nothing in this section is built this round. The campaign waits until Kausthubh has played the new lab. It is
here so the lab's rules are the ones the campaign will need.

### What opens what

Each farm's good makes the part that the next farm's better build needs.

| Quest | Farm it brings | Good | Part that good opens |
|---|---|---|---|
| 2. Ground nobody wanted | Wheat field, V1 | wheat | Meals |
| 5. A kitchen for Hobb | Mossling stones, the kitchen | moss fiber | Collector chest, water clock, lamp, bee box |
| 7. A bench of your own | Thistle run | quills | The kit's quill strip, a bench fitting |
| 8. Copper in the carrots | Fox hedge, bait field | seeds, copper | Floodgate, hatch, then shafts and levers |
| 10. What the stone remembers | Bee boxes | honey, wax | Better meals, switch lamps |
| 12. Water uphill | Gearling pit, lamp pond | gear springs, frog slick | Pusher, clapper, sprinkler |
| 14. Light that works | Lamp trap, Rootsnare patch | glow dust, vine rope | Sensor, switch lamp, chute |
| 16. A farm that runs itself | Every farm at V3 | | Harvester arm |
| 17. Three roofs | Bramble's furrow | tusk tips, old brass | Bench step 4, a second wheel |

The first two machines a player owns are the collector chest and the water clock, both bought with moss. So
the first farm pays for its own better build, and the first clever chain, clock and Mosslings, is in reach by
quest 7.

### The bench

Chapter 30's steps and fittings stay. Only their prices change, and they are set against farm output so that
engineering shows. Price each bench step at about 10 minutes of a V1 farm. A V2 farm then pays it in about 4
minutes and a V3 farm in about 1. A player with V1 farms can always finish the act. A player with V3 farms
gets there several times sooner and has goods left for the kit and the town.

### The Heartstone

A farm is a place where goods keep appearing, found by counting. Group the tiles where goods were made in the
last day, joining tiles within 2 of each other. A group that made goods in each of the last three days is a
living farm.

Each living farm has one to three pips.

| Pips | The farm's rate, against its targets in 4.13 |
|---|---|
| 1 | At least 60 percent of the V1 target |
| 2 | At least 60 percent of the V2 target |
| 3 | At least 60 percent of the V3 target |

A farm is **hands-free** when at least 80 percent of its goods in the window reached a chest or the pantry
without the player's hand.

| Heartstone | Asks for |
|---|---|
| 1 | Water in a field, and a fire |
| 2 | A kitchen, three beds, and 2 pips |
| 3 | 6 pips, and everyone fed |
| 4 | 10 pips, and a wheel turning |
| 5 | 16 pips, three households, and 3 hands-free farms |

Pips can come from many small farms or a few engineered ones. That is the open path. Only step 5 insists on
hands-free farms, which is the act's lesson.

### How a quest knows

The lab keeps one list of events. Two matter to quests.

- `made`: a good appeared. It records the good, the tile, the producer and whether it was **earned**.
- `got`: a good reached the bag or a chest. It records which `made` it was, and whether a hand or a chest took it.

A good is earned when the producer's need would not have been met on that tile on the untouched land. The lab
keeps the land as it was before any stroke, and asks that copy the same need. No tile carries a "player was
here" flag, so no flag can be gamed.

A third event, `seen`, records that the player stood within 6 tiles when a creature gave. It fills the field
book page.

| Quest step | Done when |
|---|---|
| 2. The ground comes back | A crop grew a step on soil that is dry on the untouched land |
| 5. Watch the Mosslings | `seen` a Mossling shed, anywhere, earned or not |
| 5. Your first farm | `made` moss fiber, earned, and `got` that same tuft |
| 7. Posts for the hog | `made` a quill, earned, and `got` it |
| 8. Copper in the carrots | `made` a seed packet, then `made` copper, both earned |
| 12. Water uphill | `made` a gear spring and a frog slick, earned, and the wheat field at 2 pips |
| 14. Light that works | `made` glow dust and vine rope, earned |
| 16. A farm that runs itself | One farm hands-free for a whole day |
| 17. Bramble | 12 tiles churned, and `made` a tusk tip |

A cosy fenced pen, a roofed alcove and a flushed terrace all pass step 5. A fence on a dry stone makes no
event, so it passes nothing.

## 8. The new Farming Lab

### What it contains

- One page, `demos/farming-lab`, on the 16 by 12 board with height you can see.
- Twelve lesson meadows, one per farm in section 4, each starting unbuilt. Gold tiles mark the two strokes of V1.
- One open meadow with every tool, every creature and a hillside, where farms can meet.
- For each lesson: Reset, and V1, V2, V3 buttons that load the reference builds. A loaded build is ordinary
  terrain, and every tile stays editable.
- Tools in five groups: ground (dig, deepen, mound, stone, sow, plant), light (roof, hatch, lamp), paths (fence,
  post, bridge), moving (chest, floodgate, water clock, wheel, stove, bee box, job posts), hand (pick up, shove,
  lens). The open meadow adds a tray for dens, calmed beasts and Wren's posts.
- The sun dial (Day, Night, Cycle) and a speed switch (1 and 4 times).
- A rate tag over each living farm: the good's picture, goods a minute, pips, and a crossed hand when hands-free.
- The lens from section 6.
- A scoreboard of the twelve farms with the best rate and most pips reached, kept in the browser.
- `bun tools/sim.ts scenarios farming-lab` runs every reference build with no browser and prints the table of 4.13.
- A browser replay for Sol that plays each lesson's V1 by clicks and saves a picture and a clip.

Left out of the lab on purpose: Give or Take, the bench, prices, the Heartstone itself, quests, and the
second-pass parts until slice 12.

### Acceptance checks

Each passes or fails. "Makes" means goods in the bag or a chest after 5 minutes, with the hand that the tier allows.

| # | Check | Passes when |
|---|---|---|
| 1 | One fence beside a dry stone | 0 goods, and the Mossling never leaves Seek |
| 2 | Each part alone on a bare test meadow, one run per part. The meadow has grass, a spring, a ditch and every wild creature, and no plants or stone. Parts: fence, post, roof, stone slab, bridge, chest, stove, bee box, floodgate, water clock, hatch, waterwheel, lamp by day. | 0 goods in every run |
| 3 | V1 of every lesson | The build takes at most 2 strokes. Within 30 s of the second, the creature gives or the crop stands ripe. The Rootsnare has until the first nightfall. |
| 4 | The Mossling answers | After the second dig it leaves Seek within 2 s, settles within 8 s and sheds within 12 s |
| 5 | Tiers, all twelve | V1 above 0. V2 at least 1.5 times V1. V3 at least 1.5 times V2 and at least 3 times V1. V3 uses 0 strokes. |
| 6 | Three designs | An open stone, a roofed stone and the drained row all make moss. Neither of the first two out-makes the row. |
| 7 | Packing stones | Eight stones that touch make no more moss than four with gaps |
| 8 | A short Gearling loop | A lap under 6 tiles makes at most 1 spring for each Gearling |
| 9 | Post spam | Ten posts round one thistle patch make no more than 3 quills for each thistle eaten |
| 10 | Lamp spam | Twelve lamps make no more dust and slick together than the flies can carry, which is 3 goods a fly |
| 11 | Water never climbs | A ditch dug uphill stays dry. Water stops 10 level tiles from its source and goes on after a drop. |
| 12 | Damp is local | Only tiles beside water within 1 of its height are damp. Cut the ditch and they dry at once. |
| 13 | The chest has no pull | A chest beside dry goods, and a chest above its ditch, both take 0 |
| 14 | A full chest backs up | The queue reaches the stone, the Mossling stops, and both recover when the chest is emptied |
| 15 | Flush timing | A gate pulled on ripe wheat sends all of it to the chest. Pulled on growing wheat it sends 0. Left open for 5 minutes the furrow makes 0. |
| 16 | A roof shared | Under one roof the moss stone works and the wheat does not grow |
| 17 | A lamp shared | With a lamp within 2 of the V1 carrot, the Burrower never comes up. With the lamp 3 away, it comes up and leaves copper. |
| 18 | The clock, used well and badly | Beside the moss row at 12 s it makes at least 1.5 times the calm row. At 6 s it makes less than the calm row. |
| 19 | Churned soil and bees | Wheat on churned soil gives 3. Wheat beside a visited flower ripens at least 15 percent sooner. |
| 20 | Distance is the kitchen's rate | With Dax hauling and the field chest kept full, moving that chest from 8 tiles to 2 tiles from the pantry raises bread at least 1.5 times |
| 21 | Cut and restore | After the water is cut, the Mossling stands within 3 s. After it is restored, the Mossling has settled again within 15 s. |
| 22 | Earned | The step "your first farm" passes for all three designs in check 6, and does not pass for moss shed on a damp shaded stone that the meadow started with |
| 23 | Farms are found by counting | Each V2 build registers as one farm at its origin. Moving its chest does not make a second farm. With the water cut, the farm is gone after one window. |
| 24 | Same run, same result | The same build gives the same event list twice. Save in mid-cycle, load, and the next 600 steps match. |
| 25 | It reads with no words | From one screenshot with no lens, Sol names the state of 10 marked tiles and 5 creatures, and gets at least 14 of 15 |
| 26 | Budget | Every lesson's V3 at low: at most 60 draw calls and 60,000 triangles, from `window.__game.costs()` or the lab's own count |
| 27 | Rules are cheap | The open meadow with 12 creatures runs at least 5,000 steps a second with no browser |

Checks 1 to 24 and 27 are headless tests. Checks 25 and 26 are Sol's, in Chrome.

### Build order for Opus

One commit per slice. Each slice ends with its checks green and `bun tools/typecheck.mjs farming-lab` clean.
The existing lab already has a board, goods, a route finder, an event list and a scenario runner. Keep
`route.sim.ts` and the runner. Rework the rest in place.

| Slice | Build | Checks it must pass |
|---|---|---|
| 1 | `numbers.sim.ts`. The board at 16 by 12: height, surfaces, water with reach, flowing and still, damp, light with the sun dial, moss. | 11, 12 |
| 2 | Goods: one per spot, rolling, floating, queues, the chest's mouth. Strokes. | 13 |
| 3 | The producer loop as data: seek, go, settle, give, rest, startled, blocked, with needs as small tests on a tile. Port the Mossling and wheat to it. | 1, 4, 14, 16, 21 |
| 4 | Events: `made`, `got`, `seen`, earned against the untouched land, farms by counting, pips, the standard hand, the tier table printed by the scenario runner. | 22, 23, 24 |
| 5 | Mossling V1 to V3 as reference builds, with bridges and roofs. | 3, 5, 6, 7 for moss |
| 6 | Floodgate, furrows, flush, stubble, the water clock, sounds. Wheat V1 to V3 with Dax sowing. | 15, 18 |
| 7 | Creatures that follow a route: Thistlehog, Gearling, the wheel as a pull, carried by water. | 8, 9 |
| 8 | Creatures that follow a smell: Burrower with rings and churned soil, fox and hedge, bees and flowers. | 17, 19 |
| 9 | Light: lamps, lanternflies, ponds and frogs, the Rootsnare and the hatch. | 10 |
| 10 | People: job posts, haul, sow, tend, cook, Wren and Bramble, meals and speed. The kitchen. | 20 |
| 11 | Tuning: run the tier table, change only `numbers.sim.ts` until check 5 holds for all twelve, then run check 2 and 27. | 2, 3, 5, 27 |
| 12 | The page: meadows, tools, tags, lens, scoreboard, the replay tool, and `docs/farming-lab.md` rewritten. Then the second-pass parts, one commit each. | 25, 26 with Sol |

If a tier ratio cannot be reached by numbers alone, stop and report the farm. Do not add a rule to rescue it.

### What Astra builds

Astra starts when slice 3 is merged, on the page from the old lab, and again after slice 9.

1. The ground kit: every surface and soil state in section 6, step faces, deepened ditch walls.
2. Water: the ribbon with moving streaks, still water with lilies, foam at drops, the thinning end, a furrow awash.
3. The decal layer: roof shadow, tree shadow, lamp pool, sound ring, night.
4. Parts, each with its states: stone slab, roof panel, fence, post, bridge, collector chest, floodgate, water
   clock, hatch, lamp, bee box, stove and table, waterwheel, den, job post.
5. The twelve lesson meadows' land: where the hill, the spring, the reeds and the wood's edge are.

Sol draws the creature poses that are missing for the seven states, the bubble pictures, the three body
meters and the goods icons, then runs checks 25 and 26.

## 9. Three taste calls

**1. Is scaring a creature to make it shed fine?**

- **Option A: yes, with a price.** A sound makes a rested Mossling shed and a Thistlehog bolt. Used badly it
  drives them off. Nothing is hurt, and the creature shows surprise and settles again. This is the chain he
  asked for in his plan, and it is what this doc builds.
- **Option B: gentle only.** Sounds only drive creatures away. The same chains run on things creatures like:
  the clock's splash mists the moss, and the hog trots to a salt lick. Cosier, and the farms meet less.

I recommend A.

**2. How fast do farms run in the real game?**

- **Option A: in seconds, like the lab.** A tuft every 15 to 30 seconds and wheat in about a minute, with recipe
  prices raised to match. You watch your machine work, which is the point of building it.
- **Option B: on the day clock, as chapter 30 has it.** Ten tufts a day, wheat ripe in one 20-minute day. The
  lab is then a fast-forward of the game. Calmer, and you rarely see a creature give.

I recommend A for creature farms and B for crops.

**3. How much does the game say in numbers?**

- **Option A: pictures in the world, one number on the tag.** Creatures show what they lack as a picture. Each
  farm's tag shows goods a minute and pips. Words appear only in the lens.
- **Option B: pictures only.** No rate anywhere. You judge a farm by how full the chest gets.

I recommend A. The fit audit called the rate tag the best five minutes in the plan.

## 10. Where this departs from chapter 30

The handbook should follow once he has played the lab. Nobody should edit it this round.

| Chapter 30 says | This doc says | Why |
|---|---|---|
| A collector chest takes goods within three blocks | It takes only what reaches its mouth | A radius does the routing for you |
| A Gearling stops where there is no light and drops a spring | A wound Gearling drops a spring when it strikes stone | His plan: "drops scrap on hard collisions". It makes the path the puzzle. |
| A Mossling pen | Mossling stones | Nothing is penned. The name told players to fence. |
| Lanternflies go to the brightest light | They visit lamps in turn, nearest first | Brightness is hard to read. A chain of lamps is easy. |
| Rates by the day | Rates in lab seconds | Taste call 2 decides the real game |
| Give or Take | Not in the lab | It sits on top of these rules and can come back with the campaign |

## 11. What I am least sure of

- **The numbers.** Section 4.13 is arithmetic, not a run. Bramble's ratios are the closest to the
  bar, and the Gearling's V2 and V3 depend on a lap nobody has laid out yet.
- **One good per spot in the real game.** In the lab it is the reason to build. Over a seven-hour act it could
  feel like a chore before the first chest. The first chest costs 2 moss fiber for that reason.
- **The Gearling lap.** It is the best machine here and the hardest to lay out. A player may need a ruin that
  shows a small one working.
- **The fox and the Rootsnare** are thin as machines. Their value is the link to other farms.
- **Stubble that grows back.** Real wheat does not. Without it a flushed field needs a person from the start.
- **Earned, on real land.** Asking the untouched land is cheap on a 16 by 12 board. The real world needs it
  worked out for a small patch round the tile.

## 12. Rules status (F3, 2026-11-30)

Slices 1 to 11 are built in `src/game/farming-lab/`. `bun tools/sim.ts scenarios farming-lab` prints the measured
tier table. These are the places where a check forced a change from this document, or where the stop rule held.

**Numbers changed** (`numbers.sim.ts`, each with a note there):

- **Small and big chests** (his call, round 2). A collector chest holds 40, as section 3.2 says. A new part, the
  big chest, holds 400; the proposal is that it costs two collector chests and 4 moss fiber and opens with the
  water clock at the bench. The builds that fill a chest in five minutes use it: every V3 with a chest (moss,
  wheat, thistle, bait, fox, gearling, pond, bees, trap, Bramble's terrace) and the wheat field's V2, which
  fills 40 in under three minutes and would otherwise tie with V1.
- A table holds 400, not 4 (the kitchen's V2 and V3 bake 66 and 103 loaves with nobody clearing it). A better
  shape later: a small table of 4 that people eat from, with the rest going into a big chest beside the stove.
- Farms join tiles within 3, not 2. The lamp pond's comb puts its frogs 3 apart, and check 23 wants each V2 to
  register as one farm. With 2 the pond's V2 counts as two farms.

**Readings the checks needed** (no new rule, but a choice the text left open):

- "Within n" is the square n tiles round, everywhere: lamp light, sound, smell, reach, farm joining.
- A chest takes only from a mouth level with it (check 13's "chest above its ditch").
- A Gearling winds over six tiles rolled in one go; being carried by water ends the roll (check 8).
- A Gearling that jams a wheel sits in the wheel's tile, so a shove puts it in the stream.
- The Thistlehog's quill falls as it starts to scratch, so it has rolled off before the next post's turn.
- Bramble churns a dry sown furrow as soft ground.
- People start the run fed. A hungry person eats a loaf from any table without walking to it.
- The kitchen floor starts with its table and pantry chest, and the player arrives carrying 8 wheat, so the V1
  is two strokes: the stove, and putting the wheat in the pantry.

**Builds laid out differently from the text:**

- Gearling pit V2 has no chest, as the text says: its springs float to the still end and wait for the hand
  (35). V3 is that same lap ending at a chest (159). The text's V3, a lap of three strikes each six rolled
  tiles apart, was not laid out: on a 16 by 12 board the steer-toward-the-wheel rule keeps a lap short, and a
  straight lap with two strikes made 171 (with hearing raised to 13 to reach it), no better than one strike,
  because each strike still costs six rolled tiles and the float back grows with the lap.
- Bee boxes V3 is three boxes on one ditch fed from the middle, not inside the wheat field.
- Lamp pond and lamp trap ditches run away from the reeds, so their own still ends' frogs do not eat the flies
  meant for the lamps.

**Round 2 rules** (Kausthubh's calls of 2026-11-30, one small rule for each farm that failed):

- **The Rootsnare flings its ropes.** When it wakes, each rope lands one tile past the end of its vine, away
  from the Rootsnare. Only when that tile is taken does the rope stay where the vine lay. So the vine tiles are
  clear to grow again without a hand, and a rope flung into water floats on to a chest. Now 6, 11, 19.
- **A sower leaves fresh stubble for 10 s.** Dax sows a cut stubble tile only after it has stood 10 s
  (`PEOPLE.stubbleRest`), so Wren and Bramble have time to walk it and churn it.
- **A tusk tip falls beside the post** when something already lies at the post's foot, on the first free tile
  next to Bramble, as a rope does.
- The hand also uses spare strokes to clear loose goods off the rows the build planted. Bramble's V2 row sits
  one step above its ditch, so what he knocks out rolls into the water. Bramble is now 2, 4, 8. The V3
  terrace's spring is one step up, as in the wheat meadow (it was dry before).

**Still failing, reported:**

- **Check 23, Rootsnare patch.** Under the Cycle dial the visit at dawn finds no vines, so a minute passes
  with no rope, and by 60 s periods it never counts as a living farm. A period equal to the lab's day would
  fix it; that is a choice for the designer, not a number to tune here.
- **Check 18 at 12 s** (calm row 50, clock at 12 s 34, at 6 s 40). A Mossling's calm shed 3 s after it
  settles falls anywhere in the beat, so the next clack usually finds it unrested and sends it to the pond. The
  beat never holds. Only numbers that happen to line the phases up pass (a 40 s pond passes; 35 s and 45 s do
  not), so none is applied. The 6 s half of check 18 passes.
