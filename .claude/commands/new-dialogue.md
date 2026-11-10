---
description: Create a new two-character dialogue explainer episode
argument-hint: <topic> [characters]
---

Topic and optional characters: $ARGUMENTS

1. If the named characters don't already exist in `cast/cast.json`, invoke `character-design` and `/new-character` for each before writing dialogue.
2. Invoke the `dialogue-writing` skill to write the expert/sidekick script for this topic: hook, interruptions, one callback, punchline ending.
3. Pick a kebab-case `<slug>`. Run `npm run reel -- new <slug>` to scaffold the episode.
4. Write `episodes/<slug>/script.md` and edit `storyboard.json` (`kind: "content"`, `format: "dialogue-explainer"`, scenes using `visual.mode: "dialogue"` and `lines[]` with speakers matching `cast.json` keys).
5. Run `npm run reel -- validate <slug>` and fix any error (missing cast entries are the most common one here) before stopping.
6. Report the slug and validate result. Note that `lipsync` still needs to run before a full render.

Model: Sonnet (new reel — see `token-budget`).
