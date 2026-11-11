---
name: visual-world
description: Use first, before writing a script or picking per-scene visual modes — decides the environment/characters/objects/actions for a topic, and whether a scene needs a generated illustrated asset or is well served by an existing procedural component.
---

# Visual world

Before `explainer-script`/`visual-modes` picks a mode per scene, decide the **world** the whole episode happens in. This is the step that keeps an episode from defaulting to kinetic-title-over-flat-background for every topic — the visual approach must come from the subject, not a fixed template.

## For the topic, decide

- **Setting**: where does this actually happen? Be concrete and specific to the topic, not generic — "a short-order kitchen at the pass" beats "a kitchen," "a 1920s ticker-tape trading floor" beats "an office."
- **Who's in it**: which original characters, if any, actively demonstrate the idea (a waiter, a historical figure, a cell, a trader) — not decoration, a stand-in for a real actor in the explanation. Characters stay optional (CLAUDE.md) — add one when watching them act out the idea explains it better than a diagram or plain text would, not because the topic technically allows a character.
- **Objects/props that carry the explanation**: the things characters interact with that make cause-and-effect visible (an order ticket passed to a cook, a telegraph key, a ledger entry, a sample under a lens).
- **What changes scene to scene**: environment, framing, and prop state should progress as the explanation does. Reusing one static backdrop for the whole episode fails CLAUDE.md's pacing rule at the episode level even if each individual scene is technically ≤6s.

Write this down once per episode (2-4 sentences: setting, cast, key props) before scripting — `explainer-script` and `visual-modes` should pick from this, not invent per-scene.

## Generated asset vs. existing procedural component

Not every beat needs a generated image. Reach for a **generated environment** (`backgroundAssetPath` on `character`/`dialogue`/`motion` — see `/gemini-asset`) only when the beat's explanation genuinely depends on *seeing a place* or *a character visibly being somewhere*, and no existing component can draw it.

Keep it procedural — `chart`, `3d` (live), `diagram`, `product` — when the beat is a number, a trend, a process diagram, or an actual product shot. Those components are instant to iterate, exactly honest about the numbers (see `data-explainer`), and a generated image would be a strictly worse, slower way to make the same point.

## Consistency across scenes

A generated asset is a single image/clip, not an animatable rig the model remembers between calls. "The same character across scenes" means reusing the *same written description* verbatim in every prompt for that episode — name, look, palette, outfit — not trusting the model to recall an earlier generation. Keep that description in the episode's `script.md` and copy it into every `/gemini-asset` prompt for this episode.

## Original characters and settings, always

Never write a prompt around a copyrighted character, franchise, or real person's likeness, even as "in the style of" or "inspired by" — CLAUDE.md's originality rule applies to generated prompts exactly as it does to hand-drawn rigs. If a topic evokes a known character or franchise, invent an original stand-in and describe *that* instead.
