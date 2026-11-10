---
name: explainer-script
description: Use when turning a topic into a 30-60s content reel script — hook, three beats, takeaway, CTA — and writing script.md plus storyboard.json.
---

# Explainer script

Content reels run 30–60s total (`validate` rejects anything outside that range once scene durations are known). Structure:

1. **Hook** (0–2s) — see the `hook-writing` skill. One scene.
2. **Three beats** — one idea per scene (CLAUDE.md pacing rule). Each beat answers one sub-question the hook raised. Any scene running past 6s needs a visual change (new `visual.mode`, a new `transitionIn`, or a template swap), so split a long beat into two scenes instead of stretching one.
3. **Takeaway** — the one sentence the viewer should remember. Say it plainly, don't bury it in the last beat.
4. **CTA** — content reels end with a soft CTA (follow, comment, save) via `onScreenText`, not a hard sales pitch. Only ad episodes get a `ctaEndCard`.

## Picking a visual mode per line

Default to `motion` or `text` for narration-only beats. Use `chart` for any beat with real numbers (then see `data-explainer`), `diagram` for process/mechanism explanations (see `manim-explainer`), `character`/`dialogue` only when a personality genuinely helps (never by default), `3d`/`product`/`broll` when you have the asset already.

## Output

- `episodes/<slug>/script.md` — human-readable: hook / beat 1 / beat 2 / beat 3 / takeaway / CTA, each line tagged with its intended visual mode.
- `episodes/<slug>/storyboard.json` — the actual `Episode` (see `src/schema/episode.ts`): `kind: "content"`, one `scene` per script line with `visual`, `onScreenText` or `narration`, `transitionIn`/`transitionOut`.
- After writing both, run `npm run reel -- validate <slug>` and fix any error before moving on.
