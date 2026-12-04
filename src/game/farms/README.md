# Farms, machines and the bench

Handbook chapter 30 and `playthrough/farms.js`, built. Three systems, one builder's files.

| Folder | System | What it does |
|---|---|---|
| `src/game/machines` | `machines` | Parts on the block grid (`parts.sim.ts` says what each does on a shaft). Shafts join touching parts; wheels make power (4 on flat water, 6 where it drops); short of power runs slower, never stopped; a lever or a sensor switches its shaft; each part is working, starved, backed up or off. The spade digs holes, which fill from water beside them as ditches. Loose goods on the ground, collector chests, chutes, pushers, harvester and saw arms. |
| `src/game/farms` | `farms` | The land (`land-system.sim.ts`, `land.sim.ts`, `sampler.sim.ts`): one board of Farming Lab tiles over the homestead, 128 by 48, on which the lab's rules run with the campaign's numbers. The sampler reads each column off the world. The system steps the board, copies its creatures to actors, hands the player the goods they walk over, writes ditch water back to the world, pays hands-free farms for a sleep or a wait, and writes `good.made`, `good.got` and the farm flags (`flags.sim.ts`). Farms are found by counting what was made. The old reader (`legacy.sim.ts` with `sites.sim.ts` and `rules.sim.ts`) still gives each farm's view: its rate, tag, symptom and Give or Take. It makes no goods and finishes no quest step. It goes once the settlement, the goods ledger and the farm panel read pips instead. |
| `src/game/bench` | `bench` | The four steps with two fittings each, the other weapons from step 2, armour, the kit's three slots. Writes the gear record the fights read. |

The words and numbers are content: `src/game/content/farms.ts` (each farm's name and lines), `gear.ts` (steps, fittings, costs, icons), `recipes.ts` (parts, kit, meals, and which vault teaches each family), `placeables.ts` (each part's model), `crops.ts` (the act 1 clock).

The views: `src/game/views/world-machines.view.ts` draws the parts from the `part*` models in the variant of their state with their moving piece, holes and ditches, and loose goods as icons. `src/game/views/ui-farms.view.ts` is the rate tag, the farm panel (E at a farm), a collector chest, the Workbench (the gold pill on the Make panel) and the Road kit (K).

The land's plan (`FARM_PLAN` in `content/region.ts`) gives the board three wild things nothing else makes: the thistlehog's two thistle patches and the pond's reeds, planted grown on a new board and on the untouched land, and the fox's den, read into its column as the plan's own placed thing. A save from before they were seeded gets them once (`plan` in the land save). A column the player digs or builds over loses its thistle or reed, and a dug den is gone; a placed thing stood on the den hides it until it is taken away. The lab never allows any of those, and the spade cannot be refused.

## Checks

- `bun test src/game/farms src/game/machines src/game/bench`. `land.test.ts` holds the land's checks of `docs/round-nov29/farming-campaign.md` 5.4.
- `bun tools/sim.ts scenarios farm-campaign`: the Mossling stones' three builds made by clicks on the homestead, with the moss each gets in five minutes and its pips.
- `bun tools/sim.ts scenarios wild-farms`: the fox hedge, the thistle run and the lamp pond's first builds on the land, from the plan's den, thistles and reeds.
- `PLAY_PORT=<port> bun tools/farms-play.mjs` after `bun tools/play.mjs start`: the old three farms in Chrome, with pictures in `.artifacts/farms/`. It reads the old views.

## Where a farm stands

On the land a farm is wherever earned goods are made: tiles within 3 of each other where goods came that the untouched land would not have given. The old reader's places, below, are only for the views.

A gearling pit is the frame of eight by six blocks out from a turning wheel, on the side with a pit dug in it. A bait field is the patch of carrots nearest the hero, two blocks round. The wheat field is every wheat crop, with the sprinklers on its own shafts. A mossling pen is good stone (damp, shaded) by a fence. A thistle run is two or more posts near each other, once fight 2 is won; Bramble's gatepost is a post on its own, once fight 11 is won. A lamp at the water's edge is a lamp pond; a lamp over a collector chest away from water is a lamp trap. A bee box is the bee farm, a hatch the rootsnare's once fight 8 is won, and three berry bushes the fox's hedge.
