# Audio Pipeline Design

**Date:** 2026-11-13
**Status:** Approved for planning

## Context

This is the first of several planned upgrades to the video-harness, scoped out of a much larger "autonomous cinematic studio" directive. That directive described 6-8 largely independent subsystems (3D environment generation, character walk-cycle animation, full audio production, autonomous multi-stage orchestration, visual quality-control loops, universal creative direction). Several of those — true autonomous 3D scene generation, studio-grade character animation, zero-cost local text-to-video — have no achievable free/local solution on this machine (RTX 3070 8GB, no Blender installed, no Blender/ElevenLabs MCP connected) and are out of scope here. This spec covers the one subsystem that is both fully achievable free/local *and* the current hardest blocker: **every reel currently ships silent**, which CLAUDE.md already treats as an automatic QC failure once a real QC pass exists.

Audio is also a hard dependency for everything downstream (captions need narration timing, lipsync needs narration audio, scene duration currently comes from narration length), so building it first unblocks the most other future work.

Everything below builds on code that already exists and is already correctly shaped — `tts.ts`, `lipsync.ts`, `captions.ts` already call the right tools and are just gated behind `checkTts`/`checkRhubarb`/`checkCaptionsTool`, which currently report "not installed." `MusicBed`/`SfxCue` components and the `license.json`/`commercialUseAllowed` validation plumbing already exist. The gaps are: the tools genuinely aren't installed, there is no SFX/music *sourcing* step at all (the existing `/sfx` and `/music` slash commands are interactive ElevenLabs-MCP calls, and ElevenLabs MCP isn't connected), `SfxCue` is never actually wired into `Episode.tsx`, there's no loudness normalization, and the current narration-required validation rule has a gap (`onScreenText` alone currently satisfies it).

## Goals

- Every `content`/`ad` episode run through `npm run reel -- all <slug>` ends up with: real narration audio, word-synced burned-in captions + `.srt`, sourced SFX cues where authored, a mixed/ducked music bed, lipsync data for on-screen speaking characters — all without any paid API key and without manual file-dropping.
- Stay inside the existing pipeline-CLI/zod-schema/Remotion architecture. No new engine, no new orchestration framework.
- Every sourced asset is licensed and traceable (`license.json`, `ATTRIBUTIONS.md` for CC-BY).

## Non-goals (explicitly out of scope for this spec)

- 3D/Blender asset pipeline bring-up.
- Autonomous multi-stage orchestration beyond what `all.ts` already does, and any visual/frame-level QC loop.
- Creative Director / script-writing intelligence improvements.
- Finishing the ElevenLabs TTS/SFX/music paths beyond their current optional stub status — they remain available if the user later adds an API key or connects the ElevenLabs MCP, but are not built out further here.

## Part 1 — Local tool bring-up (one-time, manual, zero per-use cost)

| Tool | Action | Notes |
|---|---|---|
| Kokoro TTS | `pip install kokoro-onnx`; download `kokoro-v1.0.onnx` + `voices-v1.0.bin` into `/assets/tts/` | ~300MB, free, offline, already the primary path in `checkTts()` |
| faster-whisper | `pip install faster-whisper` | downloads a `small` model (~500MB) on first run |
| Rhubarb Lip Sync | download Windows release zip, extract into new `tools/rhubarb/` (project-local, not system PATH) | matches the rap-harness convention of keeping tool binaries project-local; `checkRhubarb`/`toolExists` need to also probe this path |
| Freesound.org | user creates a free account + API key, stored as `FREESOUND_API_KEY` in `.env` | free tier, no per-call cost; this one signup step cannot be scripted |
| `cast/cast.json` | replace both placeholder voice ids with real Kokoro voice ids | pick voices matching nova's "blunt/sarcastic" and chip's "excited sidekick" descriptions, once Kokoro's voice list is available |

Explicitly **not** finishing: ElevenLabs TTS/SFX/music paths stay optional/manual as they are today.

## Part 2 — Schema and sourcing

### Schema changes

- `src/schema/scene.ts`: add
  ```ts
  sfx: z.array(z.object({
    brief: z.string(),       // author-written search phrase, e.g. "kitchen sizzle"
    startFrame: z.number().int().nonnegative(),
    volume: z.number().min(0).max(1).default(1),
    src: z.string().optional(), // filled in by the `sfx` pipeline step
  })).default([])
  ```
- `src/schema/episode.ts`: change `music` to
  ```ts
  music: z.object({
    brief: z.string(),           // author-written mood/style phrase
    volume: z.number().min(0).max(1).default(0.3),
    track: z.string().optional(), // filled in by the `music` pipeline step
  }).optional()
  ```
  This follows the same author-writes-intent / pipeline-fills-resolved-value pattern already used for `durationInFrames`.

### Freesound client

New `scripts/lib/freesound.ts`:
- `searchSound(query: string, opts: { maxDurationSec?: number }): FreesoundResult[]` — calls `/apiv2/search/text/`, filters results to `license` in `{CC0, CC-BY}` (per user decision), sorts by rating/download-count, returns candidates.
- `downloadSound(result, destPath): Promise<void>` — downloads the preview/original file.
- Shared by both `sfx.ts` and `music.ts`.

### New pipeline commands

- `scripts/commands/sfx.ts` (`npm run reel -- sfx <slug>`): for each scene's `sfx[].brief` lacking a `src`, search Freesound, download into a shared `/assets/sfx/<slug-of-brief>/<file>` (reusable across episodes if the same brief recurs), write `license.json` (`{ source: "freesound", freesoundId, license, author, url, commercialUseAllowed: true, attributionRequired: license === "CC-BY" }`), append an attribution line to project-level `ATTRIBUTIONS.md` when `attributionRequired`, write the resolved absolute-relative path back into `scene.sfx[].src` in `storyboard.json`.
- `scripts/commands/music.ts` (`npm run reel -- music <slug>`): same sourcing flow keyed on `episode.music.brief`, additionally trims or loops (via `ffmpeg`) the downloaded track to fit the already-known total episode duration (requires `tts` to have run first), writes `episode.music.track`.
- This becomes the **default automated path**, replacing `/sfx` and `/music`'s role inside `all` — those two slash commands stay as a manual, interactive alternative for when ElevenLabs MCP is connected, documented as such, but `all.ts` calls the new scripted commands.

### Loudness normalization

**Correction found during planning:** `scripts/commands/render.ts` already applies a final-mix `ffmpeg loudnorm=I=-14:TP=-1:LRA=11` pass (`applyLoudnorm`) to every rendered MP4, gated on the output actually having an audio stream. This already satisfies CLAUDE.md's -14 LUFS rule at the deliverable level — no new normalization work is needed here. `scripts/lib/audio.ts` is still needed, but only for trimming/looping a sourced music track to fit the episode's total duration (see `music.ts` below), not for loudness.

## Part 3 — Wiring and validation

### `Episode.tsx`

- Resolve `scene.sfx[].src` to absolute paths the same way `musicPathFor` already resolves `episode.music.track` (new `sfxPathsFor(episode)` in `renderProps.ts`, returns `Record<sceneId, Array<{src: string; startFrame: number; volume: number}>>`).
- Render one `<SfxCue>` per resolved cue inside each scene's existing `<Sequence>`, using `startFrame` relative to the scene (matches `SfxCue`'s existing prop contract — no changes needed to that component).

### `scripts/commands/all.ts`

- New step order: `tts → captions → lipsync → sfx → music → render`.
- `sfx` can in principle run independently of `tts`, but runs after it for ordering simplicity and because `music` (which must follow `sfx` or at least `tts`) needs final scene durations.

### `src/schema/rules.ts`

- **Behavior change**: the existing "scene needs narration, dialogue lines, or onScreenText" check (currently in `scene.ts`'s `superRefine`) is tightened for `content`/`ad` episodes: `onScreenText` alone no longer satisfies it. A scene must have `narration` or `lines`. This is a deliberate rule change, not an addition — any existing storyboard relying on text-only scenes will start failing `validate` and needs a narration line added.
- **New check**: when `episode.captions` is `true`, `captions/words.json` must exist and contain an entry for every scene id.
- **New check**: any sfx/music asset in use with `attributionRequired: true` in its `license.json` must have a matching line in the project-level `ATTRIBUTIONS.md`.
- No change to the existing ad `commercialUseAllowed` check — both CC0 and CC-BY satisfy it (CC-BY permits commercial use; attribution is a separate, already-handled concern).

## Testing / verification plan

- Unit-level: `freesound.ts`'s license filter (rejects non-CC0/CC-BY results), `audio.ts`'s loudnorm invocation, the tightened `superRefine` rule (text-only scene now fails validate).
- Integration: run `npm run reel -- all` on one existing demo episode (`demo-motion`, narration-only, simplest case) end-to-end once tools are installed; confirm output has audible narration, a `.srt` file, correct LUFS (spot-check via `ffmpeg -af loudnorm=print_format=json -f null -`), and `validate` passes.
- Then run on `how-apis-work` (has dialogue + characters) to exercise `sfx`, `music`, and `lipsync` together.
- Manual listening check on at least one rendered output per run — this spec does not build an automated audio-quality check; a human listen is the verification step for "does this actually sound right," per CLAUDE.md's existing "render a still and check it" workflow pattern.
