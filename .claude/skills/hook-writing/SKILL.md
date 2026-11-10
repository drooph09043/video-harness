---
name: hook-writing
description: Use when writing the first 2 seconds of any reel or ad — the hook that decides whether the viewer keeps watching.
---

# Hook writing

CLAUDE.md's hard rule: the first 2 seconds must hook with a question, a surprising claim, or a strong visual change. This applies to every episode `kind` and any visual mode — the hook is not tied to `motion` or `text`.

## The three hook types

- **Question** — ask the exact question the viewer already has. "Why does your phone battery die faster in winter?" Not "Let's talk about batteries."
- **Surprising claim** — a specific, checkable number or reversal. "90% of startups fail for one boring reason." Needs a `proofNote` if it's an ad claim.
- **Strong visual change** — a hard cut, a snap zoom, or a motion template firing on frame 1 (e.g. `kinetic-title` with a stagger spring). Silence or a slow fade is not a hook.

## By domain

- **Tech**: lead with the broken expectation ("Your code works. The bug is somewhere else.").
- **Finance**: lead with a number that doesn't match intuition ("$1 invested in 2010 is worth $47 today — here's why most people got $12.").
- **Storytelling**: open mid-scene, not with setup. Drop the viewer into the moment the stakes are already visible.
- **Ads**: lead with the audience's problem, not the product name. Save the product reveal for after the hook.

## Mechanics

- Hook scene duration must stay under 60 frames at 30fps (`src/schema/rules.ts` enforces this — `validate` fails above it).
- For ads, write 2–4 `hookVariants` (schema requires `min(2).max(4)`) so `/new-ad` can A/B test openings; vary the hook *type*, not just the wording.
- Don't explain the payoff in the hook. The hook creates the question; the rest of the script answers it.
