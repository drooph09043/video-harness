---
description: Build a 3D asset in Blender (via the Blender MCP), preview before committing, then register it with an episode
argument-hint: <slug> <scene-id> <description>
---

Slug, scene id, description: $ARGUMENTS

1. Invoke `3d-blender` for scene setup, camera/lighting preset choice, and render settings — match the camera/lighting preset the target scene already declares (or will declare) in `episodes/<slug>/storyboard.json`, and the episode's actual `aspectRatios`.
2. Plan the whole scene (objects, camera path, lighting, render settings) before calling any Blender MCP tool, then build it in as few MCP calls as possible (CLAUDE.md: MCP calls are expensive).
3. Render **one preview frame** (Eevee) and show it to me. **Stop here and wait for approval** — don't render the full sequence yet.
4. Once approved, render the full sequence (Cycles, low samples) to `/assets/3d/<scene-id>/`: the PNG sequence or MP4, the `.blend` file, and `meta.json` (`resolution`, `fps`, `frameCount`, `cameraPreset`, `renderEngine`, `samples`).
5. Register it: `npm run reel -- asset <slug> assets/3d/<scene-id>/<rendered-file>`. Set that scene's `visual.assetPath` to the registered path and `visual.source` to `"prerendered"`.
6. Run `npm run reel -- validate <slug>` (checks the new 3d asset's `meta.json` matches the episode's fps/resolution) and `npm run reel -- still <slug> <frame>` for that scene.

If the Blender MCP isn't connected, say so and stop — don't fall back to a live `@remotion/three` scene silently; that's a different `source` value and a different creative call.

Model: Sonnet to plan the scene; the MCP calls themselves aren't model-sensitive.
