# Dark dotted lines cut across Saltgate and the river road

**Severity P3.** Thin dark diagonal lines break up the picture in the open, including parts of the starting town and the road to Hollowmere.

## Steps

1. Start seed 7 on High. Advance Grant day and walk out of the guild gate on the way to the quay.
2. Zoom out enough to see the pavement and the building beside the gate. Walk toward the quay.
3. Check the turf and road on either side of the timber bridge to Hollowmere too.

Expected. Paving, walls and grass have continuous surfaces between their authored edges.

Actual. Long dotted strokes cross the pale paving and the wall. Similar strokes cross the grass next to the bridge. They were visible across several camera positions on the desktop run and again on an independent High bridge fixture. I did not isolate the rendering pass responsible.

[Guild gate and pavement](../../.artifacts/test-game/saltgate-dark-lines.jpg) · [Quayside](../../.artifacts/test-game/saltgate-quay-dark-lines.jpg) · [Bridge approach](../../.artifacts/test-game/high-bridge-deck.jpg)

Replay the desktop inputs in the journal around steps 42–44, or run the `rooms` probe and inspect the High bridge captures. The check is visual.

## Fixed

Fixed in d933e443. The dawn light shafts (`src/features/sky/phenomena.view.ts`) took `pow(1.0 - v, 0.8)`. Across a long quad, the interpolated v comes out a hair over 1. In GLSL, `pow()` of a negative number is NaN, and a NaN pixel blends to black. That draws a thin dotted stroke along each shaft, over whatever lies under it. I found it in the browser by moving objects one at a time to an unrendered layer until the strokes went. Hiding whole groups did not work, because the sky system shows its mesh again every frame. Keeping the base at 0 or over removed the strokes. The same guard is now on the bolt's halo and on the forest shafts (`src/features/painted/shafts.ts`).

Check: `bun test src/features/sky/shader-pow.test.ts` fails on an unguarded base. In the browser, the sharp dark dots over the river by the bridge went from 94 to 17, the same count as with no shafts drawn. [Bridge before](../../.artifacts/fixes-1/lines-before-bridge.png) · [Bridge after](../../.artifacts/fixes-1/lines-after-bridge.jpg) · [Saltgate quay after](../../.artifacts/fixes-1/lines-after-saltgate.jpg) · [Saltgate before](../../.artifacts/fixes-1/lines-before-saltgate.jpg)
