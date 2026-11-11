---
description: Create a new content reel episode from a topic
argument-hint: <topic>
---

Topic: $ARGUMENTS

1. Invoke `visual-world` first — decide the episode's setting, which (if any) original characters/objects/props carry the explanation, and how the world changes scene to scene. Do this before writing a word of script; the script should fit the world, not the other way round.
2. Invoke the `hook-writing` skill, then the `explainer-script` skill, to turn this topic into a hook + three beats + takeaway + CTA, picking a visual mode per line — informed by the world from step 1, not a default text/motion-only treatment.
3. Pick a kebab-case `<slug>` from the topic. Run `npm run reel -- new <slug>` to scaffold the episode.
4. Write `episodes/<slug>/script.md` (the script with per-line visual-mode tags, noting which scenes need a generated environment asset) and edit `episodes/<slug>/storyboard.json` to match it (`kind: "content"`).
5. For any scene that needs a generated asset: write the exact Gemini prompt (reusing the episode's established character/environment description verbatim, per `visual-world`), hand it to me, and use `/gemini-asset` once I've generated and saved it. Don't block the rest of the episode on this — build and validate everything else first.
6. Run `npm run reel -- validate <slug>` and fix any error before stopping.
7. Report the slug, total scene count, which scenes (if any) are waiting on a generated asset, and the validate result. Suggest `npm run reel -- still <slug> 0` to check the hook frame next.

Model: Sonnet (new reel — see `token-budget`).
