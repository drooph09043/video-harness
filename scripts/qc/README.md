# Reel Benchmark Kit

Compares your current harness ("old") with each upgraded version ("new") on the same topics, using numbers instead of impressions.

> **You no longer run this by hand after every render.** Since Phase 4, `npm run reel -- render`
> scores the files it produces, applies the anti-slide lint, and writes everything to
> `episodes/<slug>/out/qc/` (metrics JSON, contact sheet, a per-scene motion strip, and `qc.md`).
> A lint **error** fails the render; `--qc-warn-only` reports without failing and `--skip-qc`
> skips scoring. To re-score renders you already have without re-rendering:
> `npm run reel -- qc <slug>`.
>
> The thresholds, and the benchmark number justifying each one, are in
> `scripts/lib/antiSlide.ts`. The decision record is `docs/specs/phase4-qc-gate.md`.
> Two metrics below (`cuts_per_min`, `motion_energy_cv`) are reported but deliberately **not**
> gated — see that spec's §3.
>
> The manual invocation documented here is still exactly how the cross-phase comparisons in
> `docs/benchmarks/` are produced; that is what `--label` is for.

## 1. Render the benchmark set
Render these 3 topics with your **current** harness, using the same length (45 s) and format (1080×1920):
1. Why APIs fail
2. How RAG works
3. What is MCP

Put them in `baseline/`. Don't modify the harness before this step. This set is your control.

## 2. Score the videos (automated)
Requirements: ffmpeg on PATH, Python 3.9+, and numpy (`pip install numpy`).
```
python score.py --label old baseline\apis.mp4 baseline\rag.mp4 baseline\mcp.mp4 ^
                --label new phase2\apis.mp4 phase2\rag.mp4 phase2\mcp.mp4 --out results
```
This writes the following to `results/`:
- `summary.md`, a comparison table with flags.
- One `.json` file per video.
- One `_contact.png` contact sheet per video.

| Metric | What it catches | Target |
|---|---|---|
| `static_pct` | Share of time with near-zero motion (the "slide" feel) | < 10% |
| `dead_hold_count`, `longest_static_s` | Frozen holds longer than 1.5 s | 0, < 1.5 s |
| `full_frame_motion_pct` | Camera moves and parallax (most of the frame moving at once) | > 30% |
| `motion_energy_cv` | Rhythm: varied pacing vs. uniform motion | Compare old vs. new |
| `cuts_per_min` | Visual changes | 8–30 for reels |
| `integrated_lufs`, `true_peak_dbtp` | Loudness for social platforms | ≈ −14 LUFS, ≤ −1 dBTP |
| `silence_pct` | Dead air | < 5% |

## 3. Blind human rubric (10 minutes per round)
Rename the files to random IDs so you don't know which video came from which harness. Ideally get 2–3 friends to rate as well. Score each video 1–5 on:
1. **Hook**: would I stop scrolling in the first 2 seconds?
2. **Clarity**: did I understand the concept afterwards?
3. **Visual craft**: does it look designed, or templated?
4. **Motion and camera**: does it feel alive, or like slides?
5. **Variety**: does each scene look different from the last?
6. **Sound**: are the voice, music and SFX polished?
7. **Would I post it** as-is? (yes/no)

## 4. Architecture audit (one-time)
Mark each layer of your harness as **have / partial / missing**. The missing layers become your build order:

| # | Layer | Your harness |
|---|---|---|
| 1 | Research / fact-check agent | |
| 2 | Beat-structured script | |
| 3 | Creative director (style chosen per beat) | |
| 4 | Storyboard + approval gate | |
| 5 | TTS → word timestamps → events (narration as clock) | |
| 6 | Motion library: camera, parallax, transitions, 3D | |
| 7 | Sound design: SFX per event, music ducking | |
| 8 | QC critic: contact sheets + mechanical checks | |
| 9 | Mastering: loudness, captions, safe zones | |
| 10 | Pluggable renderers: Manim, Blender, AI clips | |

## 5. Decision rule
Keep a phase only if it improves the **blind rubric average by ≥ 0.5** *or* fixes at least 2 flags, without raising cost per reel above budget. Otherwise roll it back.
