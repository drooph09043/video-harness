# Blender MCP Animation Pipeline — Design

**Date:** 2026-11-20
**Status:** Approved for planning

## Context

This is the second slice of the larger "autonomous cinematic studio" directive the user has now sent twice (once at the start of the audio-pipeline work, once again — elaborated into 18 sections, with a referenced `references/current_bad_output.mp4` that does not actually exist in the repo — after that work shipped). As with the audio pipeline, the full directive describes several independent subsystems (3D animation, cinematic camera direction, a reusable animation component library, a universal Creative Director agent, autonomous visual+audio QC with repair loops, zero-manual-intervention orchestration). This spec scopes out exactly one of them: **proving that real character and object animation, directed by a real camera, can be produced through a Blender MCP pipeline and imported into this project's existing Remotion rendering contract.**

Everything else from the directive — the Creative Director, the full animation primitive library, the autonomous QC/repair loop, topic-to-finished-reel automation — is explicitly **out of scope** here, for the same reason the audio pipeline was scoped the way it was: each is a large, separable piece of work, and this project has already proven (with the audio pipeline) that shipping one real, fully-verified slice beats attempting all of them at once.

### What's already in this repo

- CLAUDE.md already specifies a 3D workflow: *"build, light, and render via the Blender MCP — never as part of the Remotion render. Output to `/assets/3d/<name>/`: PNG sequence or MP4, the `.blend` file, and `meta.json`."*
- A `3d-blender` skill and `/blender` slash command already exist (`.claude/skills/3d-blender/SKILL.md`, `.claude/commands/blender.md`), written during an earlier "plugin/MCP integration" pass — but **never tested against a live MCP**, since no Blender MCP has ever been connected and Blender itself is not installed (confirmed in README's prerequisite table: "Blender | ❌ not installed").
- The existing skill/command are scoped to **product turntables and simple geometric scenes** — three camera presets (`orbit`, `dolly`, `push-in`), 3-point lighting presets, Eevee-preview-then-Cycles-final workflow. There is **no mention anywhere of character rigs, skeletal animation, or multi-object choreography** — confirming the directive's complaint that this harness has no real animation capability today, it only has a (never-exercised) path to render static-camera product shots.
- `src/schema/visual.ts`'s `3d` visual mode already supports exactly what this spec needs with **no schema changes required**: `{ mode: "3d", source: "prerendered" | "live", assetPath, cameraPreset, lightingPreset }`. A real rendered asset dropped into `/assets/3d/<name>/` and registered via the existing `npm run reel -- asset` command already slots into this contract.

### Why Blender + Mixamo, not a video-generation API

Researched current (Nov 2026) options:

- **Local AI video generation is not viable on this hardware.** The free/open LTX-Video *2B* model (2024) can run on 8GB VRAM, but the current flagship open model, LTX-2 (Jan 2026, 19B parameters), needs 28GB+ even distilled — the RTX 3070's 8GB is well below what any current-quality local text/image-to-video model needs.
- **Paid video-generation APIs** (Runway Gen-4 Turbo ~$0.05/s, Veo Fast/Lite ~$0.05-0.08/s, Kling, Luma) are real, working options the user is open to paying for, and were presented as an alternative — but character consistency across separately-generated shots is still an open, unsolved problem industry-wide as of current reviews, and the per-reel cost is ongoing. The user explicitly chose the free path for this slice.
- **Blender (free) + Mixamo (free, Adobe, no paid tier) is the actual free path to real rigged, animated 3D characters.** Mixamo's auto-rigger and animation library (walk cycles, gestures, reactions) are both free with no usage limits; the character/animation FBX is downloaded once per character, not generated per-reel. Blender's camera system (dolly/pan/orbit/track) is native, deterministic, and already partially scaffolded in this project. This matches CLAUDE.md's existing, already-chosen architecture — it just needs to actually be built and connected.

### Known risk, to be resolved by the plan's first task, not assumed away here

It is not yet confirmed that the Blender MCP server this spec picks exposes high-level animation/keyframing tools (as opposed to just scene construction/rendering tools). Researched current MCP servers (Nov 2026): `ahujasid/mcp-for-blender`, `kleer001/blender-mcp`, `ceeyang/blender_mcp`, and others, all community projects with varying tool counts (100-175+ tools across "25 domains" per their own descriptions) but no confirmed-in-research animation-specific tool list. **This spec picks `ahujasid/mcp-for-blender` as the default** (the most established, widely-referenced project in this space) but the plan's first task must verify animation tooling directly against the live MCP before the rest of the workflow is built. If the chosen MCP lacks dedicated animation tools, the fallback — confirmed available on every one of these servers as a baseline capability — is having the MCP execute a raw Blender Python (`bpy`) script that does the keyframing directly; Blender's own `bpy` API has always supported armature/keyframe animation, independent of whatever the MCP's higher-level tool surface exposes.

## Goals

- Blender is installed; a Blender MCP server is connected and verified to work for at least basic scene construction and rendering.
- One real Mixamo character (free download) is rigged, imported into Blender, and performs **at least 2 distinct, visibly different actions** within one test scene (e.g., walk then wave; or idle then point).
- **At least 2 objects animate independently** of the character and of each other (e.g., a door opening while a ball bounces, timed differently).
- The camera performs a **real, continuous move** across the scene (a dolly or pan, not a static shot with a zoom) — using the existing `cameraPreset` contract, extended if the three existing presets (`orbit`/`dolly`/`push-in`) don't cover a real directed move; a lateral pan/track is the most likely addition needed.
- The rendered output (PNG sequence or MP4 + `.blend` + `meta.json`) imports into the existing `3d` visual-mode scene template with **no schema changes** and renders correctly inside a real episode via the existing Remotion pipeline.
- **Real verification, not claimed verification:** the rendered output is actually extracted frame-by-frame and visually inspected (by me, directly — no separate vision API needed) to confirm the character's two actions are visibly distinct, the two objects visibly move independently, and the camera visibly moves across the scene — not just that a render process exited 0.

## Non-goals (explicitly out of scope for this spec)

- Creative Director agent / automatic topic-to-storyboard-to-3D-scene generation.
- The full reusable animation-primitive component library (CharacterWalk, ObjectBounce, CameraOrbit, etc. as named, tested, composable units) — this spec proves the underlying capability with one hand-built test scene; building a library of reusable primitives on top of it is a follow-up.
- Autonomous visual/audio quality-control loop with bounded auto-repair and re-rendering — this spec's "verification" is a real but manual (me, once, on this one test scene) inspection pass, not a reusable automated QC system.
- Environment/character consistency tooling across multiple scenes (asset reuse, reference-image-driven regeneration) — this spec builds and verifies exactly one scene.
- Any paid video-generation API integration — explicitly deferred per the user's choice of the free path.
- Extending every camera preset the directive lists (tilt, orbit variants, rack focus, depth-of-field) — only whatever real camera move this one test scene actually needs gets built; the rest stays aspirational until a real scene needs them.

## Part 1 — Local tool bring-up

| Step | Action | Notes |
|---|---|---|
| Install Blender | `winget install BlenderFoundation.Blender` (per README's existing documented install command) | Free, local |
| Connect Blender MCP | Install `ahujasid/mcp-for-blender`'s Blender add-on inside Blender, then `claude mcp add blender uvx mcp-for-blender` (or the project's actual documented install command at install time — verify against the live repo, package names/commands in this space change) | One-time setup |
| Get a Mixamo character | Manual browser step at mixamo.com (free Adobe account): pick a character, apply 2+ animations (e.g. Walking, Waving), download as FBX with skin | No API — same "manual generate, then register" pattern this project already uses for Gemini-generated backgrounds |
| Verify MCP connectivity | A trivial MCP call (e.g. create a cube, report back) succeeds | Confirms the connection before any real scene work |

## Part 2 — The test scene

1. Import the downloaded Mixamo FBX into Blender (via the MCP if it exposes an import tool; via a `bpy` script executed through the MCP otherwise).
2. Build a minimal environment: a simple ground plane + 2-3 primitive props (not a complex modeled set — this is a capability test, not a finished shot). Two of these props are the "independently animated objects" (e.g., a door that opens on its own timeline, a ball that bounces on a different timeline).
3. Keyframe the character performing its two actions (e.g., walk into frame, then wave) — via Mixamo's baked animation if the MCP/bpy path supports retargeting it directly, or via basic keyframes on the rig if not.
4. Set up one real camera move (dolly or pan) that runs across the scene's duration, extending `cameraPreset`'s enum in `src/schema/visual.ts` only if none of the existing three values (`orbit`/`dolly`/`push-in`) fit — a lateral pan/track is the most likely genuinely-new value needed.
5. Render: one Eevee preview frame first (matching the existing skill's "preview before committing" step), then the full sequence via Cycles at a low sample count, to `/assets/3d/<test-scene-name>/` — exact output shape matching the existing documented contract: the rendered sequence/MP4, the `.blend` file, `meta.json` (`resolution`, `fps`, `frameCount`, `cameraPreset`, `renderEngine`, `samples`).
6. Register it into a real (new, throwaway-fine) test episode via `npm run reel -- asset <slug> assets/3d/<test-scene-name>/<file>`, set that scene's `visual.assetPath`/`visual.source: "prerendered"`, run `npm run reel -- validate` and `npm run reel -- still`/`render` to confirm it composites correctly through the real Remotion pipeline.

## Part 3 — Verification (the part that actually matters)

- Extract frames from the rendered output at regular intervals (ffmpeg, already available in this project).
- I inspect the extracted frames directly (multimodal — no separate vision API or tool needed) and explicitly confirm, in writing, for this specific render:
  - The character's two actions are visibly, distinctly different between the frames where each occurs (not the same pose relabeled).
  - The two independently-animated objects are each in meaningfully different positions/states across the sequence, on their own timelines (not moving together, not static).
  - The camera's position/framing visibly changes across the sequence (not a static composition with only the subject moving).
- This is explicitly a one-time, manual verification of one test scene — not the autonomous QC system from the wider directive (that's a non-goal, see above). It exists to make sure this spec's claim ("real animation now works") is actually checked against real rendered pixels, the same discipline the audio pipeline's plan applied (every claim backed by a real command's real output, not an assumption).

## Testing / verification plan

- Each local-tool-install step (Blender, MCP) gets a trivial real-world check before building on it (matching the audio pipeline's own installed-but-never-exercised lesson — Task 2's Kokoro/faster-whisper installs were verified by real synthesis, not just import checks; this spec applies the same discipline to Blender/MCP).
- The MCP's animation-tooling capability (or lack of it) is confirmed empirically against the live connection before the rest of the scene-building work is planned in detail — this directly affects which of the two documented paths (native MCP animation tools vs. raw `bpy` script) the later tasks actually implement.
- The final test scene's rendered output gets the frame-by-frame visual inspection described in Part 3 — not just "the render command exited 0."
