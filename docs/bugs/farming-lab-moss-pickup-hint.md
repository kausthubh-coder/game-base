# The moss lesson leaves the first pickup unexplained

On `cc585715`, open an unbuilt Mossling stones lesson at 390 px wide. Click the gold Dig tile and wait for the counter to say 1 made and 0 in the bag or a chest.

The guide still says "Watch the moss fiber come. Load V2 or V3 to see the better builds." The Mossling sits on the stone where the loose fiber appears. The small drop is hard to pick out under the creature. The first-time player has to find Pick up in the lower tool rows and guess where to use it.

Seen by hand and reproduced in the touch controls probe. By hand, choosing Pick up and clicking the Mossling's stone took the first fiber into the bag. The guide text still stayed on "Watch." The wheat lesson gives an explicit pickup hint and marks the first ripe crop.

[At the first drop](../../.artifacts/test-lab-2/phone-moss-produced-repeat.png) · [Picked up by hand](../../.artifacts/test-lab-2/phone-moss-pick-result.png)

Fixed in e8f62113. Until the first good is in the bag or a chest, the guide marks a lesson good that lies still on land and says "A moss fiber is loose. Use Pick up on the gold tile to take it." Once it is picked up, the guide goes back to "Watch the moss fiber come. Load V2 or V3 …". Goods that roll, float or are held never ask (`waitHint` in `src/game/farming-lab/guide.sim.ts`). Tests: "Mossling V1: the first loose fiber is the gold tile" and "every lesson's V1 asks to pick up only goods that lie still on land". `controls` plays it at 390 px: hint, Pick up on the gold tile, 1 in the bag, then the closing line. Pictures: `.artifacts/fixes-2/before-phone-moss-first-drop.png`, `.artifacts/fixes-2/after-phone-moss-first-drop.png`, `.artifacts/fixes-2/phone-moss-pickup-hint.png`, `.artifacts/fixes-2/phone-moss-picked-up.png`.
