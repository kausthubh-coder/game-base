# The first quest has no marker at Hobb's breakfast

**Severity P2.** The opening asks the player to eat breakfast, then leaves them to find a small bowl through two doorways.

## Steps

1. Start a fresh seed-7 game and finish or skip the opening film.
2. Advance Hobb's conversation in the dorm until the tracker reads "Eat Hobb's breakfast."
3. Follow the gold diamond and look for the interaction prompt. Then walk around the divider into the kitchen.

Expected. The quest marker or a direction cue points to the kitchen or the bowl.

Actual. The only gold diamond in the dorm points to the optional mirror. The bowl has no marker even once it is in view. A player can find breakfast by spotting the bowl and walking close enough for "Eat Hobb's porridge" to appear. I saw the same dorm cue on desktop and phone. I reached and ate the porridge on desktop.

[Dorm](../../.artifacts/test-game/breakfast-dorm.jpg) · [Bowl and porridge prompt](../../.artifacts/test-game/breakfast-kitchen.jpg) · [Phone](../../.artifacts/test-game/phone-first-controls.jpg) · [Desktop input journal, steps 6–15](../../.artifacts/test-game/desktop-human-journal.jsonl)

The check is visual. Reach the breakfast tracker in a fresh game and check that its marker leads to the bowl.
