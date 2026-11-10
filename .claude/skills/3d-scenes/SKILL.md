---
name: 3d-scenes
description: Use when building a 3d-mode scene — Remotion three.js setup, camera/lighting presets, Blender export, and when to pre-render instead of running live.
---

# 3D scenes

Drives the `3d` visual mode (`src/components/three/ThreeDStage.tsx`, built on `@remotion/three` + `@react-three/fiber`). For the Remotion/three.js API side of a **live** scene, follow the remotion-best-practices plugin skill; this skill covers our own preset meanings and the live-vs-prerendered call. For actually building a **prerendered** asset, see the `3d-blender` skill — that's the Blender MCP, not Remotion.

## Presets

- `cameraPreset`: `orbit` (full circle around the subject — good for product/concept reveals), `dolly` (lateral pass — good for showing scale or a lineup), `push-in` (zoom toward the subject — good for ending on a detail or a CTA).
- `lightingPreset`: `studio` (even, neutral — default, safest for product accuracy), `dramatic` (high contrast, moody — good for a hook or a reveal beat), `flat` (minimal shadow — good when the subject's own color/texture needs to read clearly, e.g. a chart-like 3D object).

## Live vs. prerendered

`source: "live" | "prerendered"`. CLAUDE.md: keep live previews cheap, pre-render heavy 3D in Blender.

- **Live** — simple primitives, low poly counts, or anything still being iterated on. Cheap enough to re-render on every `still`/`render` pass.
- **Prerendered** — any GLB model with real geometry/materials, particle effects, or anything that would make Remotion's live render slow. Build it via `3d-blender`/`/blender` (output lands in `/assets/3d/<name>/`), set `assetPath` to the rendered file, and `source: "prerendered"` — `SceneVisual` then plays it via `AssetInsert` instead of mounting the live three.js scene.

## Workflow

Block the scene live first with a placeholder primitive (a cube, a sphere) to get camera timing and duration right cheaply, then swap in the real asset (live primitives stay live; real models get pre-rendered) once the timing is locked. Don't pre-render before the camera move is finalized — that's a full Blender re-export for every tweak.
