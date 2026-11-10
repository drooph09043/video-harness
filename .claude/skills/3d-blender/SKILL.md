---
name: 3d-blender
description: Use when building or rendering a 3d-mode "prerendered" asset via the Blender MCP — scene setup, camera/lighting presets matching ThreeDStage, turntable, render settings, and naming.
---

# 3D via Blender

For any 3D asset heavy enough that `3d-scenes` calls for `source: "prerendered"` — built through the Blender MCP, never as part of the Remotion render. Output lands in `/assets/3d/<name>/`.

## Scene setup

Default canvas 1080x1920 (9:16) at 30fps, matching `src/formats`. Check the episode's actual `aspectRatios` first and match those instead if it needs more than one. Enable a transparent background (film > transparent) when the asset will composite over a brand background in Remotion rather than fill the frame.

## Camera presets — match `ThreeDStage`'s three

- `orbit` — full 360° rotation around the subject, one axis, locked focal length.
- `dolly` — a lateral track past the subject at a fixed distance.
- `push-in` — a straight dolly toward the subject, ending close on a detail.

## Lighting (3-point default)

Key (strongest, ~45° off-axis) + fill (soft, opposite side, lower intensity) + rim/back (separates subject from background). Match `lightingPreset`'s three values: `studio` = even 3-point, `dramatic` = strong key / weak fill / no rim, `flat` = fill-only, no hard shadows.

## Product turntable preset

Subject centered at the origin, camera on a circular path at a fixed height/distance, one full rotation spans the clip's whole duration. Pair with `studio` lighting unless the brief says otherwise.

## Render settings

Eevee for the preview frame — fast enough to approve before committing. Cycles with a low sample count for the final — these are simple product/geometric scenes, not photoreal hero shots, so don't over-sample chasing noise that won't be visible at video resolution.

## Output and naming

`/assets/3d/<name>/` gets: the rendered PNG sequence or MP4, the `.blend` source file, and `meta.json` — `{ resolution: [w, h], fps, frameCount, cameraPreset, renderEngine, samples }`. `<name>` must match the scene's `assetPath` slug so `validate`'s 3d check can find it.

## Token efficiency

Plan the whole scene — objects, camera path, lighting, render settings — before making any MCP calls, then batch the build into as few tool calls as possible; MCP round-trips are expensive (see CLAUDE.md's Tooling section). Render one preview frame and get sign-off before committing to a full sequence render.
