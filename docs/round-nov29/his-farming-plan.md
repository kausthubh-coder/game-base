# His farming plan, in his words (pasted 2026-11-21)

Kausthubh pasted this into the farm thread after playing the first farm and saying: "how does one fence make a mob farm? … thats so stupid, we need a better farming system." Kept verbatim except line breaks.

do this first 
1. Make the player build the cause, not a magic flag
Keep Act 1 fast and friction-light, but require 1–2 physical actions where every piece has an obvious job:

    Fix the "fence" mismatch: Right now, a fence implies trapping, while the design notes describe attracting ("Mosslings stop at the first suitable stone they reach"). Either require a small enclosed perimeter (even a tiny 3x3 pen or fencing off a natural rock alcove so it reads visually as a pen), or shift the core action from "place a fence" to "route water from your ditch to a shaded stone + lay down leaf litter/bedding"—making the terrain itself visibly transform (dry stone → damp mossy stone).

    Reuse the ditch: Because the player just dug an irrigation ditch, having them branch a short 2–3 tile channel to wet the shaded stone immediately pays off what they already learned and proves the world's systems connect.

2. Make creature behavior the confirmation UI
Delay the "Pen ready" celebration by a few seconds and let the simulation sell it:

    Once the habitat conditions are met (damp + shaded + bounded/bedded), trigger a nearby Mossling to detect the stone, walk over to it, settle down with a clear animation/emote, and physically shed a tuft of Moss fiber.

    That 5-second sequence teaches the entire farming system without a paragraph of text: I changed the terrain → the creature chose to move here → goods drop right where it settles (which is where I'll eventually put a chest or machine).
No hardcoded farm shapes. A farm isn't a valid zone; it's a working machine made of world rules.

Zero hidden math. Every rule has a visible physical cause and effect in the 2.5D world (water wets tiles, shade cools stone, noise scares mobs, slopes roll entities).

High engineering ceiling. A beginner's ugly, manual setup works right away for Act 1—while an obsessed player can engineer a multi-stage, automated factory using the exact same rules.
The Systemic Farming Architecture: 4 Core Primitives

Instead of coding separate systems for "Mossling Pen," "Wheat Farm," and "Gearling Pit," build four interacting layers that every farm draws from:
1. Terrain & Environment Rules (The Board)

Every tile tracks a small set of real physical states that propagate automatically:

    Moisture: Water ditches wet adjacent tiles; downhill flow carries moisture farther.

    Shade / Light: Trees, cliffs, and player-built roofs cast real shade; open sky gives sunlight.

    Surface & Soil: Stone, tilled dirt, leaf litter, mud, metal grates. Tiles transform over time (e.g., damp + shaded stone grows moss; irrigated tilled soil accelerates crop growth; flooded soil uproots mature crops).

    Elevation & Flow: Water currents push lightweight items and small mobs; ledges act as one-way drop chutes.

2. Creature & Crop Rules (The Producers)

Give every crop and creature 2–3 strict, observable rules (a tiny Priority/Need loop: Needs → Behavior → Output → Disruption):

    Crops: Need water + light/shade; mature into harvestable drops; can be auto-harvested by water flushes, trampling mobs, or assigned NPCs.

    Mobs: Move toward what they want, avoid what scares them, and drop goods when a specific state triggers—not just on a passive timer.

    Trade-offs (what makes engineering fun): Add real constraints like crowding limits, cooldowns that reset faster via specific interactions (e.g., being watered, fed, or moved), or territory conflicts.

3. Cross-System Synergies (The "Iron Farm" Factor)

The best Minecraft farms chain two unrelated mechanics together (like using a zombie to panic villagers into spawning golems). Design Game Base mechanics to collide:

    Mob + Mob: A noisy Gearling rolling past a Mossling startles it into shedding fiber faster—or chases Thistlehogs down a narrow chute.

    Mob + Crop: Burrowers dig toward planted root crops, loosening soil and exposing ores/roots—if you fence the crop behind a barrier so they can smell it without eating it, you get a permanent Burrower lure.

    NPC + World: Residents like Hobb and Dax aren't stat bonuses attached to a menu; they are physical agents with routines (hauling drops to chests, replanting harvested tiles, opening floodgates, or trading/processing goods when stationed near specific workshops).

4. Logistics & Actuation (The Engineering Layer)

Give players simple physical tools to move items, liquids, and mobs:

    Passive: Fences, one-way drop pits, slopes, water channels, bait posts, shade roofs.

    Active (Mid/Late Game): Floodgates (flush an entire crop terrace on a timer), collectors/chests that pull items from water streams, conveyors/gears, and NPC workstations.How This Scales Across Farm TypesFarm ConceptUnderlying Rules (Primitives)V1 (Beginner / Act 1)V3 (Engineered / Optimized)Mossling FiberSeeks damp + shaded stone; sheds fiber when calm; water carries dropped fiber.Dig a 2-tile ditch to a shaded rock; pick up fiber by hand.Roofed multi-stone terrace with water channels flushing shed fiber straight into a collector chest.Irrigated CropsNeeds moisture + sun; high-flow water uproots ripe plants.Dig ditch next to crops; harvest and replant manually.Stepped terrace with a floodgate that washes ripe crops downhill to a collector while Dax replants.Burrower FieldTunnels toward root scent; leaves churned earth/goods at surface exits.Plant bait crops in open dirt; gather what pops up.Bait crops sealed inside stone walls so Burrowers endlessly tunnel around the perimeter into a collection moat.Gearling PitRolls downhill; sparks/drops scrap on hard collisions.Dig a shallow pit to trap wild Gearlings.Sloped loop with bumper walls and water lifts creating a perpetual-motion scrap generator.Settlement / NPCsResidents walk between beds, storage, kitchens, and workbenches.Assign Hobb to the kitchen manually.Compact "trading/crafting hall" layout minimizing walk distance between farm chests, kitchen, and Heartstone.Solving Quests & The Heartstone Without Hardcoded BlueprintsThe reason sites.sim.ts fell into the "one fence post" trap is that checking geometry is rigid. If you check what the player built, you force one exact layout.Instead, switch to Outcome-Based Detection:For Quests (like Hobb's Mossling pen): Don't check hasFence && hasDampStone. Check the simulation event stream: Did a Mossling visit a player-modified tile and produce Moss fiber that the player collected? Now whether the player built a cozy fenced pen, a roofed rock alcove, or a water-flushed trench, the quest legitimately recognizes it.For the Heartstone & Farm Registry: Detect farms dynamically via Spatial Production Clusters. Track rolling production events (goods generated or collected per tile region over the last N minutes). Any area sustaining real output automatically registers as an active farm, and higher engineered throughput directly feeds more energy/value into the Heartstone.Phased Plan: Experiment → Build → Merge Across the GameTo avoid breaking the main game while you iterate on the feel, develop this in a clean, isolated loop before wiring it back into quests and UI.Phase 1: The Sandbox & Rule Matrix (Experimentation)Goal: Prove the rules actually create fun, surprising builds before touching quests or UI.Setup: Create a dedicated sandbox branch and expand your scenario harness (like src/game/scenarios/three-farms.sim.ts) into a Farming Lab with zero quest scripts and instant sandbox placement tools.Scope the vertical slice: Pick just 3 terrain states (moisture, shade, slope/water flow), 2 producers (Mossling + 1 crop), and 2 logistics tools (fences/walls + collector chest or water push).The 3-Design Test: Using only those rules, build 3 wildly different working Mossling farms in the sandbox (e.g., an open irrigated rock, a roofed pen, and a water-flushed auto-collector). If only one layout works—or if a trivial cheese layout beats everything—tune the rules right here.Phase 2: Headless Simulation & Outcome Detection (Core Engine)Goal: Make the simulation deterministic, testable, and decoupled from rigid site checks.Implement core sim modules:Tile-state propagation (moisture, shade, flow) running cleanly in *.sim.ts.Utility/priority AI loops for creatures and NPCs (with inspectable state tags like SEEKING_DAMP_STONE, SETTLED, STARTLED, HAULING).Physical item drops that respect water flow and collector pickup radii.Replace site validation: Refactor src/game/farms/sites.sim.ts so it shifts from blueprint scanning to production/event tracking (logging real drops, collections, and sustained rates per region).Automated sim tests: Add headless simulation tests that run layouts for N ticks and assert throughput:Broken layout (just 1 fence on dry stone) → 0 fiber.Starter layout (ditch + shaded stone) → ~X fiber.Engineered layout (roofed + water flush + collector) → ~3X fiber.Phase 3: Diegetic Feedback & Playtest Verification (Readability)Goal: Ensure a brand-new player can understand why something works without a wall of tutorial text.World visuals: Make every rule readable at a glance—darkened wet stone, visible shade cast, creature emotes/postures (sniffing, settling, startled), and a lightweight Inspector / Examine lens showing a tile's states (Damp ✓, Shaded ✓) or a mob's current thought ("Looking for damp shade").Browser playtest (verify-game): Drop into the sandbox with minimal hints. Verify that changing terrain visibly triggers creature movement within a few seconds, making cause-and-effect unmistakable.Phase 4: Merge Back Into Campaign, Quests & SettlementGoal: Roll the proven engine across the real game without regressions.Rework Act 1 (quests.ts, moss-pen.sim.ts): Update A kitchen for Hobb so the steps teach observation and experimentation:Watch a wild Mossling interact with natural damp shaded stone (or inspect it).Recreate/modify a spot near the homestead (e.g., route water from the ditch you just dug, or add shade).Watch a Mossling arrive and shed fiber, then collect it.Wire up NPCs & Heartstone: Connect the new production-cluster tracker to the Heartstone progression bar, and update Hobb/Dax assignments so they act as physical helpers in your layouts rather than static menu slots.Expand the roster: Port the Burrower bait field, Thistlehog run, Gearling pit, and irrigated terrace scenarios onto the exact same primitive engine, then strip out the deprecated one-fence validation code.
## Why We Are Redesigning

Playtesting on `t3/improve-farm-directions` showed that UI tutorials cannot fix an arbitrary validation rule. Because a single fence post near naturally occurring damp shaded stone satisfied the Mossling pen check (without enclosure, roof, or water routing), players first thought the pen had failed, and then rejected the mechanic once they realized one post counted as a farm.

We are replacing **hardcoded blueprint/zone detection** with **emergent simulation primitives**—inspired by the composability and engineering depth of Minecraft farms (iron farms, villager halls, flush crop farms, mob contraptions), but with **clear, readable physical rules** rather than opaque exploits.

---

## Target Design Direction: Legible Emergent Farming

A farm should not be a hardcoded site class. It should be **any player-built layout that harnesses interacting world rules** to direct crops, creatures, terrain, items, and NPCs into sustained production.

### Core Architectural Layers

1. **Terrain & Environment States (The Board)**
   - Composable tile states that propagate physically: **moisture** (from ditches/water), **shade/light** (trees, cliffs, player-built roofs), **surface/soil state** (dry stone → damp mossy stone, tilled/irrigated soil, leaf litter), and **elevation/flow** (water currents pushing items/small mobs, one-way drop ledges).
2. **Creature & Crop Rules (The Producers)**
   - Each producer follows 2–3 strict, observable rules (*Needs → Behavior → Output → Disruption/Constraint*).
   - Outputs drop physically in the world where the behavior resolves, rather than abstractly spawning from a zone trigger.
   - Include meaningful engineering trade-offs (crowding, cooldown resets via stimuli, territory/pathing constraints) so layout optimization actually pays off.
3. **Cross-System Synergies**
   - Design rules so unrelated mechanics can be chained by clever players:
     - **Mob + Mob:** e.g., noisy/rolling Gearlings startling Mosslings or herding Thistlehogs.
     - **Mob + Crop:** e.g., Burrowers tunneling toward scent of root crops fenced behind stone barriers.
     - **NPC + World:** Residents (Hobb, Dax, etc.) acting as physical spatial agents (hauling, replanting, operating stations) where layout proximity matters.
4. **Logistics & Actuation**
   - Passive tools (fences, walls, ditches, roofs, slopes, bait posts, drop chutes) and later active tools (floodgates, water-stream collector chests, conveyors/gears) that scale a simple Act 1 manual setup into an automated multi-stage farm.

### Outcome-Based Detection (For Later Campaign Integration)

When merging back into quests and the Heartstone, replace geometric site scans (`sites.sim.ts`) with **outcome-based detection**:
- **Quests:** Validate actual simulation events (e.g., a creature responded to player-modified terrain and produced collectible goods), allowing multiple valid player solutions.
- **Heartstone / Farm Registry:** Detect active farms dynamically via **spatial production clusters** (rolling output/collection rates per region) rather than fixed blueprints.

---

## Phased Execution Plan

### Phase 1: Rule Matrix & Farming Lab Sandbox *(Start Here)*
1. Audit existing simulation primitives in `src/game/farms/`, terrain/water systems, entity AI, and `src/game/scenarios/three-farms.sim.ts` to see what already exists vs. what needs extending.
2. Produce a concrete **Phase 1 Rule Matrix** before writing code, scoped to a tight vertical slice:
   - **3 terrain states:** moisture, shade, water flow / slope.
   - **2 producers:** Mossling + 1 crop (with clear AI/growth states and physical drops).
   - **2–3 logistics/build tools:** fences/walls, shade/roofing or water channels, and a collector chest (or water-flush collection).
3. Create an isolated **Farming Lab sandbox** (new branch off current work, extending the existing scenario harness with zero quest scripting and fast build/placement tools).
4. Pass the **3-Design Test**: prove that at least 3 distinct player-engineered layouts work using only those shared rules (e.g., manual irrigated shaded stone, roofed pen, water-flushed auto-collector), while a degenerate "1 fence post on dry stone" produces zero output.

### Phase 2: Headless Sim Tests & Core Refactor
- Keep all simulation rules deterministic in `*.sim.ts`.
- Add automated headless sim tests asserting throughput tiers across layouts (broken layout = `0`, starter layout = baseline, engineered layout = meaningfully higher output or hands-free collection).
- Prototype the outcome/production-cluster tracker cleanly alongside (not yet deleting) `sites.sim.ts`.

### Phase 3: Diegetic Readability & Browser Verification
- Make cause-and-effect unmistakable without tutorial walls: visible wet/shaded tile states, clear creature state cues/animations (seeking, settling, shedding, startled), and a lightweight inspect/examine readout for tile conditions and mob state.
- Run a real browser check to verify that modifying terrain visibly triggers creature response within seconds.

### Phase 4: Merge Back Into Campaign *(Deferred Until Sandbox Proves Fun)*
- Rework Act 1 **A kitchen for Hobb** (`quests.ts`, `moss-pen.sim.ts`) around observation → terrain modification → creature response.
- Wire spatial production clusters into Heartstone progression and Hobb/Dax resident routines.
- Port Burrower bait field, Thistlehog run, Gearling pit, and irrigated terrace onto the same primitives, then remove legacy one-fence validation.

---

## Immediate Instructions for Next Agent

1. Read `AGENTS.md` and all files listed in **Reference Artifacts** to understand the exact architecture, tick loop, tile model, and scenario runner.
2. Write out a concise, codebase-grounded **Implementation Plan & Rule Matrix** for Phase 1 (mapping our 4 primitive layers onto the repo's actual modules and noting any gaps/decisions needed).
3. Once the plan is solid (or confirmed if major architectural trade-offs appear), create the isolated **Farming Lab sandbox**, implement the vertical slice primitives, and verify it with both headless simulation tests and a live browser check.

---

## Suggested Skills

Invoke the `Skill` tool for the following skills during this work:

- `make-feature` — when implementing the new simulation primitives, Farming Lab sandbox scenario, and (later) outcome-based farm tracking or quest updates.
