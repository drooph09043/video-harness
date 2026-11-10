---
description: Validate an episode and run the reviewer agents against it
argument-hint: <slug>
---

Slug: $ARGUMENTS

1. Run `npm run reel -- validate <slug>` first; fix any schema/rules error before running the reviewers (they assume a structurally valid episode).
2. Render stills for every aspect ratio the episode targets (`npm run reel -- still <slug> <frame> --ratio <r>` per ratio) so the reviewers have real frames to check, not just the storyboard JSON.
3. Dispatch the `reel-reviewer` agent (content episodes) or both `ad-reviewer` and `originality-reviewer` (ad episodes, and for any episode with characters) against `episodes/<slug>/storyboard.json` and the rendered stills.
4. Report each agent's findings. Do not edit anything yourself in response to findings unless the user asks — the agents are read-only and this command's job is to surface their findings, not auto-fix them.

Model: Sonnet to run this command; the reviewer agents run at whatever model they're configured with.
