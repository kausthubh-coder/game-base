# Storage: chests, chutes and the storehouse

Kausthubh asked for "big and small chests but we should have other mechanics for storage with filters and lot more
like minecraft and could also have like a storage inventory system which most minecraft players do". This is that,
built first in the Farming Lab. The rules are in `src/game/storage/`, with no page and no board, so the campaign
can use them as they are.

## The parts

| Part | What it does | Numbers |
|---|---|---|
| Small chest | Holds goods of any kind, mixed. Takes what reaches its mouth. | 40 goods |
| Big chest | The same, bigger. | 400 goods |
| Chute | A line of chute tiles. Pulls goods out of the chest behind its first tile and carries them, tile by tile in the way each tile faces, into the chest at its end. | 2 goods a second, 4 tiles a second, one good a tile in the chute, 12 tiles at most |
| Storehouse | Links the chests near it into one inventory you can search, sort, take from and deposit into. | Chests within 6 tiles, and every chest chuted to one of those |

A chest's room is counted in goods, not slots: 40 is 40 of anything. Each kind of good is one stack, in the order
it first came in, and the panel can sort them.

## Rules

**Chutes.** A chute tile faces the way it carries. A line starts at a chute tile with a chest behind it, and follows
each tile's facing until it meets a chest (the line's end) or something else (a broken line: it carries nothing, and
goods inside it go back to the chest they came from). Placed next to a chest, a chute faces away from it; placed at
the end of a line, it carries the line on. Using the chute tool on a chute turns it a quarter, for bends.

A chute takes a good only when the chest at its end has room for it and for everything already inside the chute,
so nothing is ever lost or spilled. When the end chest is full, the chute stops and the goods wait in the chest
they are in.

**Filters.** Each line has one filter, set by clicking any of its tiles:

- **Everything** (a new chute): carries any good.
- **Only these**: an allow-list of goods. Carries those and nothing else.
- **Everything else**: carries the goods no other chute leaving the same chest can take right now, because no other
  filter allows them or because that chute's chest is full. This is the sorter's catch-all and its overflow.

With two chutes leaving a chest, "Only wheat" to one chest and "Everything else" to another, wheat goes one way and
the rest the other way. When the wheat chest fills, the wheat spills over into the second chest instead of backing
up the farm.

**The storehouse.** It links every chest (small or big, never a table) within 6 tiles of it, then every chest
joined to one of those by a chute, either way along it. Linked chests are ordered nearest first.

- **Counts:** every good across the linked chests, merged into one row each.
- **Search:** keeps the rows whose name contains what you type, ignoring case.
- **Sort:** by name, or most first.
- **Take** 1, 10 or all of a good into the bag, from the nearest chest that has it first.
- **Deposit bag:** each good in the bag goes first into the chests that already hold that good, nearest first, then
  into the nearest chest with room. What does not fit stays in the bag.

In the lab, each take, each deposit and each filter change is one stroke, as taking from a chest is now.

## The panels (Farming Lab page)

Both are small paper panels in a gold frame over the right of the meadow, per `docs/ui-look.md`.

- **Chute filter:** title "Chute", what it is doing now (carrying, idle, end chest full, no chest at the end), a pill
  strip Everything / Only these / Everything else, and under Only these a pill for every good, gold when chosen.
- **Storehouse:** title "Storehouse", "3 chests · 112 of 840", a search box, a Name / Most strip, then one row per
  good: its count in a night well, its name, and Take 1, Take 10 and All pills. A gold Deposit bag button at the foot,
  with the bag's count.

Clicking a chute or the storehouse with any tool but Chute (turn) or Clear opens its panel. Esc or the close circle
shuts it.

## The API for the campaign

Everything is plain data that `structuredClone` copies, generic over the good id `G`.

| Call | What it does |
|---|---|
| `createInventory(capacity)`, `createChest('small' \| 'big')` | A new empty inventory. `CHESTS.small.holds` is 40, `CHESTS.big.holds` 400. |
| `total(inv)`, `room(inv)`, `count(inv, g)` | Goods held, room left, and how many of one good. |
| `add(inv, g, n)`, `remove(inv, g, n)` | Put in or take out up to `n`; each returns how many it moved. |
| `transfer(from, to, g, n)` | Moves up to `n` of `g`, limited by what `from` has and `to` has room for. |
| `sortedStacks(stacks, 'name' \| 'most', nameOf)`, `search(stacks, query, nameOf)` | A sorted or filtered copy, for a panel. |
| `newChute()`, `setFilter(chute, filter)`, `allows(filter, g)` | A chute's saved state: its filter, the goods inside it and its beat. |
| `stepChutes(links)` | One kernel step (1/20 s) of every chute. A link is `{ chute, from, to, length }`; `to` is null for a broken line. |
| `merged(invs)`, `takeFrom(invs, g, n)`, `deposit(invs, g, n)`, `depositAll(invs, bag)` | The storehouse over the linked inventories, nearest first. `depositAll` takes a `Record<G, number>` bag and lowers it by what went in. |

The board is the caller's: which tiles are chutes, where a line ends and which chests a storehouse reaches are the
lab's (`src/game/farming-lab/storage.sim.ts`). The campaign can use its own.

## Taste calls, with the default

| Call | Default | The other option |
|---|---|---|
| How a chest counts room | Goods: 40 of anything | Minecraft slots: 27 slots of up to 64 of one kind |
| Where "Everything else" sends a filtered good whose chest is full | It takes it (overflow) | The farm backs up until the chest is emptied |
| How the storehouse finds chests | Within 6 tiles, plus chuted chests | Only chests chuted to it, or a range you set |
| Which chest a take comes from | Nearest first | The chest with the fewest first, to empty chests |
| Does a storehouse action cost a stroke | Yes, like taking from a chest | Free, as a menu |
| Rate | 2 goods a second | Faster chutes as an upgrade |
