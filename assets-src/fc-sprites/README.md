# Farming campaign sprites

The farm pose sheets use the same frames, anchors and world heights as the existing creatures. Each state holds one front or three-quarter drawing. Use the base sheet's `walk` for Go. Use `settle`, `give`, `seek`, `rest`, `startled` and `blocked` from these sheets.

| Creature | Farm sheet | Base sheet |
|---|---|---|
| Mossling | `mossling-farm` | `mossling` |
| Thistlehog | `thistlehog-farm` | `thistlehog` |
| Gearling | `gearling-farm` | `gearling` |
| Burrower | `burrower-farm` | `burrower` |
| Fox | `fox-farm` | `fox` |
| Bees | `bee-farm` | `bee` |
| Lanternflies | `lanternfly-farm` | `lanternfly-world` |
| Frogs | `frog-farm` | `frog` |
| Rootsnare | `rootsnare-farm` | `rootsnare-calmed` |
| Bramble | `boar-farm` | `boar-calmed` |

The `farm-cues` atlas contains `farm-need-water`, `farm-need-shade`, `farm-need-sun`, `farm-need-light`, `farm-need-quiet`, `farm-need-food` and `farm-need-room`. Use `farm-take` alongside a good for a blocked collection. The separate `farm-startle` and `farm-give-puff` marks can follow the actor while it jumps or drops a good.

The atlas also adds `carrot-seeds` and `sunroot-seeds`. Lookup the remaining goods by their existing IDs: `act1-moss-fiber`, `act1-wheat`, `act1-quills`, `act1-copper`, `act1-gear-spring`, `act1-frog-slick`, `act1-honey`, `act1-wax`, `act1-glow-dust`, `act1-vine-rope`, `act1-tusk-tip`, `act1-old-brass` and `act1-bread`.

## Body meters

| Meter | Cells in `farm-meters` | Placement |
|---|---|---|
| Gearling winding | `farm-key-upright`, `farm-key-diagonal`, `farm-key-sideways` | Place the stem at the farm pose's collar. Hold upright when wound. The original directional walk frames have their own key. |
| Thistlehog quills | `farm-quill-left`, `farm-quill-up`, `farm-quill-right` | Fan up to six pale quills outside the green coat. Add the inner three first. |
| Rootsnare vines | `farm-vine-left`, `farm-vine-back`, `farm-vine-right` | Place one to three low vine pieces at the foot of the pod. Space the ends so each vine can be counted. |

The body meter examples at the bottom of the contact sheet show where the pieces join the sprite. The Gearling's held poses leave the collar free for the key. The moving Gearling still uses the keyed walk.

## Art checks

The three small creatures keep the finer pixel density of their existing sheets. The art style's small-creature range records that exception. The other creatures use the standard limits. Rootsnare uses the calmed sprite's rust and ochre palette. The base Rootsnare in the art contract has a different colour distribution, so the farm sheet is listed with the alternate palettes.

Run these from the repo root.

```sh
bun assets-src/fc-sprites/build.mjs
bun assets-src/fc-sprites/contact.mjs
bun tools/verify-assets.mjs
```

The contact sheet is `.artifacts/fc-sprites/sheet.png`. It uses the lab's sprite scale at 1280 × 800 and places each held pose beside the original idle and Go frames. The generation prompts and selected inputs are in `provenance.json` and `sources/`.
