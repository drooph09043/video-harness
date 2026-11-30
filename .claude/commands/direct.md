---
description: Choose a visual grammar per beat and derive beats[] from the narration's word timings
argument-hint: <slug> [scene-id]
---

Slug, and optionally one scene id: $ARGUMENTS

Replaces hand-authoring beats. Needs word timestamps: run `npm run reel -- tts <slug>` then `npm run reel -- captions <slug>` first if `episodes/<slug>/captions/words.json` does not exist yet.

1. Check `episodes/<slug>/research.md` exists with an empty `## Open`. If it does not, stop and run `/research <slug>` first — a claim fixed after this point rewrites narration and invalidates every anchor you are about to write.
2. Invoke `creative-director`. Read `episodes/<slug>/storyboard.json` and `captions/words.json` only. Pick a grammar per scene from the sentence's shape, check it against the renderer table (§1), and write the per-scene plan block (§5) into chat before editing anything. Name any scene that needs a backdrop plate it does not have.
3. Invoke `beat-derivation`. For each scene in turn — or just the one scene id if given — dump the anchor set, then author `beats[]` in place in `storyboard.json`. One scene at a time; don't batch several unverified scenes.
4. Run `npm run reel -- beats <slug>` to regenerate the auto-SFX cues from the new beat frames, then `npm run reel -- validate <slug>`.
5. Fix every error **and every warning** attributable to your beats, using the message table in `beat-derivation` §5. Both reference episodes validate with zero warnings on a real transcript; that is the bar, not "errors only".
6. Report the grammar and beat count per scene, the full validate output verbatim, and any scene still waiting on a generated plate. Then stop — `/approve` is next, and a render before it is out of order.

Model: Sonnet (grammar choice and beat work — see `token-budget`). Suggest `/compact` after each scene on an episode longer than four scenes.
