---
name: motion-design
description: Use when animating any component — easing and spring presets, stagger patterns, and choosing a cut versus a transition between scenes.
---

# Motion design

CLAUDE.md hard rule: `spring()` for entrances, `interpolate()` with easing for everything else. No linear motion on UI elements — raw linear `interpolate` (no easing function) reads as robotic.

## Entrances

Use `spring({ frame, fps, config: { damping, stiffness } })` from Remotion for anything appearing on screen (text, cards, icons). Default feel: `damping: 200, stiffness: 100` for a quick settle; soften `stiffness` down for a slower, weightier entrance on bigger elements (e.g. a full-screen `TitleCard`).

## Everything else (exits, moves, color/opacity changes)

Use `interpolate(frame, [inFrame, outFrame], [from, to], { easing: Easing.out(Easing.cubic) })` or similar — never the default linear easing. `Easing.out` for things settling into place, `Easing.inOut` for things moving between two states mid-scene.

## Stagger

For any list of items entering together (`IconStack`, word-by-word reveals), offset each item's spring start by a fixed `stagger` (frames) per index — `KineticTitle`'s `stagger` prop (default 6 frames) is the reference pattern. Keep stagger short enough that the whole group has settled well before the scene's content needs to be read.

## Cut vs. transition

`SceneTransition` (`src/components/motion/SceneTransition.tsx`) wraps every scene and reads `transitionIn`/`transitionOut` from the schema: `cut | fade | wipe | slide | zoom`. Default to `cut` for same-energy beats (keeps pacing tight); reach for `fade` on a tone shift, `wipe`/`slide` on a hook-to-content handoff, `zoom` to punch into a detail. Don't put a transition on every scene — an all-transition episode feels slower than it is.
