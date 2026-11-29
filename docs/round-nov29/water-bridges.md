# Water and bridges

**PASS** on the requested cameras and budgets.

The road into Hollowmere now crosses the Mere on a timber trestle. At the homestead, a ditch fills with a continuous strip of water from pond to field. The pond keeps its green shallows and the river carries short ripples downstream past the quay.

## What caused the artifacts

| What showed up in the game | Cause and change |
| --- | --- |
| The town crossing looked like a floating staircase from the bank | Its only visible deck was a diagonal strip of square collision blocks. A fitted timber model now spans those cells with individual boards, longitudinal beams, rails and braced piles cut to the bed. The existing blocks still carry the player at y=20. Board tops stand 0.025 m proud of them to avoid coplanar surfaces. Breaking a deck block reveals the surviving voxels, and repairing it restores the model. |
| Boards or bars seemed to cross a wet ditch | The machines view put a north–south trough on every wet cell, including east–west runs. Filled cells now use the water surface drawn over their excavated bed. Dry pits retain their prop. |
| The pond and ditch had a solid white outline | The painted shader drew nearly opaque white foam all the way to its discard threshold. A short fade in shallow water reveals the terrain. Broken, translucent foam replaces the hard contour. |
| The same bright streaks slid across rivers, ponds and excavations | The old shader translated a stretched texture in fixed world axes. The new water vertices carry the nearest downstream river tangent, including dredged basins. Connected wet holes take their direction from a breadth-first walk from neighbouring water. Short, irregular crests move with that field. Still pools ripple slowly. |
| Block-water falls scrolled upward | In the block view, positive vertical advection moved the surface pattern up the wall. Falling sides now use negative vertical velocity. Both water shaders evaluate ripple falloffs with ordered smoothstep edges. |
| The little valley footbridge had thin rails and exposed board ends | New cross-sills carry the two stringers. Braces join the posts to the lower rail. Crossboards have a small seam and run their grain across the span. It uses 288 triangles of its 300 allowance. |
| The Pump House bridge rail seemed detached from its flags | The turned balusters started above the top of the slabs. They now seat on continuous stone sills. The arch sides sit just inside the flag edges, with clearance between courses. The model uses 2,272 of its 2,500 triangles. |

The river current hookup is in `src/game/views/world-painted.view.ts` lines 27–28 and 142–144. The road crossing hookup is in `src/game/views/world-landmarks.view.ts` lines 30–33, 339–361 and 382–386. The builder is in `valley.ts`. The regional crossing adds one mesh with 1,500 triangles on seed 41.

## Camera comparisons

The full PNGs and one feature-cost JSON file per shot are in [before](../../.artifacts/water-bridges/before) and [after](../../.artifacts/water-bridges/after). Each filename is the view below followed by its quality, for example `profile-high.png`. The contact sheets include the road or sluice concept for scale and material comparison.

- [Low before](../../.artifacts/water-bridges/before-low.jpg) and [low after](../../.artifacts/water-bridges/after-low.jpg).
- [High before](../../.artifacts/water-bridges/before-high.jpg) and [high after](../../.artifacts/water-bridges/after-high.jpg).
- [Medium and ultra river and ditch](../../.artifacts/water-bridges/other-tiers.jpg).

Each cell below gives whole-scene **draw calls / triangles** for one captured frame. The before and after builds use seed 41, clear noon, a 1,024 × 640 viewport and the Apple M4 Metal renderer. The camera positions, angles and settle steps come from [the shot script](../../tools/water-bridge-shots.mjs). Nearby scenery streams in asynchronously, especially at low quality. The JSON beside each PNG records what drew in that frame.

| View | Low before | Low after | High before | High after |
| --- | ---: | ---: | ---: | ---: |
| Town quay | 62 / 88,725 | 63 / 88,727 | 80 / 204,968 | 80 / 204,966 |
| Homestead pond | 58 / 89,584 | 57 / 89,691 | 93 / 269,789 | 93 / 269,789 |
| Ten-cell dug ditch | 52 / 104,915 | 62 / 121,675 | 85 / 294,557 | 83 / 293,997 |
| Town bridge, along the deck | 57 / 115,354 | 69 / 131,718 | 102 / 327,258 | 103 / 328,788 |
| Town bridge, from the side | 53 / 90,306 | 55 / 91,256 | 87 / 263,256 | 88 / 264,795 |
| Valley footbridge kit | 63 / 119,106 | 63 / 119,202 | 91 / 287,853 | 91 / 287,949 |
| Lower Pump House, in the room | 33 / 19,977 | 34 / 20,363 | 47 / 40,933 | 47 / 41,317 |
| Trench bridge kit | 51 / 99,776 | 62 / 118,419 | 92 / 286,887 | 92 / 287,149 |

The limits are 80 calls and 150,000 triangles at low, and 150 calls and 400,000 triangles at high. All paired captures fit. The ditch fixture uses the spade action and requires ten wet holes. The two kit shots use the debug door to stand the model on the meadow. The town and Pump House shots use the placed models.

## Checks and scope

- All six fixed scenes pass. The full verifier first flagged the river at 3.42% changed pixels. I inspected and approved only that scene. Its repeat differed by 0.01%. The other eight parts of the verifier passed, including the browser recordings. [Final scene log](../../.artifacts/water-bridges/shots-final.log).
- Both current tests pass, including an elbow dug from the far end. All 68 prop tests pass. The full game check passes with 1,459 tests, plus 14 Convex tests.
- The asset verifier passed all ten checks. Its existing warnings cover the UI kit manifest documentation and Aldric’s portrait ledger.
- The place checker has no `bridge` entry on either revision. The town check reports zero errors and warnings. Its coordinate probe at (109, −199) reads bed 15 and water 18 on both builds. In the real game, the deepest modeled feet reach y=14.70. Removing and replacing a deck block hid and restored the model. All 60 expected deck cells held real planks on seeds 1, 7, 41 and 798.
- The original beta report did not specify a camera and frame for flicker. These matched free-camera and game regression shots cover the visible symptoms. This work did not include physical phone or Chromebook playback, or an earned story replay. The original town-quay fixture has people standing over the water in both revisions.
- I chose the home kit’s warm timber trestle for the road into town. The stone-arched civic bridge from the Hollowmere vista was the other option. The timber deck follows the width and height of the existing walking surface.

Implementation commits: `a9aaf0bb` for the currents, `f54b3e57` for the bridges and `0dd2ab20` for ripple shaping and the quay. The fixed-camera script is `ff870cc5`. The river reference is `7f1c48b8`.
