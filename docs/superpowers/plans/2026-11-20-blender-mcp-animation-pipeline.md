# Blender MCP Animation Pipeline Implementation Plan

> **Status: Paused — superseded by the beat-engine upgrade; Blender to return later as headless `blender -b -P` scripts, not live MCP.**
>
> An external audit (`docs/research/AUDIT.md`) of commit `6e8db82` found that the harness's "slide-like" output traces to the Remotion visual layer (no sub-scene events, entrance-only motion, no technical-explainer grammar, unused `transitionOut`) — not to a missing 3D/animation capability. Blender doesn't fix those root causes; every scene goes through Remotion regardless. The audit and a companion research pass also found live Blender MCP sessions to be token-heavy and unreliable for camera animation. The work below (Tasks 1-8, already implemented and reviewed on `worktree-blender-animation-pipeline`, not yet merged) remains a validated proof that a Blender pipeline CAN produce real character/object/camera animation — it is paused, not abandoned, and is expected to return in a later phase using headless `blender -b -P` scripts against pre-built, parameterized asset kits, rather than driving Blender interactively through a live MCP connection.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prove that real character animation, independent object animation, and real camera movement can be produced through a Blender MCP pipeline and imported into this project's existing `3d` visual-mode Remotion contract, with one fully-verified test scene.

**Architecture:** Blender (installed locally) + a connected Blender MCP server, driven by raw Blender Python (`bpy`) scripts sent through whatever code-execution tool the live MCP exposes (the most common design for this category of MCP server — confirmed empirically in Task 1, not assumed past that point). One test scene: a Mixamo-rigged character performing two baked animations sequenced via Blender's NLA editor, two independently-keyframed primitive objects, one dollying/panning camera, rendered via Eevee preview → Cycles final to the project's existing `/assets/3d/<name>/` contract (sequence/MP4 + `.blend` + `meta.json`), registered into a real test episode and rendered through the existing Remotion pipeline with no schema changes.

**Tech Stack:** Blender (free, local), a Blender MCP server (`ahujasid/mcp-for-blender` by default — confirm this is still the right choice and install command at execution time, this space moves fast), Blender Python (`bpy`), Mixamo (free, manual browser step), the existing Remotion/zod/pipeline-CLI architecture (unchanged).

## Global Constraints

- 3D is pre-rendered via Blender, never live in the Remotion render (CLAUDE.md, unchanged rule).
- Output contract for a prerendered 3D asset, already defined and unchanged by this plan: `/assets/3d/<name>/` gets the rendered PNG sequence or MP4, the `.blend` source file, and `meta.json` (`{ resolution: [w,h], fps, frameCount, cameraPreset, renderEngine, samples }`).
- `src/schema/visual.ts`'s `3d` mode schema (`{ mode: "3d", source: "prerendered"|"live", assetPath, cameraPreset, lightingPreset }`) needs **no changes** for this plan — `cameraPreset`/`lightingPreset` are descriptive metadata consumed only by the Blender-side planning (the `3d-blender` skill), not by Remotion at render time for the `prerendered` path (confirmed: `SceneVisual.tsx`'s `case "3d"` with `source === "prerendered"` just plays the rendered file back via `AssetInsert kind="video"`, which uses `OffthreadVideo` and reads absolute local paths directly — no `staticFile()` fix needed here, unlike the `<Audio>` bug fixed in the audio-pipeline plan).
- Original-work rule (CLAUDE.md): the test scene's character/environment must be an original creation (Mixamo's stock characters/animations are fine to use as-is — they're not copyrighted-franchise characters), never a copyrighted character or franchise likeness.
- No paid video-generation API work in this plan — explicitly deferred per the design spec's non-goals.
- Platform is Windows; Blender's CLI (`blender --background --python-expr "..."` or `--python <file>.py`) is the fallback verification path if the MCP connection has issues — useful for isolating "is this a Blender problem or an MCP problem" during Task 1.

---

## Task 1: Install Blender, connect a Blender MCP server, verify real capability

This is the highest-uncertainty task in this plan and the one every later task depends on. Its job is to convert "we think `ahujasid/mcp-for-blender` works and exposes a generic code-execution tool" into a confirmed, empirically-tested fact — or a clearly-reported BLOCKED with specifics, not a guess.

**Files:**
- Modify: `README.md` (flip Blender's prerequisite row once confirmed working)
- No application code changes in this task.

**Interfaces:**
- Produces: a working, connected Blender MCP tool-call surface available to later tasks. The exact tool name for executing arbitrary `bpy` code (expected: something like `execute_blender_code`, `execute_code`, or `run_python` — exact name confirmed empirically) is the single most important fact this task must report, since every later task's `bpy` scripts assume this tool exists and works.

- [ ] **Step 1: Install Blender**

Run: `winget install --id BlenderFoundation.Blender --accept-package-agreements --accept-source-agreements`

Verify: `blender --version` prints a real version string (Blender 4.x or later).

- [ ] **Step 2: Fetch the actual current install instructions for the chosen MCP server**

Fetch `https://github.com/ahujasid/mcp-for-blender` (its README) directly — do not rely on a cached summary, this space changes fast and the exact install command may differ from what's written here. If that specific repo has been renamed, archived, or superseded by the time this task runs, that's fine — pick whichever currently-maintained fork/successor it points to (the repo's own README will usually say so), or fall back to one of these alternates researched as viable in November 2026: `kleer001/blender-mcp`, `ceeyang/blender_mcp`, `HoldMyBeer-gg/blenderwright`. Whichever you pick, record the exact repo and version in your report.

- [ ] **Step 3: Install the Blender add-on side**

Follow the chosen repo's documented add-on installation. Many of these projects support installing the add-on via Blender's background Python mode (no GUI needed) — e.g. a pattern like:
```
blender --background --python-expr "import bpy; bpy.ops.preferences.addon_install(filepath='<path-to-addon-zip-or-py>'); bpy.ops.preferences.addon_enable(module='<addon_module_name>'); bpy.ops.wm.save_userpref()"
```
If the chosen repo's README documents a different/better mechanism (many do), follow that instead — the README is the source of truth here, not this snippet.

- [ ] **Step 4: Install and register the MCP server**

Follow the chosen repo's documented `claude mcp add` command (or equivalent). Run `claude mcp list` afterward and confirm the new server shows as connected, not just registered.

- [ ] **Step 5: Verify basic connectivity with a trivial real call**

Use the newly-connected MCP's tools to do something trivially verifiable — e.g. create a cube in a new Blender scene and report back its name/location. This confirms the connection is live, not just configured.

- [ ] **Step 6: Confirm (or rule out) a generic code-execution tool**

List the MCP server's available tools (however your tool-discovery mechanism works — many MCP clients expose a way to list a connected server's tools and their schemas). Look specifically for a tool that accepts and executes arbitrary Python/`bpy` code against the running Blender session (commonly named something like `execute_blender_code`, `execute_code`, or `run_python` in this category of server). This is the single most important thing to confirm, because every later task in this plan is written assuming this tool exists and works — if it does, hand it the `bpy` snippets from later tasks directly rather than hunting for narrow equivalent high-level tools.

**If a generic code-execution tool exists:** verify it actually works by running a trivial real `bpy` script through it (e.g. `bpy.ops.mesh.primitive_uv_sphere_add(location=(0,0,0))` then query `len(bpy.data.objects)` to confirm it was created) and report the exact tool name and its parameter schema in your report — later tasks need this exact name.

**If no generic code-execution tool exists** (the MCP only exposes narrow, named high-level tools): list every tool the server exposes, with their parameter schemas, in your report. Do not attempt to improvise a workaround or guess at narrow-tool equivalents for the animation/keyframing work in later tasks — report back to the controller with the full tool list and STOP. This is a real fork in the plan that needs a human-reviewed decision, not an agent guessing its way through unfamiliar narrow tooling for a capability (skeletal animation keyframing) that may simply not be exposed at all by a narrow-tool-only server.

- [ ] **Step 7: Update README**

Flip Blender's row in README.md's prerequisite table from ❌ to ✅, and add a new row for the Blender MCP server (name, repo, and the confirmed code-execution tool name from Step 6, or a note that it's narrow-tool-only and what those tools are).

When finished, write a full report to `.superpowers/sdd/2026-11-20-blender-mcp-animation-pipeline/task-1-report.md` (create the directory if needed) with: the exact repo/version chosen, the exact install commands that actually worked (which may differ from the snippets above — record reality, not the plan's guess), the full tool list the MCP exposes, and which of the two paths (generic code-exec vs. narrow-tools-only) applies.

Then return: status (DONE/BLOCKED), which path applies, the confirmed code-execution tool's exact name (if applicable), and any concerns.

---

## Task 2: Get a Mixamo character and import it into Blender

**Files:**
- No application code changes — this task produces a `.blend` file and registers no project files yet (that happens in Task 6-7).

**Interfaces:**
- Consumes: the confirmed MCP code-execution tool from Task 1.
- Produces: a Blender scene (saved `.blend` file, local scratch location e.g. `/tmp` or a working directory of your choice — not yet under `/assets/3d/`, that's Task 6's job) containing an imported, rigged Mixamo character with at least 2 baked animations available as separate Actions on its armature.

### Prerequisite (not scriptable): get a Mixamo character

Stop and ask the user for this if it isn't already provided: sign in to mixamo.com with a free Adobe account, pick any character (the stock library is fine — these are not copyrighted-franchise characters), and download it **twice** — once "With Skin" using any neutral/idle pose for the base rig, and apply/download at least 2 distinct animations (e.g. "Walking" and "Waving") as separate FBX files **with skin** each time (Mixamo bakes one animation per FBX export by default). You need the character's base FBX plus one FBX per animation, all for the same character/rig. Ask the user for these three (or more) FBX file paths before proceeding.

- [ ] **Step 1: Import the base character FBX**

Via the MCP's code-execution tool, run:
```python
import bpy
bpy.ops.import_scene.fbx(filepath="<path-to-base-character.fbx>")
```
Confirm it imported: query `bpy.data.armatures` and `bpy.data.objects` for the new armature and mesh.

- [ ] **Step 2: Import each animation FBX and extract its Action**

Mixamo's per-animation FBX exports each contain the same rig plus one baked Action. Import each into the same scene (they'll come in as additional armature+mesh objects, since Mixamo FBX exports are self-contained), then transfer just the Action data onto your base character's armature rather than keeping duplicate rigs:
```python
import bpy
# Import the animation FBX (this creates a new armature/mesh you'll discard after extracting the action)
bpy.ops.import_scene.fbx(filepath="<path-to-walking.fbx>")
# The newly-imported armature's action is now in bpy.data.actions — find it by name/recency,
# rename it clearly (Mixamo often names actions generically, e.g. "Armature|mixamo.com|Layer0")
new_action = bpy.data.actions[-1]
new_action.name = "Walk"
```
Repeat for each animation FBX, renaming each extracted Action clearly (`"Walk"`, `"Wave"`, etc.). After extracting the Action from an imported duplicate armature/mesh, delete that duplicate object (keep only your one base character armature + mesh, with multiple named Actions now available in `bpy.data.actions`).

- [ ] **Step 3: Verify**

Query `[a.name for a in bpy.data.actions]` via the code-execution tool and confirm at least 2 clearly-named actions exist (e.g. `["Walk", "Wave"]`), both referencing the same armature's bone structure (same number of bones/pose bones as the base character).

- [ ] **Step 4: Save the working scene**

```python
bpy.ops.wm.save_as_mainfile(filepath="<scratch-path>/character-working.blend")
```

Write a short report to `.superpowers/sdd/2026-11-20-blender-mcp-animation-pipeline/task-2-report.md`: which Mixamo character/animations were used, the exact action names, the saved `.blend` path, and confirmation of Step 3's verification query output.

Then return: status (DONE/BLOCKED), the action names confirmed present, and any concerns.

---

## Task 3: Build the environment and two independently-animated objects

**Files:**
- No application code changes — continues working in the same scratch `.blend` file from Task 2.

**Interfaces:**
- Consumes: the `.blend` file from Task 2 (load it via `bpy.ops.wm.open_mainfile(filepath=...)` through the code-execution tool at the start of this task).
- Produces: the same `.blend` file, now also containing a ground plane and two additional objects, each independently keyframed on its own timeline, distinct from the character and from each other.

- [ ] **Step 1: Load the working scene**

```python
bpy.ops.wm.open_mainfile(filepath="<scratch-path>/character-working.blend")
```

- [ ] **Step 2: Add a simple ground plane**

```python
import bpy
bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0))
```

- [ ] **Step 3: Add object 1 — a door that opens independently**

Build the simplest possible "door": a thin cube, hinged by rotating around one edge via an empty used as the rotation pivot.
```python
bpy.ops.object.empty_add(type='PLAIN_AXES', location=(2, 1, 0))  # hinge pivot, offset to one edge
hinge = bpy.context.object
hinge.name = "DoorHinge"

bpy.ops.mesh.primitive_cube_add(size=1, location=(2, 1.5, 0))
door = bpy.context.object
door.name = "Door"
door.scale = (0.05, 1.0, 2.0)  # thin, door-shaped
door.parent = hinge

# Keyframe the hinge's rotation: closed at frame 1, fully open by frame 60
hinge.rotation_euler = (0, 0, 0)
hinge.keyframe_insert(data_path="rotation_euler", frame=1)
hinge.rotation_euler = (0, 0, 1.4)  # ~80 degrees open
hinge.keyframe_insert(data_path="rotation_euler", frame=60)
```

- [ ] **Step 4: Add object 2 — a ball that bounces independently**

```python
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.3, location=(-2, -1, 2))
ball = bpy.context.object
ball.name = "BouncingBall"

# Keyframe a bounce: starts high, drops, bounces, on a DIFFERENT timeline than the door
ball.location = (-2, -1, 2)
ball.keyframe_insert(data_path="location", frame=20)
ball.location = (-2, -1, 0.3)
ball.keyframe_insert(data_path="location", frame=45)
ball.location = (-2, -1, 1.2)
ball.keyframe_insert(data_path="location", frame=65)
ball.location = (-2, -1, 0.3)
ball.keyframe_insert(data_path="location", frame=85)
```

Note the deliberate timing offset from the door (door: frames 1-60, ball: frames 20-85) — this is what "independently animated" means for this test: verifiably different timelines, not synchronized motion.

- [ ] **Step 5: Save**

```python
bpy.ops.wm.save_mainfile()
```

- [ ] **Step 6: Verify**

Query both objects' keyframe counts (e.g. `len(door_parent.animation_data.action.fcurves[0].keyframe_points)` or equivalent) via the code-execution tool and confirm each has the expected keyframes at the expected frames, on different frame ranges from each other.

Write a short report to `.superpowers/sdd/2026-11-20-blender-mcp-animation-pipeline/task-3-report.md` with the verification query output and a summary of each object's timeline.

Then return: status (DONE/BLOCKED), confirmation both objects are keyframed on distinct timelines, and any concerns.

---

## Task 4: Sequence the character's two actions via the NLA editor

**Files:**
- Continues the same `.blend` file.

**Interfaces:**
- Consumes: the Actions confirmed present on the character's armature in Task 2 (e.g. `"Walk"`, `"Wave"`).
- Produces: the same `.blend` file, now with the character armature's NLA track containing both actions sequenced one after another (walk, then wave) within the scene's frame range.

- [ ] **Step 1: Load the working scene**

```python
bpy.ops.wm.open_mainfile(filepath="<scratch-path>/character-working.blend")
```

- [ ] **Step 2: Find the character armature and set up NLA tracks**

```python
import bpy
armature = None
for obj in bpy.data.objects:
    if obj.type == 'ARMATURE':
        armature = obj
        break

if not armature.animation_data:
    armature.animation_data_create()

nla = armature.animation_data.nla_tracks.new()
nla.name = "CharacterActions"

walk_action = bpy.data.actions["Walk"]
wave_action = bpy.data.actions["Wave"]

# Strip 1: Walk, frames 1-90
strip1 = nla.strips.new("Walk", 1, walk_action)
strip1.frame_end = 90

# Strip 2: Wave, starting right after Walk ends
strip2 = nla.strips.new("Wave", int(strip1.frame_end) + 1, wave_action)
```

If `nla.strips.new(...)`'s exact signature differs from this (Blender's NLA strip-creation API has had minor signature variations across versions — check `bpy.ops.nla` operators as an alternative if the direct `strips.new()` call errors), adapt based on the actual Blender version installed in Task 1 and note the real working code in your report.

- [ ] **Step 3: Set the scene's frame range to cover both actions plus the object animations from Task 3**

```python
bpy.context.scene.frame_start = 1
bpy.context.scene.frame_end = max(int(strip2.frame_end), 90)  # at least cover both character actions and Task 3's objects (door/ball run through frame 85)
```

- [ ] **Step 4: Save**

```python
bpy.ops.wm.save_mainfile()
```

- [ ] **Step 5: Verify**

Via the code-execution tool, step through a few frames (e.g. frame 10, 50, 100) by setting `bpy.context.scene.frame_set(N)` and querying the armature's current pose state is different at each — or simpler, confirm the NLA track has exactly 2 strips with the expected action names and non-overlapping frame ranges.

Write a report to `.superpowers/sdd/2026-11-20-blender-mcp-animation-pipeline/task-4-report.md` with the exact NLA setup that worked, the strip frame ranges, and the scene's final frame range.

Then return: status (DONE/BLOCKED), the two strips' confirmed frame ranges, and any concerns.

---

## Task 5: Camera — a real, continuous move across the scene

**Files:**
- Continues the same `.blend` file.
- Modify (only if genuinely needed — see Step 3): `src/schema/visual.ts`'s `cameraPreset` enum.

**Interfaces:**
- Consumes: the scene's frame range from Task 4.
- Produces: a keyframed camera animating continuously across the scene's full frame range.

- [ ] **Step 1: Load the working scene**

```python
bpy.ops.wm.open_mainfile(filepath="<scratch-path>/character-working.blend")
```

- [ ] **Step 2: Add and keyframe a camera for a real pan/track move**

```python
import bpy
bpy.ops.object.camera_add(location=(0, -8, 2))
camera = bpy.context.object
camera.name = "MainCamera"
camera.rotation_euler = (1.3, 0, 0)  # roughly level, facing the scene

frame_end = bpy.context.scene.frame_end

# A lateral track across the scene, following the general action area
camera.location = (-4, -8, 2)
camera.keyframe_insert(data_path="location", frame=1)
camera.location = (4, -8, 2)
camera.keyframe_insert(data_path="location", frame=frame_end)

bpy.context.scene.camera = camera
```

This is a lateral track/pan — if the existing `cameraPreset` enum's `"dolly"` value (already defined as "a lateral track past the subject at a fixed distance" in the `3d-blender` skill's own documentation) already describes this exact move, use `"dolly"` as this test scene's preset and **do not** touch the schema. Only add a new enum value if this move genuinely doesn't match any of the three existing presets (`orbit`/`dolly`/`push-in`) — check the skill's existing definitions (`.claude/skills/3d-blender/SKILL.md`) before deciding.

- [ ] **Step 3: (Conditional) Extend the schema only if Step 2's move doesn't fit an existing preset**

If needed, add the new value to `src/schema/visual.ts`'s `threeDVisual.cameraPreset` enum (currently `z.enum(["orbit", "dolly", "push-in"])`), and add a matching definition to `.claude/skills/3d-blender/SKILL.md`'s "Camera presets" section. Run `npm test` and `npm run lint` afterward to confirm nothing broke. Skip this step entirely if `"dolly"` already fits — prefer not touching the schema.

- [ ] **Step 4: Save**

```python
bpy.ops.wm.save_mainfile()
```

- [ ] **Step 5: Verify**

Confirm via the code-execution tool that the camera has exactly 2 location keyframes at the expected frames with different position values, and that `bpy.context.scene.camera` is set to this camera.

Write a report to `.superpowers/sdd/2026-11-20-blender-mcp-animation-pipeline/task-5-report.md` with the camera's keyframe values, which `cameraPreset` value this matches, and whether the schema needed extending (and if so, confirm `npm test`/`npm run lint` output).

Then return: status (DONE/BLOCKED), which `cameraPreset` value applies, and any concerns.

---

## Task 6: Render to the project's `/assets/3d/` contract

**Files:**
- Create: `assets/3d/restaurant-test-scene/` (or whatever name you choose — pick something descriptive, this is a capability-test scene, not tied to any real episode's content) containing the rendered sequence/MP4, the `.blend` file, and `meta.json`.

**Interfaces:**
- Consumes: the final `.blend` file from Task 5.
- Produces: a real rendered asset matching the exact contract `check3dAssets` in `src/schema/rules.ts` validates against: `meta.json` with `{ resolution: [w,h], fps, frameCount, cameraPreset, renderEngine, samples }`, where `resolution`/`fps` must match one of the target episode's `aspectRatios`/the project's standard 30fps.

- [ ] **Step 1: Load the final scene and set render resolution/fps**

```python
import bpy
bpy.ops.wm.open_mainfile(filepath="<scratch-path>/character-working.blend")

scene = bpy.context.scene
scene.render.resolution_x = 1080
scene.render.resolution_y = 1920
scene.render.fps = 30
```

- [ ] **Step 2: Render one Eevee preview frame first (matching the existing `3d-blender` skill's workflow)**

```python
scene.render.engine = 'BLENDER_EEVEE'
scene.frame_set(scene.frame_start)
scene.render.filepath = "<scratch-path>/preview.png"
bpy.ops.render.render(write_still=True)
```

Have the controller (or whoever is reviewing this task) actually look at `<scratch-path>/preview.png` before proceeding to the full render — this matches the existing skill's "stop here and wait for approval" step. Report the preview path and wait for explicit go-ahead before Step 3's full render, since a full Cycles sequence render can take a while and there's no point rendering the whole thing if the preview frame already shows something obviously wrong (character off-screen, objects not visible, etc.).

- [ ] **Step 3: Render the full sequence via Cycles, low sample count**

```python
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32  # low sample count — this is a capability test, not a hero shot
scene.render.filepath = "/assets/3d/restaurant-test-scene/frame_"  # adjust to the real project path
scene.render.image_settings.file_format = 'PNG'
bpy.ops.render.render(animation=True)
```

(Adjust the path to the real absolute project path for `/assets/3d/restaurant-test-scene/` — `scene.render.filepath` needs an absolute path, not a relative one, when driven through the MCP's Blender process, which may not share this project's working directory.)

- [ ] **Step 4: Copy/save the `.blend` file into the asset directory**

```python
bpy.ops.wm.save_as_mainfile(filepath="/assets/3d/restaurant-test-scene/scene.blend")
```

- [ ] **Step 5: Write `meta.json`**

This can be done directly on disk (not through Blender) — write a file at `assets/3d/restaurant-test-scene/meta.json`:
```json
{
  "resolution": [1080, 1920],
  "fps": 30,
  "frameCount": <scene.frame_end from Task 4/5>,
  "cameraPreset": "dolly",
  "renderEngine": "CYCLES",
  "samples": 32
}
```
(Fill in the real `frameCount` from the actual scene's final frame range, and the real `cameraPreset` value confirmed in Task 5.)

- [ ] **Step 6: Verify the rendered output directly**

Use `ffmpeg`/`ffprobe` (already installed in this project) to confirm the rendered PNG sequence or MP4 has the expected frame count, resolution, and fps. If you rendered a PNG sequence rather than an MP4, optionally combine it into an MP4 with `ffmpeg -framerate 30 -i frame_%04d.png -c:v libx264 output.mp4` for easier later inspection and Remotion import (an MP4 is simpler for `AssetInsert`'s `OffthreadVideo` than a raw PNG sequence) — check what the existing `check3dAssets`/`resolvedAssetPathsFor` code actually expects (a single file path, per the existing contract) and produce whichever format (PNG sequence vs. single MP4) that code path actually consumes; adapt based on what you find in `src/schema/rules.ts`'s `check3dAssets` and `scripts/lib/renderProps.ts`'s `resolvedAssetPathsFor`, don't guess.

Write a report to `.superpowers/sdd/2026-11-20-blender-mcp-animation-pipeline/task-6-report.md` with the preview-frame approval checkpoint's outcome, the full render's real output (file list, sizes), the `meta.json` contents, and the ffprobe verification output.

Then return: status (DONE/BLOCKED), the final asset path, and any concerns. **Wait for explicit approval after reporting the preview frame (Step 2) before proceeding to Step 3's full render** — don't skip this checkpoint.

---

## Task 7: Register into a test episode and render through the real Remotion pipeline

**Files:**
- Create: `episodes/blender-test/` (a new throwaway test episode, via the existing `npm run reel -- new` command)

**Interfaces:**
- Consumes: the rendered asset from Task 6 at `assets/3d/restaurant-test-scene/`.
- Produces: a real rendered MP4 via the existing Remotion pipeline, proving the Blender-rendered asset composites correctly.

- [ ] **Step 1: Scaffold a new test episode**

```
npm run reel -- new blender-test
```

- [ ] **Step 2: Edit `episodes/blender-test/storyboard.json`**

Set one scene's `visual` to:
```json
{
  "mode": "3d",
  "source": "prerendered",
  "assetPath": "assets/3d/restaurant-test-scene/<the real rendered file from Task 6>",
  "cameraPreset": "dolly",
  "lightingPreset": "studio"
}
```
Give that scene real `narration` text (a sentence or two — this episode needs to pass the narration-required validation rule from the audio pipeline work; something simple like "This is a test of the Blender animation pipeline." is fine for a capability-test episode) and ensure the episode's overall structure passes `episodeSchema` (check `scripts/commands/new.ts`'s template for the minimum required fields).

- [ ] **Step 3: Validate**

```
npm run reel -- validate blender-test
```
This exercises `check3dAssets` in `src/schema/rules.ts` directly against the real `meta.json` from Task 6 — if it fails, the asset's `meta.json` doesn't match the episode's `aspectRatios`/fps, fix whichever side is wrong (don't just change the episode to dodge a real mismatch — confirm which one is actually incorrect).

- [ ] **Step 4: Render a still frame first, then the full render**

```
npm run reel -- still blender-test 0 9:16
npm run reel -- render blender-test
```

- [ ] **Step 5: Verify the real output**

Check the final MP4's resolution/fps/duration via `ffprobe` (same pattern used throughout the audio-pipeline work) and confirm `render.ts`'s own `verify()` step passed (it will refuse to report success otherwise).

Write a report to `.superpowers/sdd/2026-11-20-blender-mcp-animation-pipeline/task-7-report.md` with the validate/still/render command outputs and the final MP4's ffprobe-confirmed properties.

Then return: status (DONE/BLOCKED), the final MP4's path, and any concerns.

---

## Task 8: Real verification — frame-by-frame visual inspection

This is the task that actually proves (or disproves) this plan's whole point. Do not skip or abbreviate it.

**Files:** none — this task reads the rendered output, it doesn't modify code.

**Interfaces:** none new.

- [ ] **Step 1: Extract frames at regular intervals**

```
ffmpeg -i episodes/blender-test/out/final/<the rendered mp4> -vf "select='not(mod(n,15))'" -vsync vfr "<scratch-path>/frame_%03d.png"
```
(Adjust the interval so you get roughly 8-15 extracted frames spread across the whole clip — enough to see both character actions, both object animations, and the camera's start/middle/end positions.)

- [ ] **Step 2: Actually look at the extracted frames**

Read each extracted frame image directly (you have multimodal image-reading capability — use it, don't skip to describing what you'd expect to see). For each frame, note: what is the character doing (walking pose vs. waving pose — these should look visibly different in the frames covering each action's frame range), where is the door (closed vs. partially vs. fully open, at the frames corresponding to Task 3's keyframes), where is the ball (high vs. low, at the frames corresponding to its keyframes), and where is the camera framing the scene from (left side vs. right side, matching Task 5's pan).

- [ ] **Step 3: Write the actual verification verdict**

For each of the three claims this whole plan exists to prove, state explicitly, with evidence (which frames you looked at and what you saw):
1. **Character animation:** are the walk and wave actions visibly, distinctly different between the frames where each occurs? (Not: "the NLA strips exist" — that was checked in Task 4. This is: does the RENDERED PIXEL OUTPUT actually show two different things happening.)
2. **Independent object animation:** are the door and ball each in different states/positions across the frames, on their own distinct timelines (not moving in lockstep with each other or with the character)?
3. **Camera movement:** does the framing/composition actually change across the frames (not a static shot with only the subject moving)?

If any of these three is NOT actually true in the rendered output — even if every earlier task reported success — say so clearly and explain what you actually saw instead. This is the one task in the whole plan where "the earlier steps all reported success" is not sufficient evidence; only the actual rendered pixels count.

Write the full verification report (including, ideally, a couple of the actual extracted frame images referenced by path so a human can also look at them) to `.superpowers/sdd/2026-11-20-blender-mcp-animation-pipeline/task-8-report.md`.

Then return: status (DONE if all three claims hold with real evidence, DONE_WITH_CONCERNS if some hold and some don't, BLOCKED if you couldn't get a renderable/inspectable output at all), and a one-paragraph summary of what the frames actually showed for each of the three claims.

---

## Self-Review Notes

- **Spec coverage:** Part 1 (tool bring-up) → Task 1. Part 2 (the test scene: import, environment, objects, character actions, camera, render) → Tasks 2-6. Part 3 (registration + real Remotion render) → Task 7. The design's "Verification" section (real frame-by-frame inspection, not claimed verification) → Task 8, deliberately kept as its own task rather than folded into Task 6/7's own reports, so it gets independent scrutiny rather than being self-graded by the same task that produced the render.
- **Placeholder scan:** `<scratch-path>`, `<path-to-...fbx>` placeholders are genuine implementer-filled values (user-provided file paths, a working-directory choice) — not unresolved design decisions. The one real "TBD" in this plan is Task 1's Step 2 (exact MCP repo/install command) and Task 1's Step 6 (generic-tool vs. narrow-tool fork) — both are called out explicitly as things to resolve empirically against the live environment, not placeholders papering over missing design work, given this plan integrates a live third-party tool this codebase has never actually connected before.
- **Type/interface consistency:** the `cameraPreset` value chosen in Task 5 is referenced identically in Task 6's `meta.json` and Task 7's storyboard edit. The asset path `assets/3d/restaurant-test-scene/` is referenced identically across Tasks 6-7. The action names (`"Walk"`/`"Wave"`) from Task 2 are referenced identically in Task 4's NLA setup.
