---
name: play-from-quest
description: Open Game Base at a requested quest or checkpoint and hand the browser to Kausthubh to play.
---

# Play from a quest

1. Find the quest and step in `src/game/content/quests.ts`. For a mid-quest start, look for an exported save under `.artifacts/` in this or another game worktree. Use `rg --files --hidden --no-ignore .artifacts -g '*.save.json'`. Read `game.systems.quests.quests[quest]` and inventory to choose a save before the requested action. A file named `earned-construction.save.json` with kitchen step `pen` is a start just before the Mossling pen. Read the replay report for the URL parameters used by the save. Keep the original bytes.
2. Serve the requested checkout on its reserved port. Use `bun tools/doctor.mjs --quick` to get the port. Run `bun run dev`, or `bun tools/serve.mjs <current-build-folder> <port>` for a build you already verified. Check the process and keep it running for the player.
3. Open a new signed-out preview on that port. In T3, call `preview_status`, then use `preview_open` with the environment port target, `profileId: "incognito"`, and `reuseExistingTab: false`. Check that `localStorage.getItem('greenhollow.save')` is null before importing. If occupied, use another isolated profile or origin. A new tab can share storage with old tabs.
4. Use `preview_evaluate` on that tab to store the raw save under `greenhollow.save`, then reload. Pass the save as a JSON-escaped string and return only a success value. Click **Begin** when the title says it carries on from your save. If the click times out, check whether play started. If the title is still up and `[data-key="title:continue"]` is visible, click it through `preview_evaluate`. If a suitable save is unavailable, use the debug door documented in `tools/play/README.md` to start and position a local fixture, then say that you staged it.
5. Check the visible objective and that play has started before handing the tab over. If needed, read `window.__game.state()` for the current step, busy state, and any required item. Leave the tab open with the game running and stop sending inputs. Give the player the objective and say which checkpoint they have. Leave their chosen step for them to play.
