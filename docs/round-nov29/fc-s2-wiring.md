# FC-S2 wiring: the land in the game

`src/game/systems.ts` needs no change. `farms` is already in `SYSTEM_ORDER`, after machines and crops and
before the settlement and goods, and its folder's `index.sim.ts` still exports `install(kernel)`. That install
now makes the land as well as the old reader. The harness (`src/game/play/harness.sim.ts`) and
`tools/chapters/lights-bee-observation.mjs` import the same `install`, so they get the land with no edit.

## What the system reads from other slices

- `machines.store` (S4, `docs/round-nov29/storage.md`). When it is there, the land's chests put and take
  through it: `chestAt`, `room`, `count`, `put`, `take`, and `offer` for a chute. Without it, the land keeps its
  own chest stores (`labChests`) and the land works the same.
- `FARM_PLAN` in `src/game/content/region.ts` (S3) for where wild creatures come from and where calmed ones live.
  Bramble's and Wren's homes are not in the plan yet. `content/farmland.ts` proposes (20, -240) and (22, -240).
- `CAMPAIGN_PROFILE` and `skip()` from `src/game/farming-lab` (S1).

## What other slices should read

- The types of the land (`LandTile`, `LandGood`, `FoundFarm`, `LandCreature`, `LandSound`) are in
  `src/game/api.sim.ts` (the contract commit, d28edb99). S3's `src/game/quests/land.sim.ts` should import them
  from there and drop its own copies.
- The flags, by name, are in `src/game/farms/flags.sim.ts` (`FARM_FLAG`). The land writes a flag only when its own
  value changes, so a flag a quest skip or a test sets stays until the farm itself changes.

## Saves

The farms save is version 2: `{ version: 2, legacy, land }`. A version 1 save loads its old farms, and the land
is sampled from the world as it stands.

## Left for later slices

- The old reader (`legacy.sim.ts`, `sites.sim.ts`, `rules.sim.ts`, `rules.test.ts`, `tinker-expect.json`,
  `moss-stone.sim.ts` and the view tests left in `farms.test.ts`) still gives each `FarmView` its rate, tag,
  symptom and mode. The settlement, the goods ledger, the farm panel, the map, three scenarios
  (`calm-by-the-heartstone`, `goods-market-day`, `settlement-kitchen`) and several `tools/play-*.mjs` read those
  fields. Delete the old reader when S7 moves those readers to pips.
- `content/creatures.ts` still has the old wild `mossling` creature at the pond rocks. It gives moss straight to
  the bag, beside the land's Mosslings. Its owner should remove it.

## Two calls for S1 and S4, found by `stone-by-quest-5`

S4's `stone-by-quest-5` is not in `scenarios/all.sim.ts`. With the land in the game it fails at "the deepened
ditch still holds water", for two reasons:

1. On the land, `machines` leaves water to the board and never sets `hole.wet` (`flow()` skips land holes, and
   `deepen()` sets it false). One line in `flow()` would fix it: on the land, `hole.wet = land.water(x, z)`.
2. The lab spreads water only to a neighbour at the same height or lower (`farming-lab/board.sim.ts`, the water
   spread in `derive`). A deepened tile is one lower, so every ditch tile past it goes dry. On the homestead that
   means a player who deepens a tile of the day-one trench for a stone dries the field past it. Either the deepen
   should only work at a ditch's end, or the lab's water should carry a level (the spring's height) and fill
   tiles at or below it.
