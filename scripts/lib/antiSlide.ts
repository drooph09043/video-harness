/**
 * Anti-slide lint: turns `scripts/qc/score.py`'s metrics into pass / warn / fail.
 *
 * ## Where these numbers come from
 *
 * Every bound below is read off the four recorded benchmark runs — twelve measurements per
 * metric, three fixed episodes (`how-apis-work`, `how-rag-works`, `what-is-mcp`) x four phases:
 *
 * | phase | doc                              |
 * |-------|----------------------------------|
 * | 0     | `docs/benchmarks/baseline.md`     |
 * | 1     | `docs/benchmarks/beat-engine.md`  |
 * | 2     | `docs/benchmarks/camera-engine.md`|
 * | 3     | `docs/benchmarks/grammar-pack.md` |
 *
 * The **error** bound for each motion metric is placed in the gap between the Phase 2/3 range
 * (the camera + grammar harness, which is what the renderer now is) and the Phase 0/1 range (the
 * slide-like harness the audit was written about). An error therefore means "the motion stack has
 * stopped working", not "this reel could be livelier" — it is a regression detector with measured
 * separation, not an aspiration.
 *
 * The **warn** bound is `score.py`'s own documented target where one exists. Several of those
 * still fire on the current benchmark set, and that is deliberate: `docs/benchmarks/grammar-pack.md`
 * records `what-is-mcp` at `static_pct` 21.6 and `docs/benchmarks/camera-engine.md` records
 * `how-apis-work` at `longest_static_s` 1.7 as real, open, unresolved weaknesses. A warning that
 * stayed silent about them would be lying.
 *
 * Two metrics `score.py` flags on are deliberately **not** gated — see `INFORMATIONAL_METRICS`.
 */

export type ScoreMetrics = {
  file: string;
  label?: string;
  duration_s?: number;
  width?: number;
  height?: number;
  fps?: number | null;
  has_audio?: boolean;
  visual_novelty_pct?: number | null;
  static_pct?: number;
  dead_hold_count?: number;
  dead_hold_total_s?: number;
  longest_static_s?: number;
  motion_energy_mean?: number;
  motion_energy_cv?: number;
  full_frame_motion_pct?: number;
  cuts?: number;
  cuts_per_min?: number;
  black_s?: number;
  integrated_lufs?: number | null;
  true_peak_dbtp?: number | null;
  loudness_range_lu?: number | null;
  silence_pct?: number | null;
  flags?: string[];
};

export type Severity = "error" | "warn";

export type LintFinding = {
  severity: Severity;
  metric: string;
  message: string;
};

export type LintResult = {
  findings: LintFinding[];
  errors: LintFinding[];
  warnings: LintFinding[];
  /** Metrics reported but never gated, with the reason. */
  info: string[];
};

export const THRESHOLDS = {
  /**
   * Share of time with near-zero motion — the "slide" metric.
   * Measured: P0 16.1 / 87.6 / 89.2 · P1 15.5 / 74.2 / 74.1 · P2 8.8 / 24.2 / 27.0 ·
   * P3 8.8 / 13.4 / 21.6.
   * error 60 sits between P1's worst (74.2) and P2/P3's worst (27.0): nothing the camera-era
   * harness has ever produced comes near it, and anything that does is back in Phase 0/1 territory.
   * warn 15 is `score.py`'s own "static>15% (slide-like)" flag; still fires on what-is-mcp (21.6).
   */
  staticPct: { error: 60, warn: 15 },

  /**
   * Share of seconds where the picture actually changes (32x18 thumbnails, 1s apart).
   * Measured: P0 18.8 / 3.2 / 0.0 · P1 31.2 / 19.4 / 10.0 · P2 84.4 / 41.9 / 40.0 ·
   * P3 84.4 / 45.2 / 40.0.
   * The measured gap between the P1 ceiling (31.2) and the P2/P3 floor (40.0) is only 8.8 points
   * wide; error 35 is its midpoint. That leaves just **5.0 points** of margin under the current
   * worst episode (what-is-mcp, 40.0, which grammar-pack.md records as not having moved between
   * Phase 2 and Phase 3) — the thinnest margin of any bound here, and the one most likely to need
   * revisiting. It is set from the gap rather than padded downward because a bound below 31.2
   * would no longer separate the camera-era harness from the beat-engine-era one at all.
   * warn 40 is `score.py`'s own threshold; P3's floor is exactly 40.0, so it does not fire today.
   */
  visualNoveltyPct: { error: 35, warn: 40 },

  /**
   * Longest single frozen hold, seconds.
   * Measured: P0 4.5 / 6.3 / 6.7 · P1 4.5 / 4.3 / 3.7 · P2 1.7 / 0.8 / 1.5 · P3 1.7 / 0.7 / 1.5.
   * error 3.0 sits between P3's worst (1.7) and P1's best (3.7).
   * warn 1.5 is `score.py`'s own `STATIC_RUN_S`; still fires on how-apis-work (1.7), which
   * `docs/benchmarks/camera-engine.md` calls out as "right at or just over the target".
   */
  longestStaticS: { error: 3.0, warn: 1.5 },

  /**
   * Count of frozen holds longer than 1.5s.
   * Measured: P0 1 / 5 / 5 · P1 1 / 7 / 5 · P2 1 / 0 / 0 · P3 1 / 0 / 0.
   * error 3 sits between P2/P3's worst (1) and the pre-camera values (5-7).
   * warn 1 matches `score.py` flagging any dead hold at all; still fires on how-apis-work.
   */
  deadHoldCount: { error: 3, warn: 1 },

  /**
   * Share of time most of the frame moves at once — the camera / parallax proxy.
   * Measured: P0 76.2 / 1.1 / 1.1 · P1 76.2 / 15.1 / 15.7 · P2 83.4 / 54.8 / 57.8 ·
   * P3 82.9 / 56.5 / 58.4.
   * error 20 is `score.py`'s own "little camera/parallax motion" flag, and sits above every
   * pre-camera measurement on the art-less episodes (1.1, 15.1, 15.7) and far below every
   * P2/P3 one (>= 54.8). Under 20 means the depth field / camera is effectively off.
   * warn 50 is just under the P2/P3 floor (54.8 over six measurements).
   */
  fullFrameMotionPct: { error: 20, warn: 50 },

  /**
   * |integrated LUFS + 14|. CLAUDE.md: "Voice normalized to ~-14 LUFS".
   * Measured: all twelve runs landed at -14.0 or -14.1, i.e. a 0.1 LU spread.
   * error 2.0 is `score.py`'s own tolerance; warn 1.0 is 10x the observed spread.
   */
  integratedLufsDeviation: { error: 2.0, warn: 1.0 },

  /**
   * Delivered true peak, dBTP. `scripts/qc/README.md` and the audit: <= -1 dBTP.
   * Measured before the Phase 4 mastering fix: P0 -0.5 / 0.3 / -0.0 · P1 -0.1 / -0.0 / 0.2 ·
   * P2 -0.1 / -0.0 / 0.2 · P3 -0.5 / 0.3 / -0.0 — over the ceiling on 2 of 3 in every phase.
   * After the fix: -1.4 / -1.5 / -1.1.
   * No warn band. `scripts/lib/master.ts` now measures the delivered file and trims until it is
   * under the ceiling, so either it is under (nothing to warn about) or the chain failed (error).
   */
  truePeakDbtp: { error: -1.0 },

  /**
   * Dead air. Measured: 0.0 on all twelve runs.
   * warn 5 is `score.py`'s own target; error 15 is 3x that, i.e. a fifth of the reel silent.
   */
  silencePct: { error: 15, warn: 5 },

  /**
   * Black frames, seconds. Measured: 0 on all twelve runs.
   * warn 0.3 is `score.py`'s own flag; error 1.0 is a visible gap, not a transition artifact.
   */
  blackS: { error: 1.0, warn: 0.3 },
} as const;

/**
 * Metrics reported in the QC report but deliberately never gated, with the measured reason.
 * Gating either of these would fire on 100% of recorded renders, including the best-measured one.
 */
export const INFORMATIONAL_METRICS: Record<string, string> = {
  cuts_per_min:
    "not gated: all twelve recorded runs are below score.py's own 8/min bar " +
    "(P0 7.4/0.0/0.0, P1 7.4/0.0/0.0, P2 1.9/0.0/0.0, P3 1.9/0.0/0.0), and " +
    "docs/benchmarks/camera-engine.md records it *falling* 7.4 -> 1.9 as the motion got better — " +
    "ffmpeg's scene>0.20 detector scores a cut relative to its neighbours, so continuous motion " +
    "makes real cuts less exceptional. A gate here would punish the improvement.",
  motion_energy_cv:
    "not gated: fell monotonically on how-apis-work across every phase (3.29 -> 2.93 -> 1.26 -> 1.22) " +
    "while every other metric improved. Both camera-engine.md and grammar-pack.md record the fall " +
    "as an accepted consequence of continuous idle motion raising the baseline everywhere.",
};

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/**
 * Applies the thresholds above to one video's metrics.
 *
 * `enforce: false` downgrades every error to a warning. Used for ad cut-downs: every recorded
 * benchmark is a 31-32s content reel, so there is no measured basis for failing a 6s or 15s cut
 * on metrics whose sampling window (`score.py` analyses at 6 fps and compares thumbnails 1s
 * apart) barely fits inside one.
 */
export const lintMetrics = (
  metrics: ScoreMetrics,
  { enforce = true }: { enforce?: boolean } = {},
): LintResult => {
  const findings: LintFinding[] = [];
  const add = (severity: Severity, metric: string, message: string) => {
    findings.push({
      severity: severity === "error" && !enforce ? "warn" : severity,
      metric,
      message,
    });
  };

  const over = (
    metric: string,
    value: number | null,
    limits: { error: number; warn: number },
    label: string,
    unit = "",
  ) => {
    if (value === null) return;
    if (value > limits.error) {
      add("error", metric, `${label} ${value}${unit} > ${limits.error}${unit}`);
    } else if (value > limits.warn) {
      add("warn", metric, `${label} ${value}${unit} > ${limits.warn}${unit}`);
    }
  };

  const under = (
    metric: string,
    value: number | null,
    limits: { error: number; warn: number },
    label: string,
    unit = "",
  ) => {
    if (value === null) return;
    if (value < limits.error) {
      add("error", metric, `${label} ${value}${unit} < ${limits.error}${unit}`);
    } else if (value < limits.warn) {
      add("warn", metric, `${label} ${value}${unit} < ${limits.warn}${unit}`);
    }
  };

  over("static_pct", num(metrics.static_pct), THRESHOLDS.staticPct, "static", "%");
  under(
    "visual_novelty_pct",
    num(metrics.visual_novelty_pct),
    THRESHOLDS.visualNoveltyPct,
    "visual novelty",
    "%",
  );
  over(
    "longest_static_s",
    num(metrics.longest_static_s),
    THRESHOLDS.longestStaticS,
    "longest frozen hold",
    "s",
  );
  const holds = num(metrics.dead_hold_count);
  if (holds !== null && holds >= THRESHOLDS.deadHoldCount.error) {
    add("error", "dead_hold_count", `${holds} frozen holds >1.5s (>= ${THRESHOLDS.deadHoldCount.error})`);
  } else if (holds !== null && holds >= THRESHOLDS.deadHoldCount.warn) {
    add("warn", "dead_hold_count", `${holds} frozen hold(s) >1.5s`);
  }

  under(
    "full_frame_motion_pct",
    num(metrics.full_frame_motion_pct),
    THRESHOLDS.fullFrameMotionPct,
    "camera/parallax motion",
    "%",
  );
  over("silence_pct", num(metrics.silence_pct), THRESHOLDS.silencePct, "silence", "%");
  over("black_s", num(metrics.black_s), THRESHOLDS.blackS, "black frames", "s");

  const lufs = num(metrics.integrated_lufs);
  if (metrics.has_audio === false) {
    add("warn", "integrated_lufs", "no audio track (tts has not run for this render)");
  } else if (lufs === null) {
    add("error", "integrated_lufs", "no measurable audio loudness");
  } else {
    over(
      "integrated_lufs",
      Math.round(Math.abs(lufs + 14) * 10) / 10,
      THRESHOLDS.integratedLufsDeviation,
      `loudness ${lufs} LUFS, |offset from -14|`,
      " LU",
    );
  }

  const peak = num(metrics.true_peak_dbtp);
  if (peak !== null && peak > THRESHOLDS.truePeakDbtp.error) {
    add(
      "error",
      "true_peak_dbtp",
      `true peak ${peak} dBTP > ${THRESHOLDS.truePeakDbtp.error} dBTP — mastering ceiling breached`,
    );
  }

  return {
    findings,
    errors: findings.filter((f) => f.severity === "error"),
    warnings: findings.filter((f) => f.severity === "warn"),
    info: Object.entries(INFORMATIONAL_METRICS).map(
      ([metric, reason]) => `${metric} = ${metrics[metric as keyof ScoreMetrics] ?? "?"} — ${reason}`,
    ),
  };
};
