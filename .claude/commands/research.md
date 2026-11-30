---
description: Fact-check a content reel's script and write research.md before it is voiced
argument-hint: <slug>
---

Slug: $ARGUMENTS

1. Invoke the `reel-research` skill. Read only `episodes/<slug>/script.md` and the `narration` of each scene in `episodes/<slug>/storyboard.json` — not the components, not the captions.
2. Pull every checkable assertion: numbers, dates, mechanism claims, causal claims, superlatives, named-product behaviour at a stated version, implied comparisons. Analogies the script flags as analogies are not claims.
3. Give each one a verdict (`verified` / `soften` / `cut` / `illustrative`) and, where verified, a proof note that names something a reviewer could re-check. "Widely known" is not a proof note — that claim is `soften` or `cut`.
4. Write `episodes/<slug>/research.md` in the table format the skill specifies.
5. Apply every `soften` and `cut` to the scene's `narration` in `storyboard.json`, in place, and list the changes under `## Narration changes made`. **Do this before `tts` has run.** If `tts` has already run for a changed scene, say so explicitly — that scene needs `tts` and `captions` re-run, and its beats re-derived, because every beat anchors to a narration word.
6. Run `npm run reel -- validate <slug>` and report it.
7. Report the claim count by verdict, every narration change, and anything left under `## Open` — an open row blocks `/approve`.

Model: Sonnet (judgement about sources — see `token-budget`). If the script has no numbers and no mechanism claims, say so and stop; don't manufacture rows.
