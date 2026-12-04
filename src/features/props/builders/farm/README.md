# Campaign farm parts

Use the prop IDs in the table with `buildProp(id, variant, detail)` for a fixed pose. Variant numbers start at zero in the order shown.

| ID | Registry variants | Live state |
|---|---|---|
| `farmRoofPanel` | clear, occupied | 0 clear, 1 occupied. Thatch keeps one third of its pixels. Posts stay solid. |
| `farmPlankBridge` | span | Deck runs along z. |
| `farmFloodgate` | shut, open | 0 down to 1 raised. The board spans x. Place the feet on the ditch bed. |
| `farmWaterClock` | filling, tipping | 0 to 1 fills and lowers the spout. 1 to 2 tips and drains it. Return to 0 on reset. |
| `farmHatch` | shut, open | 0 shut to 1 open. The slats fold on their hinges. |
| `farmSmallChest`, `farmBigChest` | empty, half, full | Pass goods divided by capacity. Each deposit lifts the lid. The mouth faces +z. |
| `farmChute` | straight, fromLeft, fromRight | Choose the inlet at −z, −x or +x. Every outlet faces +z. |
| `farmChuteFilter` | everything, only, overflow | Place the sign on the same tile with the same yaw as the chute. Its bracket stands beside the outlet. |
| `farmStorehouse`, `farmDen`, `farmJobPost` | stocked, hollow, posted respectively | Front faces +z. |

## Drawing a yard

Call `createFarmPartBatch(parts, QUALITY[level].propDetail, propMaterial)` from `./batch.ts`. Supply the game's material from `createPropMaterial().material`. Place each part at the centre of its tile, at the drawn ground or bed height, with yaw in radians. Use `variant` for a chute's inlet and the filter mode. Use `state` for the initial position of moving parts.

Add `batch.group` to the scene. Call `batch.update(stateAt)` with a function that returns the current state for each placement index. Supply roof occupancy from the farm view. Keep the same array order while the batch lives.

The fixed pieces, roof thatch and floodgate shutters share one mesh. Occupancy changes the thatch alpha. A gate lifts its shutter vertices. Clock parts, hatch slats and chest lids use instance matrices, with one lid geometry for both chest sizes. Call `batch.dispose()` and rebuild after a change to the layout, the filter signs or the detail level. The caller retains the material.
