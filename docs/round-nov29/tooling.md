# Lighter tools, less memory (T1, 2026-11-29 and 30)

Kausthubh asked the tools to "take less memory" and not to "take too much of the Mac mini's resources". The Mac
mini has 16 GB and runs several agent threads at once. This page has what each common job cost before and after,
what the game holds in Chrome, and who owns what is left. Branch `round/tooling`.

## How it was measured

`bun tools/measure-job.mjs <label> -- <command>` runs a job and samples the process table every 250 ms. It follows
every process the job starts, including the play session, which detaches. It records:

- peak memory, the resident size summed over those processes (Chrome's processes share pages, so the sum is high,
  but the same sum compares fairly),
- the Chromes started, counted by their browser process (headless Chrome runs its helpers from the same binary with
  a `--type` flag, which the first version of the meter counted as Chromes),
- the servers started,
- the bytes of files the job wrote under `.artifacts/`, `dist/` and `dist-*/`,
- what was still running two seconds after the job ended.

`bun tools/game-memory.mjs` measures the game in Chrome, at 1366 by 768. For each level it opens the title, then a
new game in the town square, then plays for ten minutes (walking between the spawn, Gus's field, the river bank and
the town square with the clock running) and measures the town square again. It reads the JS heap through CDP after
a forced garbage collection. "Arrays" is the ArrayBuffers outside the heap, which hold geometry and pixels.
Graphics memory is counted by wrapping WebGL. Every texture, buffer and renderbuffer is added up from the sizes the
page gave it, mipmaps included, and taken off when deleted. The scene is also walked to name the holders. The
before and after runs served two fixed builds made from the same commit, one with the old `assets.view.ts`.

All numbers are from this Mac (M4, Chrome 157, graphics chip). No frame rate was measured (AGENTS.md rule 7).

## Part A: the tools

| Job | Time | Peak memory | Chromes | Builds | Written to disk | Left running |
|---|---|---|---|---|---|---|
| `bun run check`, before | 38.5 s | 1,463 MiB | 0 | 0 | 0 | 0 |
| `bun run check`, after | 31.9 s | 1,789 MiB | 0 | 0 | 0 | 0 |
| `bun tools/shots.mjs all --check`, before (2 runs) | 23.9 to 25.9 s | 1,970 to 1,990 MiB | 1 | 1 | 42.7 MiB, 748 files | 0 |
| shots, after, no build yet | 24.7 s | 1,967 MiB | 1 | 1 | 42.7 MiB, 749 files | 0 |
| `play.mjs start`, `look`, `stop`, before (3 runs) | 10.9 to 13.1 s | 1,699 to 2,081 MiB | 1 | 1 | 39.8 MiB, 739 files | 0 |
| play, after, build already made | 9.1 s | 1,893 MiB | 1 | 0 | 1.2 MiB, 5 files | 0 |
| `bun run verify`, before (3 runs) | 220 to 243 s | 2,338 to 2,973 MiB | 6 | 5 | 223 MiB, 3,875 files | 0 |
| `bun run verify`, after, no build yet | 209 s | 2,972 MiB | 6 | 1 | 68 MiB, 935 files | 0 |

What got lighter:

- **One build where there were five.** A verify built the game into `dist/`, `.artifacts/shots/site`,
  `.artifacts/play/site`, `dist-build` and `dist-drag`, 40 MB and about 740 files each, and nothing removed them.
  Every tool that serves the game now asks `tools/lib/build.mjs` for the checkout's build. It lives in
  `.artifacts/builds/<stamp>`, where the stamp covers every build input (src, public, index.html, the Vite config
  and asset plugin, the lock, the env files). The same stamp reuses the folder, so a second job after no edit
  writes nothing. A changed file makes a new folder, so a session serving the old one keeps working, and only the
  newest two stay. Verify wrote 223 MiB before and 68 MiB after; a play session with the build made wrote 1.2 MiB
  instead of 40. The build itself takes about one second with Vite 8, so time barely moved.
- **No new Chrome or check without room.** `launchChrome` and the slot queue wait while free memory (what
  `memory_pressure` prints) is under 35% or free disk under 3 GB, print `room: ...` with the reason, and look
  again every 30 s. After ten minutes they go ahead with a warning rather than hang a job. Inside a held slot they
  warn and do not wait, since the slot already waited. `ROOM_MIN_FREE`, `ROOM_MIN_DISK_GB`, `ROOM_MAX_WAIT` and
  `ROOM_SKIP` tune it. This is the round's "run memory_pressure first" rule, as code.
- **Forgotten processes stop by themselves.** A play session with no command for 30 minutes stops (`--idle`).
  `tools/serve.mjs` stops after 12 hours with no request (`SERVE_IDLE_HOURS`). On 2026-11-29 a play session left
  by a killed verify held its Chrome and server until stopped by hand, and two static servers had run for 17 days
  for checkouts that no longer exist.
- **Seeing and freeing what is left.** `bun tools/leftovers.mjs` lists the game's servers, play sessions and
  headless Chromes on the machine with age, memory and checkout; `--stop` stops this checkout's. `bun tools/clean.mjs`
  removes builds the tools make again (`--yes`), and `--every-checkout` reports every checkout. It never removes a
  named `dist-<name>` (the beta's immutable runtimes) or a folder a running process names. The doctor has a `room`
  line with free memory and disk, the size of `.artifacts` and this checkout's leftovers.

Not lighter:

- **Peak memory.** It is one Chrome with the game, 1.6 to 2.1 GB of the peak, and the job's other processes. It
  varies by 600 MiB between runs of the same code, more than any change here, so no claim is made about it.
- **`bun run check`.** Its peak is `bun test src`, one process at 1.4 to 1.8 GB in three runs of the same code.
  `bun test --smol` doubled its time (32 s to 66 s) and lowered the peak by about 120 MiB, so it was left as is.
  The sprite tests load every sheet and pack the 128 MB atlas several times; that is where to look next (owner:
  `src/features/sprites` tests).
- **Chromes per verify.** Six, one after another: shots, the replay session, two `check-eyes` sessions, build mode,
  the camera drag. Never two at once. They could share one Chrome only by rewriting the tools as one program.

What is left on the machine, for the coordinator (none of it is T1's to remove):

| What | Size or age | Owner |
|---|---|---|
| `.artifacts` over all 15 game checkouts | 17.1 GB, of which `act1` 10.3 GB, `act1-beta-release` 4.1 GB, main 1.8 GB | each checkout's agent; mostly pictures and film frames in evidence folders, and 527 MB of builds `clean.mjs` can remove |
| static server pid 2561 for the removed `experiment` checkout | 17 days | nobody; safe to stop |
| static server pid 60147 for the removed `lab-opening` checkout | 17 days | nobody; safe to stop |
| servers for `act1-beta-release`, `~/box/jobs/farming-lab`, `~/box/jobs/sprite-meadow`, the handbook | 8 to 18 days | serving previews on purpose; leave unless their owner says |

## Part B: the game

At the title, in the town square, and in the town square after ten minutes of play. One run per side; these are
allocation sizes and repeat to the tenth of a MiB.

| Level | Scene | JS heap | Arrays | Graphics memory | of which textures / buffers / renderbuffers |
|---|---|---|---|---|---|
| low | title | 23.1 → 23.2 MiB | 330 → 202 MiB | 285 → 285 MiB | 236 / 38 / 11 |
| low | town | 24.7 → 24.7 | 331 → 203 | 285 → 285 | 236 / 38 / 11 |
| low | town after 10 min | 27.7 → 27.8 | 336 → 208 | 289 → 289 | 236 / 42 / 11 |
| high | title | 24.0 → 22.7 | 352 → 224 | 384 → 384 | 274 / 48 / 63 |
| high | town | 24.7 → 24.7 | 359 → 231 | 389 → 389 | 274 / 53 / 63 |
| high | town after 10 min | 27.8 → 28.0 | 364 → 236 | 393 → 393 | 274 / 56 / 63 |

Chrome's own processes at the title, low, three runs per side, alternating: 1,688 to 1,699 MiB before and 1,563 to
1,565 MiB after. The page's renderer process went from 911 to 913 MiB to 783 to 786 MiB.

**The fix (`src/features/assets`).** The sprite atlas copies all 78 sprite sheets onto two 4096 by 4096 pages,
128 MiB, and kept that copy in JS for the life of the page, though three.js reads it only when it sends the
texture. It now drops the copy once three.js has sent it (`texture.onUpdate`) and packs the pages again from the
sheets if three.js ever sends them again. The decode canvases also give back their pixels as soon as they are read.
128 MiB less at every scene and both levels, about 130 MiB less for Chrome as a whole. Graphics memory is the same.

**No leak.** Ten minutes of play adds 4 to 5 MiB of arrays and 3 to 4 MiB of graphics buffers at either level.

**Who holds the rest.** In the town at high, after the fix:

| Holder | Memory | Owner | What would help |
|---|---|---|---|
| Sprite atlas on the graphics chip | 171 MiB (two 4096 pages, mipmaps a third of it) | `src/features/assets` packs it; `src/game/shell/art.ts` loads every sprite at boot | Load only the sprites a region uses; at low, `spriteFilter: 'nearest'` (passed by `art.ts`) saves the 43 MiB of mipmaps but may sparkle far crowds. The three stag sheets are 1536 by 1152 each, 20 MiB together |
| Sprite sheets in JS | 114 MiB | `src/game/fightview/figures.ts` makes its own textures from `asset.pixels`; variants recolor from them | If the fight view drew from the atlas, the sheets could go after packing |
| Render targets and edge smoothing | 63 MiB of renderbuffers at high (11 at low), and about 73 MiB of textures outside the scene: shadow map, post passes | `src/features/post`, `src/features/sky`, rows `msaa` and `shadowMap` in `src/content/quality.ts` | High draws 4 samples (medium 2, ultra 8); 2 at high would halve its renderbuffers |
| Geometry kept in JS after upload | city 16.6 MiB, landmarks 13.2, land 6.9 at high | `src/game/views/world-city.view.ts`, `world-landmarks.view.ts`, `src/features/world` | Static geometry can drop its arrays after upload, as the atlas now does |
| Everything else in the scene | under 10 MiB each: town models, Saltgate, trees, grass | each view | nothing first |

On a 4 GB Chromebook the game's page is the whole budget. With the atlas fixed, the next biggest single wins are the
sprite atlas on the graphics chip and the sprite sheets in JS, together about 285 MiB.

## What was not checked

- Peak memory per job was not compared: run-to-run spread is larger than the changes.
- The tools still building their own `dist-<name>` (the beta chapter replays, `ui-shots`, `props-beside` and other
  one-off shooters) were left alone: the beta's replays rely on immutable named runtimes.
- The idle stops were tested by their rules, not by waiting 30 minutes or 12 hours.
- Nothing was measured on a Chromebook or on Windows.

## Commands

| Command | What it does |
|---|---|
| `bun tools/measure-job.mjs <label> -- <command>` | What one job costs: peak memory, Chromes, servers, disk, leftovers |
| `bun tools/game-memory.mjs [--quality low,high] [--minutes 10] [--dist <folder>]` | The game's memory at the title, the town and after play |
| `bun tools/build.mjs [--fresh]` | The checkout's shared build; prints its folder |
| `bun tools/leftovers.mjs [--stop]` | What of the game runs on the machine; stops this checkout's |
| `bun tools/clean.mjs [--yes] [--journals 7] [--every-checkout]` | Removes builds the tools make again |
