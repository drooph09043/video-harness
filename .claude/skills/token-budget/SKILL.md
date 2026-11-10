---
name: token-budget
description: Use at the start of any task in this repo to pick the right model, read only what's needed, and work in small checkpoints — this project is on a usage-limited plan.
---

# Token budget

This repo runs on a usage-limited plan (CLAUDE.md). Treat every task with this in mind by default, not just when told to.

## Model by task

- **Haiku** — small edits: text, timing, colors, swapping an asset path. If a task is this small, say so explicitly and expect `/tweak` (not a full `/scene` rebuild) to handle it.
- **Sonnet** — default: new reels, new scenes, motion work.
- **Opus** — only for redesigning the harness itself or a genuinely hard animation/layout problem. Flag it as worth switching, don't switch silently.

## Working habits

- One scene at a time, one reel per session. Validate/still-render before moving to the next scene rather than batching several unverified scenes.
- Render a `still` and check it before a full `render` (CLAUDE.md workflow rule) — a still is one frame, a full render is the whole episode across every aspect ratio/cut/variant.
- Read only the files a task needs (e.g. editing one scene needs `storyboard.json`, not every component file). Edit in place instead of rewriting. Never paste a whole file back into chat.
- Suggest `/compact` after a finished scene, `/clear` after a finished reel — don't wait to be asked.
