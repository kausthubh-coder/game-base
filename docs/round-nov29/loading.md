# Loading screen (L1)

Branch `round/loading`. Kausthubh asked to "improve loading screens".

## What a player sees

1. **First paint.** The title's frame: a painted dusk sky over green land, in CSS, with no file to fetch. At the
   bottom left, where the title's buttons will be, a line saying what is happening, a gold percentage, and a thin
   gold bar with a diamond at its head. On a phone the bar sits at the bottom, full width.
2. **Once the game's code runs**, the title's picture (the guild's door) fades in behind the bar. The title then
   opens on the same picture, so the bar is replaced by the title's buttons with no cut to black.
3. **The lines**, in order: Loading the game files, Unpacking the art, Building the world, Setting up the world,
   Painting the land (while the painted land waits for its pictures), Lighting the first frame. The bar reaches
   100% only when the title takes input.
4. **Slow.** If nothing moves for 20 seconds: "Still loading, slower than usual. You can wait, or retry." and a
   navy Retry pill. It clears when the bar moves again.
5. **Failure.** "The game did not load.", one short line of why, and a gold Retry pill with focus. Retry reloads
   the page and leaves the save alone. A failure to fetch the game's code is caught by the page itself.
6. **After Begin.** Until the opening's first picture: the title's picture, dimmed, with a pulsing diamond,
   "Preparing the opening", and the Skip pill showing. Skip works during the wait.

Screenshots are in `.artifacts/loading/`: `before-*` and `after-*` folders, one per viewport and network setting,
each with a picture per stage, the title, the Begin wait and the film's first picture, plus a `video/` folder.
Forced failures are in `after-manifest-desktop-fail`, `after-index-vd-desktop-fail` and `after-desktop-hang`.

## How the bar works

| Stage | Share | Measured by | Cold at 10 Mbps (this Mac) |
|---|---|---|---|
| files | 70% | The page's inline script: the game's code (15% of the stage, its share of the bytes) and every file the built page preloads, counted as each arrives | 4.5 s |
| art | 3% | `loadAssets` progress, then the block atlas and materials (`src/game/shell/art.ts`) | 0.2 s |
| world | 4% | The shell made after the art (`src/game/shell/game.ts`) | 0.2 s |
| views | 17% | Each view installed, the painted land weighted 4, the rest 1 (`src/game/boot.ts`) | 1.0 s |
| frame | 6% | Two frames after boot, and the title's picture decoded (3 s cap) (`src/game/uiview/loading-screen.ts`) | 0.35 s |

The shares are in `src/game/uiview/loading.ts`. The page holds a copy of the files share in `index.html`
(`data-files-share`), and a test checks that the two match. A stage starts where the bar stands when it is entered,
so a stage that ends early or late never makes the bar jump. Boot lets the page paint at most every 50 ms during
the views. The stage marks are `performance.mark('loading:<stage>')`, `loading:title-picture` and
`loading:title-ready`.

## Numbers

All on this Mac (M4, Chrome 157, GPU renderer), served from a local gzip server, one run each unless noted.
They compare two builds on one machine. They say nothing about a Chromebook. The 10 Mbps runs use Chrome's
network emulation (40 ms latency) with the asset worker off, since the worker's own fetches skip the emulation.
A warm visit is the HTTP cache only.

**The bar showed 100% before the title took input:** before, in every run (unthrottled: 100% at about 0.3 s,
title at 1.3 to 1.9 s; 10 Mbps cold: 96% at 4.9 s, title at 6.5 s). After, in no run.

| Title takes input | Before | After |
|---|---|---|
| Desktop, unthrottled, cold / warm | 1877 / 1462 ms | 1995 to 2059 / 1617 to 1950 ms (two runs) |
| Desktop, 10 Mbps, cold / warm | 6463 / 1633 ms | 6525 to 7061 / 1645 to 2191 ms (two runs) |
| Phone, 10 Mbps, cold / warm | 6055 / 1282 ms (older detector) | 6628 / 1861 ms |

These differences are inside the spread between single runs. The after build also waits one more frame before the
title counts as ready: the first frame is drawn behind the screen instead of in front of it.

| Begin to the film's first picture | Before | After |
|---|---|---|
| Desktop, unthrottled, cold / warm | 333 to 431 / 182 to 254 ms (three runs) | 155 / 123 ms |
| Desktop, 10 Mbps, cold / warm | 5912 / 233 ms | 5932 / 170 ms |
| Phone, 10 Mbps, cold / warm | 5900 / 137 ms | 5886 / 122 ms |
| Desktop, 10 Mbps, cold, the game's recorded sounds held back | | 2790 ms |

At 10 Mbps the wait is bandwidth-bound. The first two shots now start at 0.2 s after Begin instead of 1.3 s, but
during the wait the game's own recorded sounds (`core-sound` starts them the moment a game starts) download
3.2 MB alongside the film's 3.7 MB. Held back, the wait drops from 5.9 s to 2.8 s. That change is in
`src/game/views/core-sound.view.ts` and `afterGameFrame` in `src/features/assets/cache.ts`, outside this work.

| `bun tools/load-measure.mjs` (software renderer, to the first move) | Before | After |
|---|---|---|
| Page, gzipped | 2,354 B | 5,187 B |
| First visit, bytes / requests | 6,145,755 / 140 | 6,157,749 / 141 |
| Second visit, bytes / requests | 150,434 / 11 | 160,653 / 12 |

The first visit's second run fetched 19 town models before the endpoint in the after build (6,461,104 / 160). They
load when the camera is near the town, and that run's first move came later. The second visit's extra request is a
manifest fetch that now lands before the endpoint instead of after it. Nothing that blocks the first paint grew
except the page itself.

## Measuring again

`.artifacts/loading/measure.mjs` (not committed: `tools/` belongs to the tooling helper this round) records a cold
and a warm visit with screenshots of each stage, the title, a real click on Begin and the film's first picture:

```sh
bun tools/slot.mjs -- bunx vite build --outDir .artifacts/loading/dist-after --emptyOutDir
bun tools/slot.mjs -- bun .artifacts/loading/measure.mjs --folder .artifacts/loading/dist-after --tag after --throttle 10 --video [--phone]
# --fail <path part>: that file answers 500.  --hang <path part>: it never answers.  --drop <path part>: 404.
```

## Left for later

- Hold the game's recorded sounds until the film's first shots are in (above).
- The built page preloads `ui/title.png` (90 KB), but the title shows `demos/opening/art/title.webp`. The PNG looks unused.
- Fonts are served `no-cache`, so every visit fetches them again (101 KB).
- The stale `bun tools/serve.mjs dist/demos/opening 5849` from 2026-11-11 holds the port `shots.mjs` picks for
  this checkout (port + 1). Pass `--port` or `SHOTS_PORT`.
