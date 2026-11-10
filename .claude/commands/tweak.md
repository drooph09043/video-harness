---
description: Make a small edit to one scene (text, timing, color, asset) and render a still to check it
argument-hint: <slug> <scene-id> <change>
---

Slug, scene id, and the change to make: $ARGUMENTS

This command is for small edits only: on-screen text, a timing/duration number, a color, or swapping an asset path. For anything bigger (new visual mode, restructuring the scene), use `/scene` instead.

1. Read only the one scene's block inside `episodes/<slug>/storyboard.json` — don't read the rest of the episode or any component source.
2. Make the minimal edit requested, in place.
3. Run `npm run reel -- still <slug> <frame>` for that scene's frame and report the output path.

Model: Haiku is enough for this command (CLAUDE.md / `token-budget`) — don't escalate to Sonnet for a tweak this size.
