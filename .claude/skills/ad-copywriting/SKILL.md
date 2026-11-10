---
name: ad-copywriting
description: Use when writing ad copy for 6s/15s/30s cuts — PAS/AIDA/before-after frameworks, one key message, benefit over feature, CTA wording, and hook variants.
---

# Ad copywriting

One ad, one `keyMessage` (`src/schema/episode.ts`'s `ad.keyMessage`). Every cut length is a trim of the same message, never a different pitch.

## Frameworks

- **PAS** (Problem → Agitate → Solve) — good for pain-point products. Short cuts: skip straight to Agitate → Solve.
- **AIDA** (Attention → Interest → Desire → Action) — good for aspirational/lifestyle products.
- **Before/After** — show the gap directly; needs the clearest proof notes since before/after claims are the easiest to make misleading (see `ad-compliance`).

## Benefit over feature

Say what the feature does for the viewer, not what the feature is. "Falls asleep in your palm" beats "18-hour battery life." Every `claims[].text` should be a benefit; its `proofNote` carries the feature/spec that backs it up.

## Writing by cut length

- **6s**: hook + one benefit + CTA. No room for a second idea.
- **15s**: hook + problem + benefit + CTA, with the required disclaimer visible ≥3s (CLAUDE.md).
- **30s**: hook + problem + 2 benefits + CTA, disclaimer still ≥3s.
- Every cut must stand alone — a viewer who only sees the 6s cut shouldn't feel like they missed the pitch.

## CTA and hook variants

- `ctaText` is an imperative, specific action ("Shop the sale", "Try it free") — never a bare "Learn more" unless nothing more specific fits.
- Write `hookVariants` (2–4, schema minimum 2) as different hook *types* from `hook-writing` (one question-led, one claim-led, one visual-led) so `/new-ad` can A/B test which opening converts, not just reword the same one.
