---
name: play-from-quest
description: Open Game Base at a requested quest or checkpoint and hand the browser to Kausthubh to play.
---

# Play from a quest

1. Find the quest and step in `src/game/content/quests.ts`. For a mid-quest start, look for an exported save under `.artifacts/` in this or another game worktree. Use `rg --files --hidden --no-ignore .artifacts -g '*.save.json'`. Read `game.systems.quests.quests[quest]` and inventory to choose a save before the requested action. A file named `earned-construction.save.json` with kitchen step `pen` is a start just before the Mossling pen. Read the replay report for the URL parameters used by the save. Keep the original bytes.
2. Serve the requested checkout on its reserved port. Use `bun tools/doctor.mjs --quick` to get the port. Run `bun run dev`, or `bun tools/serve.mjs <current-build-folder> <port>` for a build you already verified. Check the process and keep it running for the player.

## In Preview

3. Open a new signed-out preview on that port. In T3, call `preview_status`, then use `preview_open` with the environment port target, `profileId: "incognito"`, and `reuseExistingTab: false`. Check that `localStorage.getItem('greenhollow.save')` is null before importing. If occupied, use another isolated profile or origin. A new tab can share storage with old tabs.
4. Use `preview_evaluate` on that tab to store the raw save under `greenhollow.save`, then reload. Pass the save as a JSON-escaped string and return only a success value. Click **Begin** when the title says it carries on from your save. If the click times out, check whether play started. If the title is still up and `[data-key="title:continue"]` is visible, click it through `preview_evaluate`. If a suitable save is unavailable, use the debug door documented in `tools/play/README.md` to start and position a local fixture, then say that you staged it.
5. Check the visible objective and that play has started before handing the tab over. If needed, read `window.__game.state()` for the current step, busy state, and any required item. Leave the tab open with the game running and stop sending inputs. Give the player the objective and say which checkpoint they have. Leave their chosen step for them to play.

## Over Tailscale

1. Check `tailscale serve status` and choose an unused HTTPS port. Run `tailscale serve --bg --https=<port> http://127.0.0.1:<game-port>`. The player's browser has its own storage on this HTTPS origin.
2. Write a temporary HTML launcher under `.artifacts/` at an unguessable path. Put the JSON-escaped save string in a script, with any `<` escaped as `\\u003c`. Set `greenhollow.save` only when it is unset, then redirect to the game's root with the checkpoint's query parameters. Serve the launcher with `text/html` and `Cache-Control: no-store` from a loopback Bun server. On the Mac, Tailscale Serve proxies that server more reliably than serving the file directly. Mount it with `tailscale serve --bg --https=<port> --set-path=/<launcher> http://127.0.0.1:<launcher-port>` so the launcher and game share an origin.
3. Open the HTTPS launcher in a clean local Chrome context and confirm that **Begin** resumes at the requested step. Share the launcher URL and leave both local servers running. When the player finishes, remove the dedicated Serve port with `tailscale serve --https=<port> off` and stop the launcher by its PID.

If the player sees a connection error, check the loopback game and the HTTPS launcher independently. If the loopback game responds and the Serve mapping has disappeared, bind a Bun HTTPS listener to the address from `tailscale ip -4`. Keep the original hostname and port so the link and browser save still work. Use `tailscale cert` for the hostname and store its key in a private, ignored directory. Serve the checkpoint page at its original path and proxy the remaining GET and HEAD requests to the fixed loopback game port. Check the listener's bind address and replay **Begin** through the original link. Keep the listener running for the player and stop it by PID when they finish.
