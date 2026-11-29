# Audit: `drooph09043/video-harness` vs. the recommended architecture

Audited commit `6e8db82` (2026-11-20, "Add Blender MCP animation pipeline implementation plan"). Audit date: 2026-11-29. The audit was read-only; no code was changed.

## TL;DR
- **The plumbing is good.** This is a well-engineered harness, further along than most public projects:
  - zod-validated storyboard contract
  - a resumable CLI pipeline (`all`)
  - Kokoro/ElevenLabs TTS, with scene durations derived from narration
  - faster-whisper word captions
  - Rhubarb lip sync
  - licence-tracked Freesound SFX and music
  - music ducking
  - two-pass loudnorm to −14 LUFS
  - brand tokens, safe areas, reviewer agents, token-budget rules
- **The slides come from the visual layer.** That layer is 1 scene = 1 template = 1 still picture, so the output reads as slides.
- **The fix is targeted.** It does not need a new engine, and it should not start with the Blender MCP plan.

## Baseline measurement (`how-apis-work`)
I rendered the committed episode in a cloud sandbox and scored it with `reel_benchmark/score.py`.

**Caveat:** narration audio isn't committed (it is gitignored), so the audio numbers below are music-only and pre-loudnorm. **Ignore the audio numbers; the visual numbers are valid.**

| Metric | Value | Reading |
|---|---|---|
| visual_novelty_pct | **22.6%** | In ~77% of seconds the picture is the same as one second earlier |
| static_pct | 19.4% | Understated, because the Ken Burns drift on stills counts as "motion" |
| longest_static_s | 5.2 s | The 200 ms bar chart holds for ~5 s after it finishes growing |
| cuts_per_min | 7.5 | Six scenes in 32 s; each picture is held for 5–7 s |

**Contact sheet findings** (24 frames across 32 s):
- `beat-1` shows the **same illustration for ~6.5 s**, with the entire narration sentence in a small lower-third box.
- `beat-2` and `beat-3` **reuse the same kitchen illustration back to back** for ~11 s.
- The chart grows, then sits still.
- The takeaway is a paragraph of text over the reused dining-room plate.
- The hook's second word ("what?") is **nearly invisible**. It appears to be still mid-spring or low contrast at that frame; check `KineticTitle` stagger vs. hook length.
- There is a fully blank dark frame between the chart and the takeaway: a fade-in from an empty background.

## Root causes, traced to code
1. **On-screen visuals are the narration text.** `SceneVisual.tsx` builds `text = onScreenText ?? narration`, then feeds it to `LowerThird name={text}`, `TitleCard title={text}` or `KineticTitle words={...}`. In practice the scene *is* its script line, typeset.
2. **There are no sub-scene events.**
   - Word timestamps already exist (`captions/words.json`), but only `Caption` uses them. Visuals never react to the words.
   - `durationInFrames` is per scene, and nothing happens inside a scene after the entrance spring.
   - SFX `startFrame` values are hand-written; `how-apis-work` has 1 SFX in 32 s.
3. **The motion vocabulary is entrance-only.**
   - Each component springs in once and then holds.
   - "Camera" means Ken Burns on a flat plate: scale 1→1.08 linear over the scene, with no easing.
   - There's no parallax, no layer depth and no continuous secondary motion.
4. **Generated images are dead plates.** The Gemini stills can't animate, so the "world" never changes inside a beat. The `visual-world` skill itself warns about this ("Reusing one static backdrop… fails the pacing rule").
5. **There is no technical-explainer vocabulary.** The 9 modes cover generic reel needs (title, lower third, chart, product, broll). There is no flow-diagram / packet-on-path, isometric infrastructure, vector-space or code/terminal grammar, which are the primitives your topics (APIs, RAG, MCP, agents) need.
6. **Live 3D is a placeholder.** `case "3d"` with `source: "live"` renders a single `boxGeometry`, and the camera rig uses linear `t` (no easing).
7. **The reviewers can't see motion.** `reel-reviewer` only has Read/Grep/Glob, reads the storyboard plus a few stills, and checks rules about structure (hook ≤ 60 frames, ≤ 6 s per scene). A scene can pass every rule and still be a slide. Nothing measures the rendered video.
8. **Transitions are mostly hard cuts or fades on `transitionIn` only.** `transitionOut` is declared in the schema but never used by `SceneTransition`. There are no motivated transitions (match cut, mask wipe from an element, whip).

## 10-layer audit

| # | Layer | Status | Evidence |
|---|---|---|---|
| 1 | Research / fact-check agent | **Missing** (ads have a `claims[].proofNote` rule; content reels don't) | `schema/episode.ts` claimSchema; no research step in `/new-reel` |
| 2 | Beat-structured script | **Have** | `explainer-script`, `hook-writing` skills; `script.md` |
| 3 | Creative director (grammar per beat) | **Partial** | `visual-world` (setting/cast/props) + `visual-modes` (pick one of 9 modes). Coarse: chooses a mode per scene, not motion/camera/events per word |
| 4 | Storyboard + approval gate | **Partial** | `storyboard.json` + `still` command; no explicit approval step or storyboard contact sheet |
| 5 | TTS → word timestamps → visual events | **Partial** | TTS sets scene duration; Whisper words exist but drive captions only |
| 6 | Motion library: camera, parallax, transitions, 3D | **Weak** | Entrance springs, Ken Burns, 5 basic transitions, placeholder 3D |
| 7 | Sound design | **Partial–good** | Licensed SFX/music pipeline, ducking, loudnorm. Missing: SFX auto-placed on visual events |
| 8 | QC critic on rendered output | **Partial** | `render.ts` verifies format and audio stream; reviewers judge structure. No motion/novelty metrics, no contact-sheet review |
| 9 | Mastering | **Have** | Two-pass loudnorm −14 LUFS/−1 TP, captions + SRT, safe areas |
| 10 | Pluggable renderers (Manim / Blender / AI clips) | **Partial** | Manim and prerendered 3D slots exist (Manim currently broken on your machine per README); Blender not installed; AI clips only as manual Gemini stills |

## Keep as-is (better than, or equal to, the reference projects)
- zod schema + `validate` rules as the contract between agents and renderer.
- `npm run reel -- all` pipeline with optional-step tool checks.
- Licence tracking (`license.json`, `ATTRIBUTIONS.md` check), originality rules.
- Two-pass loudnorm, music ducking, captions + SRT.
- Brand tokens and format safe areas.
- Token-budget and model-routing conventions in `CLAUDE.md`.
- The spec → plan → verify discipline in `docs/superpowers/`.

## Change of direction: the Blender MCP plan
`docs/superpowers/plans/2026-11-20-blender-mcp-animation-pipeline.md` drives Blender **through MCP** with Mixamo characters. My recommendation is to **pause it** and put Blender behind headless `bpy` scripts later (phase 6):
- Live MCP sessions are token-heavy and unreliable for camera animation (see research `02`, §C).
- More importantly, Blender doesn't fix root causes 1–5. Those live in the Remotion layer that every scene goes through.

## Recommended build order for this repo
Each step is local and free, which fits ₹3–4k/month, and each is measured against the baseline above.

1. **Beat engine (word-timed events)**
   - Add `scene.beats[]`, each anchored to a narration word (`at: "word:request"`), with an action (show/move/highlight/swap/camera) and optional SFX.
   - Resolve the anchors from `captions/words.json` into frames in `renderProps`.
   - Auto-add SFX per event type.
   - *Fixes 2 and 7 partially.*
2. **Stop typesetting the narration**
   - On-screen text becomes ≤5-word keywords from `beats`, never the full narration (captions already carry the words).
   - Lint rule: `onScreenText` ≤ 5 words.
   - *Fixes 1.*
3. **Technical explainer grammar pack** (new visual modes / templates), all driven by beats:
   - `flow`: nodes + packets on bezier paths, request/response, status codes.
   - `stack`: layered architecture with camera push between layers.
   - `isometric`: live R3F infrastructure (servers, DB, queue, client) with orthographic camera trucking.
   - `vector-space`: R3F point cloud, query orb, k-nearest glow (RAG).
   - `terminal`: typed code/CLI with highlight boxes (MCP, APIs).
4. **Camera and depth layer** for every 2D scene:
   - Eased push/truck/rack between beat targets.
   - Three parallax planes.
   - Idle secondary motion.
   - Eased Ken Burns with layered cut-outs instead of linear zoom on flat plates.
5. **Motivated transitions:** implement `transitionOut`; add match-cut (shared element), mask-from-element and whip.
6. **Anti-slide lint + video QC:** add `score.py` metrics to `render.ts` (fail or warn if `visual_novelty_pct` < 60%, or there's any hold > 1.5 s). Give `reel-reviewer` the contact sheet.
7. **Creative Director upgrade:** extend `visual-world` to output a per-beat grammar plan with a variety constraint and history of recent reels.
8. *Later:* headless Blender hero shots, API accent clips (Kling/Veo Lite, ~₹200–250 per reel), and a 2D character rig on the beat engine.

**Targets for `how-apis-work` after steps 1–6:**
- `visual_novelty_pct` ≥ 60%
- longest static hold ≤ 1.5 s
- cuts or beat events ≥ 15/min
- blind rubric average +0.5 over the baseline
