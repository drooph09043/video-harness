---
description: Create a new content reel episode from a topic
argument-hint: <topic>
---

Topic: $ARGUMENTS

1. Invoke `visual-world` first — decide the episode's setting, which (if any) original characters/objects/props carry the explanation, and how the world changes scene to scene. Do this before writing a word of script; the script should fit the world, not the other way round.
2. Invoke the `hook-writing` skill, then the `explainer-script` skill, to turn this topic into a hook + three beats + takeaway + CTA, picking a visual mode per line — informed by the world from step 1, not a default text/motion-only treatment.
3. Pick a kebab-case `<slug>` from the topic. Run `npm run reel -- new <slug>` to scaffold the episode.
4. Write `episodes/<slug>/script.md` (the script with per-line visual-mode tags, noting which scenes need a generated environment asset) and edit `episodes/<slug>/storyboard.json` to match it (`kind: "content"`).
5. Run `/research <slug>` (the `reel-research` skill) **before any narration is voiced** — every claim gets a verdict and a proof note, and every softened or cut line is applied to `storyboard.json` now. A claim caught after `tts` costs a re-voice and invalidates that scene's beat anchors.
6. For any scene that needs a generated asset: write the exact Gemini prompt (reusing the episode's established character/environment description verbatim, per `visual-world`), hand it to me, and use `/gemini-asset` once I've generated and saved it. Don't block the rest of the episode on this — build and validate everything else first.
7. Run `npm run reel -- validate <slug>` and fix any error before stopping.
8. Report the slug, total scene count, which scenes (if any) are waiting on a generated asset, the research verdict counts, and the validate result.
9. Tell me the rest of the path rather than running it: `npm run reel -- tts <slug>` then `captions <slug>` to get word timings, then `/direct <slug>` to choose a grammar per beat and derive `beats[]`, then `/approve <slug>` before any render. Leave the beats empty here — deriving them without word timestamps only produces anchors nobody has checked against the real transcript.

Model: Sonnet (new reel — see `token-budget`).
