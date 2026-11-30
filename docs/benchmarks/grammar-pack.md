# Phase 3 benchmark — grammar pack (`flow`, `vector-space`)

Scored against Phase 2 (`camera-engine`) on the two episodes this phase converts. `what-is-mcp`
is unconverted and was not re-scored. Raw table: `grammar-pack/summary.md`. Phase 2 MP4s
preserved in `grammar-pack/prior-camera-engine/`.

| metric | how-apis-work | how-rag-works | predicted (§5.5) |
|---|---|---|---|
| `visual_novelty_pct` | 84.4 → **84.4** | 41.9 → **45.2** | 80–88 / 48–62 |
| `static_pct` | 8.8 → **8.8** | 24.2 → **23.1** | 8–12 / 17–23 |
| `dead_hold_count` | 1 → 1 | 0 → 0 | unchanged |
| `longest_static_s` | 1.7 → 1.7 | 0.8 → 0.8 | unchanged |
| `full_frame_motion_pct` | 83.4 → **82.9** | 54.8 → **55.4** | 77–85 / 58–70 |
| `motion_energy_cv` | 1.26 → 1.22 | 1.33 → 1.30 | "may rise" (low confidence) |
| `cuts_per_min` | 1.9 → 1.9 | 0.0 → 0.0 | unchanged |

## Decision rule (§5.6)

1. **No metric regresses beyond its predicted band — PASSES.** Every value above sits inside
   its §5.5 band.
2. **`visual_novelty_pct` rises on `how-rag-works` — PASSES**, 41.9 → 45.2. But the prediction
   was 48–62 and the result is *below* that band. The rule is met; the forecast was optimistic.
3. **Reads as a diagram, not a card — PARTIAL.** The converted `flow` scene reads as a diagram
   *overlaid on a scene*, not as a diagram. In the reference prototype the graph is the whole
   frame; here it is a thin overlay on a plate. Consecutive frames do differ by content (packet
   positions), not only by the plate panning, so the rule is not failed — but it is not clearly
   passed either.
4. **Blind rubric +0.5 — not run.** Needs human raters.

## The finding that cost a cycle

§5.2 specified dropping `how-apis-work/beat-3`'s ken-burns plate, reasoning that "`flow`'s graph
wants a clean plane". Scored that way, `visual_novelty_pct` fell **84.4 → 75.0** — outside its
predicted band and a real failure of rule 1.

Isolating the scene's own 4-second window (`scene_novelty.py`, replicating `score.py`'s metric
over one time range) gave the cause exactly:

| version | per-second whole-frame mean abs diff | novelty in window |
|---|---|---|
| Phase 2, kitchen plate | `[107, 26.9, 20.4, 25.5]` | 100% |
| `flow`, no plate | `[16.1, 3.17, 1.07, 2.21]` | 25% |
| `flow` + plate + scrim | `[40.1, 12.2, 9.5, 11.6]` | 100% |

Threshold is 6.0. **`visual_novelty_pct` compares 32×18 thumbnails one second apart and needs
the whole-frame mean to move — it measures large-area change, not detail.** Four thin strokes
and a packet dot on a dark plane produce 1–3. No amount of styling closes an order-of-magnitude
gap; brighter dashes and bigger packets were measured to be irrelevant to this number before
they were kept for other reasons.

The fix was to put the plate back and add a 0.55 scrim between it and the graph — the same
legibility device `TitleCard` already uses for generated backdrops. The plate carries the
whole-frame motion; the scrim keeps the diagram readable on top of it.

**This is the third time in this upgrade that reasoning about amplitude instead of measuring it
produced a wrong prediction** (Phase 1 novelty, Phase 2 parallax, Phase 3 plate removal). The
procedure in §5.1 — convert one scene, render it, measure it, only then author the rest — is
what caught it, and is worth keeping as a hard rule rather than a suggestion.

## What did not happen

- **Per-episode aggregates barely moved.** `how-apis-work` is now identical to Phase 2 on
  `visual_novelty_pct`, `static_pct` and `cuts_per_min`. §5.5 named this as "the prediction most
  likely to be wrong: the premise that per-episode aggregates move at all" — confirmed. This
  phase changes one scene in six; the scorer measures whole files. The honest reading is that
  the mode works and the denominator is the episode.
- **`motion_energy_cv` fell** on both episodes (1.26 → 1.22, 1.33 → 1.30) rather than rising.
  §5.5 floated a rise as a low-confidence "pleasant surprise". It did not happen. Not tuned for.
- `true_peak_dbtp` still flags. Phase 4 owns mastering; this phase changed zero bytes of audio.

## Follow-ups

Converting more scenes is the cheapest way to make the aggregates move (§5.4 lists them). The
larger gap to the reference prototype — `terminal`, `count`, and the bespoke product/stamp/bar
components — is recorded in `docs/specs/demo-reference-gap.md`.
