---
description: Build a storyboard contact sheet and run the approval gate before a full render
argument-hint: <slug>
---

Slug: $ARGUMENTS

The gate between a finished storyboard and an expensive render. A still is one frame; `render` is the whole episode across every aspect ratio, cut length and hook variant.

1. Invoke the `storyboard-approval` skill.
2. Run `npm run reel -- validate <slug>` first. Any error, or any warning, stops the gate — report it and point at the scene rather than rendering stills of a broken storyboard.
3. Compute the sample frame per scene with the skill's §1 snippet (frames are episode-absolute), overriding the hook to frame 15 and any `flow`/`vector-space` scene to just after a `move` beat lands.
4. Render one still per scene (`npm run reel -- still <slug> <frame>`), once per entry in the episode's `aspectRatios`. Tile each ratio's stills into a contact sheet with the ffmpeg command in §2, and read it.
5. Walk the §3 checklist and mark every item pass / fail / n-a, naming the scene for each fail.
6. Present the contact sheet path, the verbatim validate output, and the marked checklist. Ask for an explicit yes.
7. On a yes: append the approval line to `episodes/<slug>/script.md` and tell the user `/render <slug>` is now unblocked. Do not render in this command.
8. On a fail or a no: report the blockers and stop. Don't fix them here unless asked — like `/check`, this command surfaces findings; `/scene`, `/tweak` and `/direct` fix them.

Model: Sonnet to run the gate. The stills are real Remotion renders, so expect this to take a minute per scene per ratio — don't batch extra ratios the episode doesn't target.
