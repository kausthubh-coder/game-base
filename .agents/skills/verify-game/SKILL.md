---
name: verify-game
description: Prove a change to the game works by running the checks and playing the real game. Use before saying any task in this repo is done, after a bug fix, and when a check fails and you need to know which one to run.
---

# Verify the game

```sh
bun run verify            # every part but the slow ones, about two minutes
bun run verify --full     # the slow browser plays too
bun run verify shots play # only the parts named
bun run verify --list     # the parts
```

Each part prints `pass`, `skip` or `FAIL`. A failed part names its log in `.artifacts/verify/`. Run it before your change and after: every part that passed before passes after.

## Which part for which change

| You changed | Run | Then play |
|---|---|---|
| A `.sim.ts` rule or content in `src/game/content` | `check`, `bots` | The scenario for that rule, or write one (`features/rules.md`) |
| A view, a shader, a panel, anything drawn | `check`, `shots`, `play` | The place in a browser, and look at the screenshot (`features/browser.md`) |
| A scene, the camera, the stage view, or a model that can stand between the camera and the hero (trees, houses, landmarks) | `check`, `sight` (`bun tools/play-sight.mjs`, `--only 12,16` for a few scenes) | Look at `.artifacts/sight/`: each scene's first line, and every line with `--shots` |
| The fight lab: `src/game/fight`, `src/game/fightview`, `views/lab-fight.view.ts`, `content/fight.ts` | `check`, `bun tools/fight-sim.ts` | Each weapon against each beast by the bot, the companions, two beasts, the traps, the `--keys` fights and `--card` in a browser (`features/fight-lab.md`) |
| `server/` (the Worker) or `wrangler.jsonc` | `check`, `build` | `bun run deploy --dry-run` |
| `convex/`, `src/features/account`, or anything a system saves | `check`, `cloud` | `features/account.md`; look at `.artifacts/cloud-save/` |
| An asset or `manifest.json` | `assets`, `build`, `shots` | The `verify-assets` skill |
| A tool in `tools/` | `tools`, and the part that uses the tool | |
| `package.json`, `vite.config.ts`, the build | everything, with `--full` | |

For story chapters and earned progression, use `verify-chapter` before the long replay. Chapter acceptance supplements these regression checks. The supported first-half beta ends at Lamp Gallery. Run the fresh chain in `docs/beta-replay.md`, then set `BETA_REPLAY_REPORT` to its accepted report for `bun run verify --full`. The `beta` part checks all retained inputs, outputs, audits and runtime identity. `legacy-act1` remains an explicit diagnostic for the removed six-quest story, outside this beta acceptance. Full current Act 1 beyond Gallery still requires its own final earned replay.

## Three ways to play

1. **Rules only**, no browser, thousands of steps a second: `bun tools/sim.ts`. Start here for anything the rules decide.
2. **The door**, a browser driven through `window.__game`: jumps to any point of the game in one call. Use it to reach the thing you changed.
3. **Like a person**, real keys and clicks only, looking at every picture: the `playtest-game` skill. Use it for anything a player sees, since no script notices a marker drawn over the quick slots.

`features/README.md` lists what to drive for each part of the game.

## Proof

- Play the real path. A unit test that passes is not proof a player can do the thing.
- Capture the action and the state after it: the door's `state()` as JSON plus a screenshot you looked at yourself. Put them in `.artifacts/<feature>/`.
- A bug fix starts with a scenario or a recording that fails. The fix makes it pass. The scenario stays in the repo.
- A picture that changed on purpose: `bun tools/shots.mjs <scene> --approve`, look at the new picture, and say so in your report.
- Draw calls, triangles and shader counts are exact on this machine. A frame rate measured here says nothing about a player's device: do not report one.

## When something looks off

Run `bun tools/doctor.mjs --quick` to inspect the checkout. Run `bun tools/setup.mjs` to repair it (the `worktree-game` skill). A port in use, a missing build or stale packages explain most odd failures. Its `room` line shows free memory and disk, the size of `.artifacts` and this checkout's servers and Chromes still running. A tool that prints `room:` and waits is holding off while memory is under 35% free; it starts by itself when room comes back.

## Cleanup

`bun tools/play.mjs stop` closes the browser and the server a play session started; a session with no command for 30 minutes stops by itself. The other parts stop what they start. `bun tools/leftovers.mjs` lists what this checkout still runs and `--stop` stops it. Stop anything else by the pid you started, never by port. Browser tools serve one shared build, `.artifacts/builds/<stamp>`, rebuilt only when a build input changes. `bun tools/clean.mjs --yes` removes old builds; evidence in `.artifacts/` stays.
