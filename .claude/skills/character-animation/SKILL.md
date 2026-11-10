---
name: character-animation
description: Use when animating an existing character rig — posing, expressions, Rhubarb mouth mapping, idle motion, and dialogue shot/reaction timing.
---

# Character animation

CLAUDE.md: never redraw a rig — only change pose, expression, and position props (`src/schema/scene.ts`'s `sceneCharacterSchema`: `pose`, `expression`, `position: left | center | right`). Mouths come from Rhubarb, never hand-animated.

## Posing and expression

Pick `pose`/`expression` values that exist in that character's `character.json` (scaffolded by `/new-character`) — don't invent a new pose name the rig doesn't have. Match the expression to the line's emotional beat, not just its content: a correct-but-flat line reads better with a slightly amused expression than a neutral one.

## Idle motion

A character should never be perfectly still even when not emphasized — add a small continuous idle (subtle breathing/sway via `interpolate` on a sine wave, a few px of movement) so held shots don't look frozen. Keep idle motion small enough that it doesn't compete with the pose/expression change that's actually meaningful.

## Rhubarb mapping

`npm run reel -- lipsync <slug>` runs Rhubarb per on-screen speaking character per scene, writing `episodes/<slug>/lipsync/<scene-id>_<character>.json`. A character only gets lipsync if `onScreen: true` and they're actually speaking that scene (narration present, or a `lines[]` entry with that `speaker`) — `validate`'s `checkLipsync` enforces this. Non-speaking on-screen characters just hold a pose/expression, no mouth data needed.

## Dialogue shot/reaction timing

For `dialogue` scenes (`shot: two-shot | reverse-shot | reaction`): cut to `reverse-shot` right as the question lands, hold `reaction` a beat (6–10 frames) after a punchline before cutting away — reacting too fast reads as the character not having heard the line. Default to `two-shot` whenever neither character needs the camera's sole focus.
