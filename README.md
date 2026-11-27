# Video Harness

Production harness for short-form video (content reels + ads), built as code with Remotion. See `CLAUDE.md` for the hard rules this project follows.

## Prerequisites

| Tool | Status | Needed for | Install |
|---|---|---|---|
| Node.js / npm | ✅ installed (v22.14.0 / 10.9.2) | everything | — |
| git | ✅ installed | version control | — |
| ffmpeg / ffprobe | ✅ installed | audio normalization, render verification | — |
| Python 3 | ✅ installed (3.13.1) | Manim, faster-whisper, Kokoro TTS | — |
| Blender | ✅ installed (5.3.0, portable build — `winget install BlenderFoundation.Blender` hung waiting on a UAC elevation prompt with no interactive desktop to approve it, so the official portable zip was used instead and added to the user `PATH`) | pre-rendering heavy 3D assets, MCP-driven animation | `C:\Users\gargd\AppData\Local\Programs\Blender\blender-5.3.0-windows-x64\` (portable; see `.superpowers/sdd/2026-11-20-blender-mcp-animation-pipeline/task-1-report.md`) |
| Blender MCP server | ✅ connected — `ahujasid/mcp-for-blender` v2.3.1 (project scope). Generic code-execution tool confirmed: **`execute_blender_code(code: str, user_prompt: str = "")`** runs arbitrary `bpy`/`bmesh`/`mathutils` Python in the live Blender session — scripts should call this tool directly. Also available: `look` (screenshot the viewport/render/camera), `get_scene_info`, `get_addon_status`, `search_assets`/`import_asset` (Poly Haven/Sketchfab/Poly Pizza — off by default, enable in the Blender addon prefs if needed), `generate_3d` (per-object text-to-3D, costs a credit, off by default). Live-verified end to end from a fresh session after restart (see task-1 report for the full tool list and transcript) | **Register with the absolute path to `uvx.exe`, not the bare `uvx` command** — `claude mcp add blender "<path-to>\uvx.exe" mcp-for-blender` (find that path again anytime with `(Get-Command uvx).Source` in PowerShell). A bare `uvx` resolved fine in the installing shell but Claude Code's own MCP client couldn't find it on PATH when spawning the server (`-32000: Connection closed`), even after `uvx` was confirmed on `PATH` via `winget install astral-sh.uv`. **New MCP server registrations don't become callable until the Claude Code session restarts** — `claude mcp list` can show "Connected" in the same session that ran `claude mcp add`, but its tools won't appear in that session's (or any subagent's) tool list until a fresh session starts. This registration is **local/project-scoped to this worktree's path** — it won't show up from a different working directory; re-run `claude mcp add` there too. Separately, **Blender itself must be running as a normal GUI process (not `--background`) with the addon's MCP server started** (sidebar → MCP for Blender tab → Start MCP Server; auto-starts by default) — otherwise `execute_blender_code` and the other tools have no running Blender to talk to. This looks identical to the registration gotcha above (same `-32000: Connection closed`) but is a different problem — check `netstat -ano \| findstr :9876` for a `LISTENING` line to tell them apart. |
| Manim | ❌ not usable (a stray/broken `manim` package is on this machine — `import manim` succeeds but `from manim import Scene` fails) | `diagram` scenes | `pip install --force-reinstall manim` (also needs a LaTeX distro for math: `winget install MiKTeX.MiKTeX`) |
| Rhubarb Lip Sync | ✅ installed, project-local at `tools/rhubarb/rhubarb.exe` (not on `PATH`) | mouth shapes for `character`/`dialogue` scenes | Downloaded `Rhubarb-Lip-Sync-1.14.0-Windows.zip` from the [releases page](https://github.com/DanielSWolf/rhubarb-lip-sync/releases) and extracted it into `tools/rhubarb/` — `checkRhubarb()` resolves it via `rhubarbBinary()` without needing `PATH` |
| faster-whisper | ✅ installed | word-timed captions | `pip install faster-whisper "av<14"` (the `small` model, ~500MB, downloads automatically on first use) — see the `av` version note below |
| Kokoro TTS | ✅ installed, project-local at `/assets/tts/` | narration/dialogue voices without an API key | `pip install -U kokoro-onnx`, then downloaded `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the [kokoro-onnx releases](https://github.com/thewh1teagle/kokoro-onnx/releases) into `/assets/tts/` |
| ElevenLabs (optional, higher quality) | optional | narration/dialogue voices | API key only — set `ELEVENLABS_API_KEY` in `.env` |
| Freesound API | ✅ key present in `.env` | scripted `sfx`/`music` sourcing (CC0/CC-BY only) | Free signup at [freesound.org/apiv2/apply](https://freesound.org/apiv2/apply/), then set `FREESOUND_API_KEY` in `.env` |

> **`av`/`faster-whisper` version note:** a plain `pip install faster-whisper` resolves a newer `av` package that is incompatible with faster-whisper 1.2.1 — real transcription breaks (silently: `import faster_whisper` still succeeds, so the failure only shows up when `captions` actually runs). If you hit this, run `pip install "av<14"` to pin a compatible version.

Until a tool is installed, the pipeline CLI steps that depend on it (`manim`, `lipsync`, `captions`, Kokoro-based `tts`) are marked optional and will tell you what's missing instead of failing silently.

**Claude Code plugins/MCP servers** (see CLAUDE.md's Tooling section for what each does): the `remotion` and `frontend-design` plugins are connected. The Blender MCP server (`ahujasid/mcp-for-blender`) is registered and connected — see the prerequisites table above for the exact registration gotcha (absolute `uvx.exe` path, and a session restart to pick up the tools). The ElevenLabs MCP is not connected yet — `/voice-design`, `/sfx`, and `/music` need it and will say so and stop rather than fall back silently. `/blender` can now rely on the `execute_blender_code` tool (see the task-1 report under `.superpowers/sdd/2026-11-20-blender-mcp-animation-pipeline/` for the full tool list and schema).

## Optional MCP: Figma (later)

A Figma MCP can be added later to export a character's layers straight to SVG into `/characters/<name>/`, instead of hand-drawing them. The rig's layer naming in Figma must match what `character-animation` expects (`poses/`, `expressions/`, `mouths/` — see `character.json`'s shape) or the exported files won't wire up to the existing rig conventions.

## Commands

**Install dependencies**
```console
npm i --loglevel=error
```

**Start Remotion Studio (preview)**
```console
npm run dev
```

**Render a still / video directly via Remotion CLI**
```console
npx remotion render
```

**Pipeline CLI** (built in Phase 3 of this harness)
```console
npm run reel -- <subcommand>
```

## Known limitations

- **Ad hook variants have no synthesized narration.** `scripts/commands/tts.ts` only loops over `episode.scenes`, never `episode.ad.hookVariants` — so for `kind: "ad"` episodes, none of the 2-4 hook variants' `narration` text is ever synthesized by the `tts` pipeline step, in any run. This is a pre-existing architectural gap (predates the audio pipeline upgrade), not a regression from it. Fixing it is nontrivial enough to need its own task/spec — each hook variant is effectively a separate take that would need its own audio file and its own `durationInFrames` sync, which changes the shape of `tts.ts`'s scene-iteration loop and `audioPathsFor`'s lookup, not just a parameter tweak. Left untouched here; flagging for a future pass.

- **Ad hook-length and cut-length validation are unreliable.** Because ad hook variants never get real synthesized narration (previous bullet), their `durationInFrames` stays at a hand-set placeholder that no `tts` run ever corrects. `checkHook` and `checkDuration`'s ad-cut math both read that placeholder, so a green `validate` on an ad's hook length or cut-length budget does not reflect real spoken timing — it reflects whatever placeholder duration was hand-set. Don't trust ad timing validation as a real signal until the hookVariants-TTS gap above is fixed.

- **Multi-speaker dialogue scenes are voiced by a single voice.** `scripts/commands/tts.ts` synthesizes one audio file per scene by joining all of that scene's `lines[].text` together, voiced entirely using the FIRST line's speaker's voice (`cast[lines[0].speaker].voice`) — so in a scene where two characters speak (e.g. `demo-dialogue`), BOTH characters' lines come out in one character's voice. `lipsync` then derives mouth-shape data from that same single audio file for every on-screen character, so both characters' mouths move identically/simultaneously regardless of who's "speaking" in the script. This is pre-existing architecture in `tts.ts` (per-scene synthesis granularity, not per-line) that predates this plan but only became observable now that dialogue episodes produce real audio. Fixing it means per-line synthesis and per-line lipsync — a larger change, left for a future task.

- **Sourced music tracks are fitted once and not re-fit on later duration changes.** `assets/music/<brief-slug>/` tracks are fitted to the episode's total duration at the moment `music` is run. If scene durations change afterward (e.g. you re-run `tts` after editing narration text), the cached track is NOT automatically refit — `music` skips all work once a `license.json` exists for that brief. If you change an episode's narration after `music` has already run, delete the corresponding `assets/music/<brief-slug>/` folder and re-run `music` to get a correctly-fitted track.

- **Blender-rendered 3D assets built via the MCP pipeline (`assets/3d/<name>/`) need an explicit lighting pass — the scene has no light source at all.** The `restaurant-test-scene` capability-test asset (character animation, independent object animation, camera movement — see `.claude/skills/3d-blender/SKILL.md`'s 3-point lighting guidance) was built and verified correct at the *animation* level (confirmed via pixel-position measurement across extracted frames: the character's pose and the door/ball's state both change exactly on their keyframed schedules, and the camera's framing shifts continuously and monotonically across the sequence), but the render itself is severely underexposed — at native brightness the footage reads as flat, nearly featureless gray, only legible after a significant manual brightness/gamma boost. Root cause, confirmed directly against the live scene (`bpy.data.objects` filtered to `type == 'LIGHT'` returns zero): the character-import step (Task 2 of the Blender animation pipeline work) clears all default scene objects on import, including Blender's default Light, and no later task ever added one back — the dim illumination comes entirely from Eevee's default world background, not a weak-but-present light. No task added the key/fill/rim lighting the `3d-blender` skill already documents as the standard. This is a known, accepted gap for this capability-test asset — the three things that pipeline exists to prove (animation, independent objects, camera movement) are confirmed real and correct, but a real lighting pass (adding actual light objects, not just adjusting an existing one) is needed before any `assets/3d/` output from this pipeline is treated as a finished, viewable deliverable rather than a verification artifact.

## Docs

- Remotion fundamentals: https://www.remotion.dev/docs/the-fundamentals
- Remotion license: free for individuals/companies up to 3 people, commercial use included. Larger clients may need a [company license](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md).
