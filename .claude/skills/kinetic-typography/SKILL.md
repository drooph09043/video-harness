---
name: kinetic-typography
description: Use when building motion-mode text scenes — word reveals, emphasis, and syncing text timing to narration.
---

# Kinetic typography

Drives the `motion` visual mode's `kinetic-title` and `title-card` templates (`src/components/motion/KineticTitle.tsx`, `TitleCard.tsx`).

## Word reveals

Split the line into words, stagger each word's spring entrance (see `motion-design`'s stagger pattern — `KineticTitle`'s `stagger` prop). Shorter stagger (4–6 frames) for punchy claims, longer (8–12) for a line meant to be read slowly.

## Emphasis

Emphasize at most one or two words per line — the ones carrying the number, the surprise, or the contrast. Emphasize via `fontSize` bump or the brand's accent color (`useBrand()`), never via both at once (reads as over-designed) and never by making every word the same size as the emphasized one (defeats the point).

## Sync with narration

Once `tts` has produced real `durationInFrames` for the scene, time word reveals against that duration rather than a fixed guess: `stagger ≈ durationInFrames / wordCount`, clamped to a readable minimum (~4 frames) and maximum (~10 frames) so a short VO line doesn't force an unnaturally fast or slow reveal. Before `tts` has run, `DEFAULT_SCENE_FRAMES` (90) is just a placeholder — don't hand-tune stagger against it.

If there's no narration (silent `onScreenText`-only scene), size the reveal for reading speed instead: roughly 150 words/minute, i.e. ~12 frames per word at 30fps, minus stagger overlap.
