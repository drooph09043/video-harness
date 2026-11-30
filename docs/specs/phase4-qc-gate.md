# Phase 4 — automatic QC, anti-slide lint, reviewer contact sheets, mastering fix

Scope defined identically in `docs/specs/phase1-beat-engine.md` §8 and
`docs/specs/phase2-camera-engine.md` §10. Branch: stacked on `feat/grammar-pack`.

Root cause 7 of the audit: *the reviewers can't see motion*. `reel-reviewer` had Read/Grep/Glob,
the storyboard and a few stills, and checked structural rules. A scene could pass every rule and
still be a static slide, because nothing measured the rendered video. `scripts/qc/score.py`
existed and a human ran it by hand after every render.

## 1. What is wired up

| | |
|---|---|
| `scripts/lib/master.ts` | audio mastering, extracted out of `render.ts` and fixed (§2) |
| `scripts/lib/antiSlide.ts` | the thresholds and the lint — pure, no I/O (§3) |
| `scripts/lib/qc.ts` | runs `score.py`, writes per-scene strips and `qc.md` (§4) |
| `scripts/commands/render.ts` | masters, verifies, scores and lints every render |
| `scripts/commands/qc.ts` | `npm run reel -- qc <slug>` — re-score existing renders, no re-render |
| `.claude/agents/reel-reviewer.md` | told to look at the strips and the sheet before the numbers |

Artifacts land in `episodes/<slug>/out/qc/`, next to `out/final/`:

```
out/qc/
  qc.md                      metric table + verdict + scene timeline
  <render>.json              raw score.py metrics
  <render>_contact.png       24-tile whole-episode contact sheet (score.py)
  summary.md                 score.py's own summary
  scenes/NN-<sceneId>.png    6-frame motion strip, one per scene
```

`render` fails on an anti-slide error. `--qc-warn-only` reports without failing; `--skip-qc`
skips scoring entirely. The MP4 and the report are written either way — a lint failure is a
verdict on a finished file, not a lost render. If python/numpy is missing, QC is skipped with a
message and the render still succeeds (same convention as `all`'s optional steps).

### A Windows gotcha found while testing the flags

PowerShell's `npm.ps1` shim **strips `--` flags** out of `npm run <script> -- ...`:
`npm run reel -- qc foo --warn-only` reaches the CLI as `qc foo`. It is pre-existing and not
specific to this phase — the same shim turns the documented `npm run reel -- still <slug> 10
--ratio 1:1` into a bare positional `1:1`, so `--ratio`, `--ad` and `--brand` have the same
problem. Under bash the flags arrive intact.

A QC gate that can be silently disabled by a flag the user *believes* they passed is worse than
no flag, so both QC flags also read an environment variable, which survives either shell:
`REEL_SKIP_QC=1`, `REEL_QC_WARN_ONLY=1`. Verified under PowerShell: strict run exits 1,
`REEL_QC_WARN_ONLY=1` run reports the same error and exits 0.

The broader `--ratio`/`--ad`/`--brand` breakage is **not fixed here** — it is a CLI-contract
question beyond this phase, and a boolean flag the shim swallows leaves nothing to recover.

Ad cut-downs are scored and reported but **not** failed. Every recorded benchmark is a 31-32s
content reel; `score.py` analyses at 6 fps and compares thumbnails a second apart, so a 6s cut
yields about five novelty samples. There is no measured basis for a pass/fail bound there.

## 2. The `true_peak_dbtp` overshoot

Flagged at Phase 0 and carried through three phases. Latest before this phase:
how-apis-work -0.5, how-rag-works +0.3, what-is-mcp -0.0 dBTP, against a <= -1.0 target.

### Diagnosis

The chain was two-pass `loudnorm=I=-14:TP=-1:LRA=11:linear=true`, re-encoding audio to AAC with
`-c:v copy`. Isolating each stage on how-rag-works:

| stage | integrated | true peak |
|---|---|---|
| mp4 as delivered | -14.1 LUFS | **+0.3 dBTP** |
| decoded to PCM | -14.1 | +0.3 |
| after the current two-pass loudnorm, still PCM | -14.0 | **-1.0** |
| that same PCM re-encoded to AAC | -14.0 | **+0.2** |

**loudnorm was never the problem.** It delivers exactly -1.0 dBTP — to the filter graph. The
lossy encode that follows pushed it back over by **+1.2 dB**, and nothing downstream ever looked
at the delivered file. `TP=-1` is the *delivery* ceiling being applied *before* the step that
breaks it; the chain had zero codec headroom by construction.

### The overshoot is not a constant

The obvious fix — pick a lower pre-encode ceiling — was measured and does not work on its own.
Sweeping an `alimiter` ceiling against the delivered true peak:

| episode | ceiling -1.5 | -2.0 | -2.5 | -3.0 |
|---|---|---|---|---|
| how-rag-works @96k/131k | -0.2 | -0.5 | -1.3 | **-0.3** |
| what-is-mcp @96k/131k | **+0.6** | -0.5 | -0.9 | -1.2 |
| what-is-mcp @48k/192k | -0.6 | -0.6 | -0.6 | -2.0 |

Overshoot ranged **+0.1 to +2.7 dB** and is not monotonic in the ceiling: on what-is-mcp the
delivered peak sat at -0.6 dBTP for every ceiling from -1.5 to -2.5 dB, and on how-rag-works a
-3.0 dB ceiling delivered a *higher* peak than -2.5 did. The peak is dominated by the encoder's
reconstruction error around transients, not by the input's peak, so it cannot be absorbed by a
cleverer fixed number. This was a genuine surprise and is the reason the fix measures the output.

Bitrate does matter, consistently: at 131 kbps the overshoot was +1.2 to +2.7 dB; at 192 kbps the
same inputs overshot by +0.3 to +1.3 dB. (Remotion emits 96 kHz stereo, for which ffmpeg's
default 131 kbps is thin.) Resampling to 48 kHz was tested and is **not** adopted — it did not
reduce overshoot reliably and the resampler adds inter-sample overshoot of its own.

### The fix

1. Measure (`loudnorm` pass 1, unchanged).
2. Normalise and limit **once, to PCM**: `loudnorm ... linear=true` then `alimiter` brickwall at
   **-2.0 dBFS**, `level=disabled` (its auto-level defaults to *on* and would renormalise the
   output back up to the limit, undoing -14 LUFS) and `latency=true`. The PCM is kept so every
   later encode starts from it instead of stacking another lossy generation.
3. Encode to AAC at **192k**, then **measure the delivered file** with `ebur128`. If the decoded
   true peak is still above -1.0 dBTP, subtract the measured excess plus 0.3 dB as gain and
   re-encode *from the PCM*. Up to 3 passes, then fail loudly.

Gain trim is what converges, where lowering the ceiling did not: trimming scales the whole signal,
so the encoder's reconstruction error scales with it.

### Measured result

| episode | before | after | integrated | passes |
|---|---|---|---|---|
| how-rag-works (full re-render) | +0.3 | **-1.8** | -14.1 LUFS | 1 |
| how-apis-work (chain applied to existing final) | -0.5 | **-1.4** | -14.1 LUFS | 1 |
| what-is-mcp (chain applied to existing final) | -0.0 | **-1.1** | -14.1 LUFS | 1 |

Integrated loudness is unchanged; no loudness was traded for the ceiling. The trim loop did not
need to fire on any benchmark episode — it exists because the measured overshoot reached +2.7 dB
on other configurations, which the -2.0 dB ceiling alone would not cover.

The full re-render of how-rag-works reproduced every motion metric exactly (novelty 45.2,
static 13.4, dead holds 0, longest hold 0.7s, full-frame 56.5, cv 1.23). The only number that
moved is the true peak, so the mastering change is isolated.

## 3. Anti-slide thresholds

Every bound is read off the twelve recorded measurements in `docs/benchmarks/` (three episodes x
four phases). The table and the per-metric justification live in `scripts/lib/antiSlide.ts`, next
to the code that applies them, and `scripts/lib/antiSlide.test.ts` asserts the whole benchmark set
against them so a future change has to confront the real numbers.

The shape of every error bound: it sits in the gap between the **Phase 2/3 range** (the harness as
it ships) and the **Phase 0/1 range** (the slide-like harness the audit was written about). An
error therefore means "the motion stack stopped working", not "this reel could be livelier".
Warn bounds are `score.py`'s own documented targets.

| metric | error | warn | measured gap it sits in |
|---|---|---|---|
| `static_pct` | > 60 | > 15 | P2/P3 worst 27.0 · P1 worst 74.2 |
| `visual_novelty_pct` | < 35 | < 40 | P1 ceiling 31.2 · P2/P3 floor 40.0 |
| `longest_static_s` | > 3.0 | > 1.5 | P2/P3 worst 1.7 · P1 best 3.7 |
| `dead_hold_count` | >= 3 | >= 1 | P2/P3 worst 1 · pre-camera 5-7 |
| `full_frame_motion_pct` | < 20 | < 50 | P1 art-less 15.1/15.7 · P2/P3 floor 54.8 |
| `integrated_lufs` | \|dev\| > 2.0 | > 1.0 | all twelve runs -14.0/-14.1 |
| `true_peak_dbtp` | > -1.0 | — | §2 |
| `silence_pct` | > 15 | > 5 | all twelve runs 0.0 |
| `black_s` | > 1.0 | > 0.3 | all twelve runs 0 |

Verdict on the current benchmark set: **0 errors, 3 warnings.** The warnings are exactly the two
weaknesses the prior phase reports already name — how-apis-work's 1.7s hold
(`camera-engine.md`: "right at or just over the target") and what-is-mcp's 21.6% static
(`grammar-pack.md`). A warn band that stayed silent about them would be lying.

`visual_novelty_pct` is the weakest bound: the measured gap is only 8.8 points wide, so 35 leaves
**5.0 points** of margin under what-is-mcp's 40.0, which has not moved since Phase 2. It is the
bound most likely to need revisiting, and it should be moved with a new measurement, not a guess.

### Two metrics deliberately not gated

- **`cuts_per_min`.** All twelve recorded runs are below `score.py`'s own 8/min bar (P0 7.4/0/0,
  P1 7.4/0/0, P2 1.9/0/0, P3 1.9/0/0), and `camera-engine.md` records it *falling* 7.4 -> 1.9 as
  the motion got better: ffmpeg's `scene>0.20` detector scores a cut relative to its neighbours,
  so continuous motion makes a real cut less exceptional. A gate here would fire on 100% of
  renders including the best-measured one, and would punish the improvement.
- **`motion_energy_cv`.** Fell monotonically on how-apis-work across every phase
  (3.29 -> 2.93 -> 1.26 -> 1.22) while every other metric improved. Both `camera-engine.md` and
  `grammar-pack.md` record the fall as an accepted consequence of continuous idle motion raising
  the baseline everywhere.

Both are still printed in `qc.md` under "Reported, not gated", with the reason.

## 4. Letting the reviewer see motion

`score.py`'s contact sheet samples the episode uniformly. That shows scene-to-scene variety but
says nothing about whether an individual scene moves — which is the exact failure the audit names.
So `render` additionally writes a **per-scene motion strip**: six frames sampled *inside* one
scene, tiled left to right, named `NN-<sceneId>.png`. Six near-identical panels in a row is the
static slide, visible at a glance, and the filename says which scene to go fix.

`qc.md` carries a scene timeline mapping each scene id to its time window, its contact-sheet tile
range, and its strip file, so a reviewer can turn "tile 11 looks frozen" into a scene id.

`reel-reviewer` is told to open the strips first, then the sheet, then the numbers, and to explain
*which scene* is responsible for a flagged metric — the part the metrics cannot say.

## 5. Not done

- **`/check` still only renders stills.** It should run `npm run reel -- qc <slug>` so the
  reviewer has QC artifacts, but `.claude/commands/**` is outside this phase's file scope. The
  agent definition degrades gracefully (reviews structure only and says the artifacts are missing).
- **`ad-reviewer` was not given the same treatment** — the scope named `reel-reviewer`, and the
  thresholds have no measured basis on short cuts anyway (§1).
- **Blind human rubric still not rated** for any phase.
- **The `LowerThird`/`Caption` bottom-anchor overlap** flagged in `beat-engine.md` is still open
  and still outside this phase (it lives in `src/`).
- **Remotion still emits 96 kHz AAC and the harness re-encodes it**, so the deliverable is two
  lossy generations. Rendering with PCM audio (`--audio-codec`) would reduce that to one and make
  the loudnorm measurement exact. Not attempted: it changes the Remotion invocation, and the
  ceiling is already met without it.
