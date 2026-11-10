---
name: motion-design
description: Use when animating any component — easing and spring presets, stagger patterns, and choosing a cut versus a transition between scenes.
---

# Motion design

For the Remotion API side of animating a component — `spring()` vs `interpolate()`, easing functions, stagger implementation — follow the **remotion-best-practices** plugin skill. This skill only covers this project's own conventions on top of that.

CLAUDE.md hard rule either way: `spring()` for entrances, `interpolate()` with easing for everything else. No linear motion on UI elements.

## Our stagger convention

`KineticTitle`'s `stagger` prop (default 6 frames) is the reference pattern for any list of items entering together (`IconStack`, word-by-word reveals) — offset each item's entrance by a fixed `stagger` per index. Keep it short enough that the whole group has settled well before the scene's content needs to be read.

## Cut vs. transition

`SceneTransition` (`src/components/motion/SceneTransition.tsx`) wraps every scene and reads `transitionIn`/`transitionOut` from the schema: `cut | fade | wipe | slide | zoom`. Default to `cut` for same-energy beats (keeps pacing tight); reach for `fade` on a tone shift, `wipe`/`slide` on a hook-to-content handoff, `zoom` to punch into a detail. Don't put a transition on every scene — an all-transition episode feels slower than it is.
