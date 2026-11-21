# Farming Lab

Build an editable patch of the homestead on the farm-directions branch. The lab opens directly on an unfinished branch ditch beside a shaded dry stone. Two spade clicks should make the water reach the rock. A Mossling should walk over, settle and leave a tuft within about five seconds. The player can pick it up or engineer a route to storage.

## Rule matrix

| Layer | Existing implementation | Lab rule and visible result |
|---|---|---|
| Terrain | The world stores blocks and exposes openSky. Machines fill spade holes from level or higher water. The moss-stone check currently searches a box around a fence. | Follow connected, level or descending channel beds from a spring. Only the wet channel and its four banks at reachable height become damp. Leaves and a built roof use the same overhead cover rule. Damp shaded rock develops a visible moss surface. Cutting supply dries it again. |
| Producers | The wild creature engine already has idle, walk and give, but gives directly into a nearby bag. The crop system has wet-soil progress. Wheat content defines four stages and a two-wheat harvest. | A Mossling walks to the first reachable moss bed, rests and sheds there. A loose tuft occupies the bed until cleared. Removing habitat interrupts rest. Wheat needs the same water and open light, grows through its existing stages on an accelerated lab clock, and releases real wheat on harvest. |
| Shared interactions | The campaign farms system calculates rates from named sites. | One roof can help a Mossling while stalling a crop. A fence physically blocks a route. A dry post produces nothing. Count actual produced goods at their origin and track hand versus chest collection separately. |
| Logistics | Machines already store loose goods and collect them in a radius. They lack a current from an arbitrarily edited channel network. | On a bank a tuft stays available by hand. A lower wet channel catches it off the edge and carries it downstream. A collector takes goods at its inlet. Several drop sites can feed one chest. |

## Build and verification

1. Run the headless fixtures through the scenario harness. Use the campaign's coordinate convention, fixed kernel clock, crop content and item IDs. Keep the small flow graph and event history local to the experiment. Positions and recent real production determine the experimental registry.
2. Give the same simulation a standalone browser entry in demos/farming-lab, with instant tools, selectable example layouts, a readable wet stone, an animated Mossling, a loose tuft and tile inspection. The presets place ordinary terrain and tools only. All positions outside them remain editable.
3. Exercise a broken dry fence, an open ditch, a fenced roof with an entrance, and a downhill collector. Interrupt water and shade mid-cycle. Check wheat under both sun and roof, manual pickup, downstream delivery and save/reload. Play from dry ground to first tuft in Chrome.
4. Keep campaign quests, settlement assignments and Heartstone migration for a separate decision after sandbox playtesting.

## Interface between the simulation and the demo

`src/game/farming-lab/lab.sim.ts` exports `createLab(layout?: Layout)`, `WIDTH=10`, `DEPTH=7`, the layout and tool types. Its `use(tool,x,z)` method edits the board, and `step()` advances one kernel step. Inspect a tile with `tile(x,z)` for cover, fixture, height, water, plants, crop stage and flow. The Mossling and field actors expose their positions and current behaviors. Loose goods retain their item, quantity, ID and origin. The totals distinguish production, hand collection, chest delivery and kitchen consumption. Save and load preserve the board, actors, cargo and production history. Starter spring at (0,4), irrigated wheat beside a running ditch ending at (1,3), missing cuts at (2,3) and (3,3), tree-shaded stone at (3,2). Coordinates refer only to fixtures and starter hints.

## Playing the lab

Run `bun tools/demo.mjs dev farming-lab <your checkout port>` and open the printed URL. The first meadow starts with the spade selected. Dig both marked tiles, watch the Mossling settle, then click its tuft. Each meadow keeps its own local save. **Reset** restores the selected example.

To test the same current with wheat, sow on a sunny bank beside the collector ditch, harvest the ripe sheaf and watch it fall into the stream. For a water harvest, sow in a dry level trench alongside a lower wet channel. When the crop ripens, connect the higher trench to the spring. The water uproots the wheat and carries it to the same inlet.

Reproduce the three-design comparison with `bun tools/sim.ts scenarios farming-lab`. Run `bun test src/game/farming-lab` for the dry-fence control, broken water paths, blocked approaches, false collector intakes, crop flushing, save continuity and rolling production records. The prototype groups nearby drop origins with repeated output over two simulated minutes. Collection receipts preserve each good's birthplace.

Run `bun tools/play-farming-lab.mjs <lab-url>` for the browser replay. It records the two digs, arrival, shedding and pickup. It also checks the other layouts, a collector reload and phone-width controls. The clip, screenshots and observed counts land in `.artifacts/farming-lab/`.

## Play the other farm types

The Farm menu includes each of the eleven Act 1 farms. Each example starts with the relevant tool selected. Click the gold tile to try the suggested edit. Watch the creature or follow the loose good, then use Gather to pick it up. You can move a piece with Clear and build a different route. A separate settlement kitchen uses the same ground, harvests and loose goods.

| Open with | First edit | What to watch |
|---|---|---|
| `?farm=starter` | Cut the two marked ditch tiles. | A Mossling settles on the wetted rock and sheds fiber. |
| `?farm=terrace` | Join the two channels. | Water lifts ripe wheat from the beds and carries it to the chest. |
| `?farm=bait` | Plant a carrot on dark ground. | A Burrower tunnels to the carrot, eats it and surfaces with copper. Enclose the bait to see where it surfaces instead. |
| `?farm=thistle` | Add a scratching post beside the thistle route. | The hog brushes against it and drops a quill. |
| `?farm=pit` | Put the waterwheel in the running ditch. | A Gearling rolls toward it, hits the lower rock and drops a spring. An adjacent pusher releases it. |
| `?farm=hedge` | Plant berries on the wet bank. | The fox eats there and brings carrot and sunroot seeds back to its den. |
| `?farm=apiary` | Put a bee box near the flowers. | The bee gathers pollen and brings it to the box, where honey and wax appear. |
| `?farm=pond` | Light the bank near the frog. | The lanternfly flies into reach. The frog catches it and leaves slick. |
| `?farm=trap` | Put a lamp beside the collector. | The fly sheds dust at the lamp. Move the chest away to gather dust by hand. |
| `?farm=roots` | Clear the roof. | The Rootsnare sleeps in the sun and grows a length of vine rope. |
| `?farm=furrow` | Set a post beside Wren’s route. | Bramble turns the soil behind her and rubs a tusk tip loose at the post. Buried brass turns up once when he first ploughs over it. |
| `?farm=kitchen` | Place the stove. | Dax harvests and replants, carries grain to the kitchen, and Hobb bakes the delivered grain into bread. |

Run `bun tools/sim.ts scenarios farm-roster` for the headless examples. Run `bun tools/play-farm-roster.mjs <lab-url>` to click each gold build marker in Chrome and save a picture of its output. The replay clicks the pickup marker for manual farms and waits for chest delivery in the two collector examples.
