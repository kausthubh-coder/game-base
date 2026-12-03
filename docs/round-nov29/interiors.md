# Rooms behind doors

Kausthubh asked for "a separate independent thing so when the player goes to the door it teleports into another
thing, similar to Pokemon and other games", in two looks to compare: a roofless 3D room and a flat 2D painted room.
This is that, behind a flag. The game without the flag is unchanged.

| Address | What you get |
|---|---|
| `?interiors=off` | The game with no rooms. Nothing here is installed, stepped or saved. |
| none, or `?interiors=3d` | The game's look since 2026-11-30 (his call). A furnished 3D room. The camera looks over the low south wall. |
| `?interiors=2d` | The painted Lodge, or a drawing of the collision grid for rooms without a painting. |

## The door

The Lodge on the Lantern Green, in the Hollow Oak town: Tamsin's inn. The region place `lodge` is its doorstep,
and the door's prompt sits a block and a half north of it, in the doorway.

Why this door and not the two the brief preferred:

- The guild hall in Saltgate is where grant day is played. Its bunk room, kitchen, map hall and yard are already
  walkable in the world, and the grant-day scenes are staged in them. Making it a separate room means rebuilding
  quest 1's staging inside a room. That is a bigger change than a look test should make.
- Hobb has no house in the first half. Hobb's kitchen on the grant is a placeable that comes with the homestead
  step, after the first half.
- The Lodge is in the town the player walks through on day one, its door faces the green, and nothing is staged
  inside it. It has a person who belongs there: Tamsin, who lives at the lodge once the first night is over
  (`PEOPLE` in `src/game/content/people.ts`). The axe hint already sends players there ("Tamsin keeps a spare at
  the lodge").

## What a player sees

At the Lodge's door the prompt says "E: Go into the Lodge". Pressing E fades the page to black over 0.4 seconds.
The room comes in out of the black, with the hero just inside the door facing north. W, A, S and D walk the room.
The hearth, the axe rack, the bunks and the ledger table each give an E prompt and a line. Once the first night
is over Tamsin stands behind the counter. "E: Talk to Tamsin" plays her usual conversation for that point of the
story, and the hero turns to her. She is solid, so the hero walks round her. Walking onto the door mat, or E
beside it, fades out and back to the doorstep, at the same spot and facing as before. The doorway pulls the hero
in when they walk at it from up to 0.9 blocks to one side, so the one-block door is easy to hit.

While the hero is inside, the day goes on, the HUD clock keeps moving, and farms and people keep running as if
the hero stood on the doorstep. The waypoint arrow that points at the world is hidden. The minimap stays.

## How it works

```
outside ──E at the doorway──▶ going in (0.4 s to black) ──▶ inside ──door mat or E──▶ going out (0.4 s) ──▶ outside
                                                      the room shows here                    the world shows here
```

| Part | File | Job |
|---|---|---|
| Rooms | `src/game/interiors/rooms.sim.ts` | Each room as data: a grid of characters, the door's place, the spawn, the things, the keeper, the lamp light. |
| Rules | `src/game/interiors/interiors.sim.ts` | Enter, leave, walk the grid with walls and the keeper in the way, the fade timer, the prompts inside, save and load. |
| Flag | `src/game/interiors/flag.ts` | 3D by default; `?interiors=2d` for the painted look, `?interiors=off` for no rooms. |
| View | `src/game/views/interior.view.ts` | Installs the rules, swaps the picture, the camera and the keys, draws the room's sprites, runs the fade. |
| 3D look | `src/game/views/interior-3d.ts` | The room's pieces, by grid character. Astra's file. |
| 2D look | `src/game/views/interior-2d.ts` | The painted picture and its placeholder. Sol's file. |

The world body stays where the player pressed E. While the hero is inside, `hero.drive` takes the keys, walks the
room's grid with them through `rooms.walk`, and gives the body no input. So `game.player.pos` stays on the
doorstep the whole time. That is why time, farms and people go on unchanged, and why a save made inside puts a
game without the flag safely at the door.

The view draws the room on camera layer 7 and sets the lens to see only that layer, so the renderer draws none
of the world. The room hangs 1000 blocks over its door, far from anything the world projects onto the page. The
scene's background goes dark. The room has its own sprites (the hero and the keeper), lit by the room's lamp light
through a small stand-in world query, not by the sky.

The interact system is wrapped while the rules are installed. Inside, and during either fade, its `nearest` and
`act` answer with the room's things, its keeper and its door, and nothing in the world answers. The shell's E key,
the HUD prompt and touch controls work unchanged.

The rules stay out of the kernel's own list. The view adds them with `kernel.addPlain('interiors', ...)`, so only a
flagged game steps them or writes `interiors` into its save.

## Saving

A save made inside holds `{ room, x, z, facing, back }` under `systems.interiors`, and the player's position in the
save is the doorstep. Loading it with the flag puts the hero back in the room at that spot, coming in from black.
Loading it without the flag ignores the key and the hero stands at the door. A save made while going out, or one
with a bad entry, loads in the world.

## Adding a room

1. Add an entry to `ROOMS` in `rooms.sim.ts`: an id, the name the prompt uses, the region place of its doorstep and
   the doorway's offset from it, the grid, the spawn, the things and the keeper. Add the id to `RoomId`.
2. Keep the grid closed: walls all round and one `D` in the south wall. The first test checks that, and that the
   spawn, the things and the keeper stand on floor.
3. Write the 3D furniture builder in `src/game/views/` and map its grid letters in `WORK_ROOMS` in
   `interior-3d.ts`. Each builder starts at the northwest corner of the matching rectangle of cells.
   Add any new blocking letter to `SOLID` in `rooms.sim.ts`.
4. For the 2D look, paint the picture (below) and set its path in `ART` in `interior-2d.ts`.

Nothing else changes. The door's prompt in the world comes from the entry.

## Shared hooks

None. Every line is in the folders this task owns. The view is found by `boot.ts` like any other view, and it
reaches the rest of the game only through `GameView` and public system APIs:

- `kernel.addPlain` adds the rules.
- `game.systems.interact.nearest` and `act` are replaced with wrappers that call the originals when outside.
- `view.hero.drive` is set while inside and handed back after, keeping whatever was there before.
- `view.claim('interiors', ['use'])` stops clicks from breaking or placing blocks at the doorstep while inside.
- `game.systems.build.setActive(false)` runs each step inside, so build mode cannot draw in the hidden world.
- The class `gb-interior` on `view.root` hides `.gb-beacon`, the waypoint arrow.
- `window.__interiors` is the rules' API, for checks.

## What Astra and Sol need

**Astra, the 3D room.** Dress the Lodge in `src/game/views/interior-3d.ts`. `piece(ch, x, z, front, room)` returns the
boxes for one grid cell. Replace them with richer geometry or props-feature models, keeping each piece inside its
cells, because the rules walk the grid. Keep the south wall low (`FRONT_WALL`), since the camera looks in over it
from the south at 52 degrees. Lights are a hemisphere fill and two point lights (the hearth flickers). Today the
room costs 9 draw calls and 1,992 triangles, since every mesh of one material is merged.

**Sol, the 2D picture.** One PNG per room, 80 pixels a block. For the Lodge that is 13 by 10 blocks, so
**1040 by 800 pixels**, at `public/assets/interiors/lodge-2d.png`. List it in `public/assets/manifest.json` with
the other textures, then set `ART.lodge = '/assets/interiors/lodge-2d.png'` in `interior-2d.ts`. The camera looks
down at 64 degrees from the south. The top row of blocks is the north wall's face, painted standing up. Everything
else is floor and furniture seen from above and a little in front. Paint each piece over the cells the grid makes
solid (hearth `h` cells 1 to 3 of row 1, rack `r` cells 7 and 8 of row 1, bunks `b` cells 10 and 11 of rows 1 and 2,
table `t` cells 3 and 4 of rows 4 and 5, counter `c` cells 8 to 11 of row 5, the door mat `D` cell 6 of row 9).
The characters are drawn on top as sprites, so leave Tamsin's spot behind the counter (around cell 10, row 4) and
the floor clear. The placeholder in `interior-2d.ts` shows the layout.

## Checks

- `bun test src/game/interiors`: 13 tests. In and out returns the same position and facing. The fade blocks
  walking. Walls and the keeper stop the hero. Walking onto the door goes out, also from up to 0.8 blocks to one
  side. E answers only the room. The door refuses mid-conversation and mid-fight. Time goes on inside. A save made
  inside loads back in. A save made while leaving, or a broken one, loads in the world. With the real people
  system, Tamsin is home after the first night and can be talked to inside.
- Browser recordings of door, walk, hearth, Tamsin and out for both looks at low and high:
  `.artifacts/interiors/<look>-<quality>/recording.webm`, with pictures and `report.json` beside each. The high
  runs also save inside, reload the page, continue and check the room comes back.

## 3D look

In Tamsin's Lodge, a kettle hangs over a fire under a limewashed hood with patches of exposed masonry.
Dried hops hang above the arched windows. The spare axes sit on a peg rack beside two made beds.
An open ledger and inkpot face a bench. The lamp embroidered on Tamsin's counter cloth also hangs
above the rack. The long green rug leads to a separate striped mat in the gap in the south wall.
Walking onto that mat takes the player outside.

The Saltgate guild hall sheet supplied the desk and bunks, and Hobb's kitchen supplied the hearth.
The [comparison](../../.artifacts/interior-3d/beside-guild-hall.png) shows the hero just east of the fire,
with Tamsin behind the counter. At [low](../../.artifacts/interior-3d/low.png) the full frame used
5 draw calls and 9,035 triangles. At [high](../../.artifacts/interior-3d/high.png) it used 9 draw calls
and 9,039 triangles. Both pictures use the game camera at 1440 × 900 after skipping to the blessing quest.

## 2D look

The Lodge now has a painted timber-and-plaster room. The hearth lights the oak floor and the woven rug
stays flat underfoot. The axe rack, two bunks, ledger table and service counter sit on their collision
cells, with bare planks behind the counter for Tamsin.

The finished image is `public/assets/interiors/lodge-2d.png`. The manifest lists it under
`interiors.textures.lodge`. The room reads the packaged path on entry. The green mat breaks the south
wall at the walk-out doorway. Run `bun assets-src/interiors/build-lodge.mjs`
to fit the generated paintings to the grid and export the 1040 by 800 PNG. The source images,
layout stencil and prompts are beside that script.

## The Queen's Granary

On the main street, take the right side of the granary's loading steps. The middle of the porch still
gives access to Maren and the wheat buyer. Inside, a brass balance stands on a tally table across
from the sack pallets. Four grain bins line the north wall. Maren keeps count here until scene 22
takes her to the Queen's Hall across Civic Street.

## Gus's farmhouse

The farmhouse with the projecting entry gable stands just east of the bakery on the Lantern Green.
Gus's seed drawers sit between his hearth and his quilted bed. A low table holds four pots of seedlings.
He answers here while he works the nearby field. The farmhouse door is about eighteen blocks from
his field stop, so this room counts him as home within nineteen blocks.

## Wren's kennel cottage

Follow the lane north from the kennel yard and turn east along the front rail. Use the human-sized
entrance under the paw sign. Wren keeps her leads on pegs above a tack chest. Two straw sleeping
bays face the open floor, with feed and water bowls at the end of the bench. Wren answers with her
current forester's dialogue while she is at the kennel.

These doors use the Lodge's E prompt, fade, walk-out mat and return pose. The farmhouse and kennel
doors register only in town layouts that contain their exterior models. Each room uses the existing
keeper conversation and schedule. The painted Lodge stays available with `?interiors=2d`. The three
new rooms use the grid drawing in that mode.

## Town room checks

The [capture sheet](../../.artifacts/rooms/index.html) links the outside, high, low and return pictures for
each doorway. In the built game, E opened each door and each keeper's conversation. Walking south across
the mat returned the player to the same world position and facing. In the rules harness, finishing Maren's
scene 22 inside or on the porch granted twelve wheat seeds and completed the same queen step.

| Room | Low draw calls | Low triangles |
|---|---:|---:|
| Queen's Granary | 5 | 20,529 |
| Gus's farmhouse | 5 | 8,317 |
| Wren's kennel cottage | 5 | 9,516 |

Each count is the whole frame, including the hero and keeper. Five samples from the production build
at 1440 × 900 on the Apple M4 Metal renderer gave the same totals for each room.
