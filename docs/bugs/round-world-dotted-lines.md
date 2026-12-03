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
