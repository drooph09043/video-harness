# Baseline benchmark — Phase 0

Measured before any harness changes, per `docs/research/AUDIT.md` and the 5-phase upgrade plan. Three fixed benchmark episodes, rendered with the harness exactly as it existed on `main` (Kokoro TTS, Freesound SFX/music, procedural `motion` mode, no camera/parallax/beat-engine work yet).

## Episodes

| Slug | Duration | Scenes |
|---|---|---|
| `how-apis-work` | 32.3s | hook/beat-1..4(chart)/takeaway |
| `how-rag-works` | 31.3s | hook/beat-1..4/takeaway |
| `what-is-mcp` | 31.0s | hook/beat-1..4/takeaway |

All 3 rendered with real Kokoro narration, word-highlighted captions, sourced SFX, and ducked music. Verified via `ffprobe`: each has a real AAC audio stream matching its video duration.

## `score.py` results

```
python scripts/qc/score.py --label baseline <3 mp4s> --out docs/benchmarks/baseline
```

| file | duration_s | visual_novelty_pct | static_pct | dead_hold_count | longest_static_s | full_frame_motion_pct | motion_energy_cv | cuts_per_min | integrated_lufs | true_peak_dbtp | silence_pct |
|---|---|---|---|---|---|---|---|---|---|---|---|
| how-apis-work | 32.3 | 18.8 | 16.1 | 1 | 4.5 | 76.2 | 3.29 | 7.4 | -14.0 | -0.5 | 0.0 |
| how-rag-works | 31.3 | 3.2 | 87.6 | 5 | 6.3 | 1.1 | 1.36 | 0.0 | -14.1 | 0.3 | 0.0 |
| what-is-mcp | 31.0 | 0.0 | 89.2 | 5 | 6.7 | 1.1 | 1.48 | 0.0 | -14.1 | -0.0 | 0.0 |

Full per-video JSON and contact sheets: `docs/benchmarks/baseline/*.json`, `docs/benchmarks/baseline/*_contact.png`.

### Flags raised

- **how-apis-work**: static>15% (slide-like); 1 dead hold >1.5s; low visual novelty; <8 cuts/min; true peak > -1 dBTP.
- **how-rag-works**: static>15%; 5 dead holds >1.5s; low visual novelty; little camera/parallax motion; <8 cuts/min; true peak > -1 dBTP.
- **what-is-mcp**: static>15%; 5 dead holds >1.5s; low visual novelty (0.0% — the picture essentially never changes second to second); little camera/parallax motion; <8 cuts/min.

## Reading the numbers

- `how-apis-work` scores noticeably better on `visual_novelty_pct` (18.8%) and `full_frame_motion_pct` (76.2%) than the other two — it's the only episode using Ken Burns backgrounds and a chart scene. That's a real, measured difference in motion, not a proxy artifact.
- `how-rag-works` and `what-is-mcp` are almost entirely static (`static_pct` 87.6% / 89.2%, `cuts_per_min` 0.0) — both are `motion`-mode-only with `backgroundTreatment: "still"` throughout. This is the template-slide problem the audit names as the harness's main visual-novelty root cause.
- `integrated_lufs` lands right at the -14 LUFS target across all three; `true_peak_dbtp` clips the -1 dBTP ceiling on 2 of 3 (how-apis-work -0.5, how-rag-works +0.3) — a mastering-stage issue, not a motion one, and in scope for Phase 4's QC/lint work.
- `dead_hold_count` and `longest_static_s` confirm multi-second frozen holds on the two still-background episodes (5 holds each, up to 6.7s) — exactly the "dead hold" failure mode Phase 2's camera/parallax work targets.

These numbers are the control set phases 1-4 are measured against. Per the decision rule in `scripts/qc/README.md`: keep a phase only if it improves the blind rubric average by ≥0.5 *or* fixes at least 2 flags, without exceeding the ₹3-4k/month budget.

## Blind human rubric

Blind-renamed copies of the 3 renders (random IDs, no filename hints) are at `docs/benchmarks/baseline/blind/`, with the id→episode mapping in `docs/benchmarks/baseline/blind/mapping.json` (not for scoring — keep it until after rating). Rate each 1-5 against the 7-point rubric in `scripts/qc/README.md` §3 (hook, clarity, visual craft, motion/camera, variety, sound, would-post).
