# Video Harness

Production harness for short-form video (content reels + ads), built as code with Remotion. See `CLAUDE.md` for the hard rules this project follows.

## Prerequisites

| Tool | Status | Needed for | Install |
|---|---|---|---|
| Node.js / npm | ✅ installed (v22.14.0 / 10.9.2) | everything | — |
| git | ✅ installed | version control | — |
| ffmpeg / ffprobe | ✅ installed | audio normalization, render verification | — |
| Python 3 | ✅ installed (3.13.1) | Manim, faster-whisper, Kokoro TTS | — |
| Blender | ❌ not installed | pre-rendering heavy 3D assets | `winget install BlenderFoundation.Blender` |
| Manim | ❌ not usable (a stray/broken `manim` package is on this machine — `import manim` succeeds but `from manim import Scene` fails) | `diagram` scenes | `pip install --force-reinstall manim` (also needs a LaTeX distro for math: `winget install MiKTeX.MiKTeX`) |
| Rhubarb Lip Sync | ✅ installed, project-local at `tools/rhubarb/rhubarb.exe` (not on `PATH`) | mouth shapes for `character`/`dialogue` scenes | Downloaded `Rhubarb-Lip-Sync-1.14.0-Windows.zip` from the [releases page](https://github.com/DanielSWolf/rhubarb-lip-sync/releases) and extracted it into `tools/rhubarb/` — `checkRhubarb()` resolves it via `rhubarbBinary()` without needing `PATH` |
| faster-whisper | ✅ installed | word-timed captions | `pip install faster-whisper "av<14"` (the `small` model, ~500MB, downloads automatically on first use) — see the `av` version note below |
| Kokoro TTS | ✅ installed, project-local at `/assets/tts/` | narration/dialogue voices without an API key | `pip install -U kokoro-onnx`, then downloaded `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the [kokoro-onnx releases](https://github.com/thewh1teagle/kokoro-onnx/releases) into `/assets/tts/` |
| ElevenLabs (optional, higher quality) | optional | narration/dialogue voices | API key only — set `ELEVENLABS_API_KEY` in `.env` |
| Freesound API | ✅ key present in `.env` | scripted `sfx`/`music` sourcing (CC0/CC-BY only) | Free signup at [freesound.org/apiv2/apply](https://freesound.org/apiv2/apply/), then set `FREESOUND_API_KEY` in `.env` |

> **`av`/`faster-whisper` version note:** a plain `pip install faster-whisper` resolves a newer `av` package that is incompatible with faster-whisper 1.2.1 — real transcription breaks (silently: `import faster_whisper` still succeeds, so the failure only shows up when `captions` actually runs). If you hit this, run `pip install "av<14"` to pin a compatible version.

Until a tool is installed, the pipeline CLI steps that depend on it (`manim`, `lipsync`, `captions`, Kokoro-based `tts`) are marked optional and will tell you what's missing instead of failing silently.

**Claude Code plugins/MCP servers** (see CLAUDE.md's Tooling section for what each does): the `remotion` and `frontend-design` plugins are connected. The Blender MCP and ElevenLabs MCP are not connected yet — `/blender`, `/voice-design`, `/sfx`, and `/music` need them and will say so and stop rather than fall back silently.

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

## Docs

- Remotion fundamentals: https://www.remotion.dev/docs/the-fundamentals
- Remotion license: free for individuals/companies up to 3 people, commercial use included. Larger clients may need a [company license](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md).
