---
description: Build or edit one scene in an existing episode, then render its still
argument-hint: <slug> <scene-id>
---

Slug and scene id: $ARGUMENTS

1. Read only `episodes/<slug>/storyboard.json` (not the whole episode's other assets) and find the scene with this id — create it if it doesn't exist yet.
2. Invoke `visual-world` to check (or decide, if this scene is new) what this episode's world/characters/environment already are, then `visual-modes` to confirm the right `visual.mode` for this beat, then the mode-specific skill (`motion-design`/`kinetic-typography`, `data-explainer`, `3d-scenes`, `product-shots`, `manim-explainer`, `character-animation`, `dialogue-writing`) as needed. If the beat calls for a generated environment, write the Gemini prompt and use `/gemini-asset` once I've generated and saved it.
3. Edit the scene in place in `storyboard.json`. Don't rewrite the whole file.
4. Run `npm run reel -- validate <slug>`, fix any error scoped to this scene.
5. Run `npm run reel -- still <slug> <frame>` for a representative frame of this scene (CLAUDE.md workflow rule: check a still before a full render) and report the output path.

Model: Sonnet (scene work — see `token-budget`).
