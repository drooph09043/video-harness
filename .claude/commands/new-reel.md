---
description: Create a new content reel episode from a topic
argument-hint: <topic>
---

Topic: $ARGUMENTS

1. Invoke the `hook-writing` skill, then the `explainer-script` skill, to turn this topic into a hook + three beats + takeaway + CTA, picking a visual mode per line.
2. Pick a kebab-case `<slug>` from the topic. Run `npm run reel -- new <slug>` to scaffold the episode.
3. Write `episodes/<slug>/script.md` (the script with per-line visual-mode tags) and edit `episodes/<slug>/storyboard.json` to match it (`kind: "content"`).
4. Run `npm run reel -- validate <slug>` and fix any error before stopping.
5. Report the slug, total scene count, and validate result. Suggest `npm run reel -- still <slug> 0` to check the hook frame next.

Model: Sonnet (new reel — see `token-budget`).
