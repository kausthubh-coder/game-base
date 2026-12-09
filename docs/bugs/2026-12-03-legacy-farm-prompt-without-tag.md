# Old farms still offer an interaction after their tag disappears

Continuing the earned Echo save from commit f2b3f07c and walking to the bee
boxes shows “Look at the bee boxes”. The desktop high capture has no visible
farm tag. Continuing the uphill pit save from 229a994b produces the same
mismatch for the active spring farm on arrival and after all four camera turns.

The farm tag now iterates the board's counted farms. These older saves keep
their farm records in the legacy system and have no board production history.
The prompts and panels still read those records. A newly counted campaign farm
does show the tag, including its good, rate, pips and hands-free status.

The FC-S9 evidence contains the byte-for-byte saves under
`.artifacts/fc-s9/historical/`. On the production build, run
`tools/check-presentation-layout.mjs` with PRESENTATION_INPUT set to that
folder and PRESENTATION_URL set to the game URL. For the pit, run
`tools/check-uphill-labels.mjs` with `--save` pointing at its
`middle-pit.save.json`, the same build, and the checkout's reserved port.

The first failure is recorded in `.artifacts/fc-s9/presentation/report.json`.
The pit captures and the active farm id are in `.artifacts/fc-s9/uphill/report.json`.
