import { describe, expect, it } from "vitest";
import {
  INFORMATIONAL_METRICS,
  lintMetrics,
  THRESHOLDS,
  type ScoreMetrics,
} from "./antiSlide";

/**
 * The recorded benchmark set, verbatim from `docs/benchmarks/*.md`. These exist so a future
 * threshold change has to confront the real numbers: the Phase 2/3 rows must stay clean of
 * errors (they are the harness as it ships) and the Phase 0/1 rows must still be caught (they
 * are the slide-like harness the audit was written about).
 */
const BENCH = {
  // docs/benchmarks/baseline.md
  p0_apis: { visual_novelty_pct: 18.8, static_pct: 16.1, dead_hold_count: 1, longest_static_s: 4.5, full_frame_motion_pct: 76.2, cuts_per_min: 7.4, motion_energy_cv: 3.29 },
  p0_rag: { visual_novelty_pct: 3.2, static_pct: 87.6, dead_hold_count: 5, longest_static_s: 6.3, full_frame_motion_pct: 1.1, cuts_per_min: 0.0, motion_energy_cv: 1.36 },
  p0_mcp: { visual_novelty_pct: 0.0, static_pct: 89.2, dead_hold_count: 5, longest_static_s: 6.7, full_frame_motion_pct: 1.1, cuts_per_min: 0.0, motion_energy_cv: 1.48 },
  // docs/benchmarks/beat-engine.md
  p1_apis: { visual_novelty_pct: 31.2, static_pct: 15.5, dead_hold_count: 1, longest_static_s: 4.5, full_frame_motion_pct: 76.2, cuts_per_min: 7.4, motion_energy_cv: 2.93 },
  p1_rag: { visual_novelty_pct: 19.4, static_pct: 74.2, dead_hold_count: 7, longest_static_s: 4.3, full_frame_motion_pct: 15.1, cuts_per_min: 0.0, motion_energy_cv: 2.23 },
  p1_mcp: { visual_novelty_pct: 10.0, static_pct: 74.1, dead_hold_count: 5, longest_static_s: 3.7, full_frame_motion_pct: 15.7, cuts_per_min: 0.0, motion_energy_cv: 2.23 },
  // docs/benchmarks/camera-engine.md
  p2_apis: { visual_novelty_pct: 84.4, static_pct: 8.8, dead_hold_count: 1, longest_static_s: 1.7, full_frame_motion_pct: 83.4, cuts_per_min: 1.9, motion_energy_cv: 1.26 },
  p2_rag: { visual_novelty_pct: 41.9, static_pct: 24.2, dead_hold_count: 0, longest_static_s: 0.8, full_frame_motion_pct: 54.8, cuts_per_min: 0.0, motion_energy_cv: 1.33 },
  p2_mcp: { visual_novelty_pct: 40.0, static_pct: 27.0, dead_hold_count: 0, longest_static_s: 1.5, full_frame_motion_pct: 57.8, cuts_per_min: 0.0, motion_energy_cv: 1.32 },
  // docs/benchmarks/grammar-pack.md
  p3_apis: { visual_novelty_pct: 84.4, static_pct: 8.8, dead_hold_count: 1, longest_static_s: 1.7, full_frame_motion_pct: 82.9, cuts_per_min: 1.9, motion_energy_cv: 1.22 },
  p3_rag: { visual_novelty_pct: 45.2, static_pct: 13.4, dead_hold_count: 0, longest_static_s: 0.7, full_frame_motion_pct: 56.5, cuts_per_min: 0.0, motion_energy_cv: 1.23 },
  p3_mcp: { visual_novelty_pct: 40.0, static_pct: 21.6, dead_hold_count: 0, longest_static_s: 1.5, full_frame_motion_pct: 58.4, cuts_per_min: 0.0, motion_energy_cv: 1.29 },
};

/** Benchmark motion numbers + clean audio (the Phase 4 mastering chain's measured output). */
const withAudio = (motion: object): ScoreMetrics => ({
  file: "test.mp4",
  duration_s: 31.3,
  has_audio: true,
  integrated_lufs: -14.1,
  true_peak_dbtp: -1.4,
  silence_pct: 0.0,
  black_s: 0,
  ...motion,
});

const metricsOf = (findings: { metric: string }[]) => findings.map((f) => f.metric).sort();

describe("lintMetrics — against the recorded benchmarks", () => {
  it("passes every Phase 2 and Phase 3 render with no errors", () => {
    for (const key of ["p2_apis", "p2_rag", "p2_mcp", "p3_apis", "p3_rag", "p3_mcp"] as const) {
      const result = lintMetrics(withAudio(BENCH[key]));
      expect(result.errors, `${key} should raise no errors`).toEqual([]);
    }
  });

  it("errors on every Phase 0 baseline render — the harness the audit was written about", () => {
    for (const key of ["p0_rag", "p0_mcp"] as const) {
      const result = lintMetrics(withAudio(BENCH[key]));
      expect(metricsOf(result.errors), `${key}`).toEqual([
        "dead_hold_count",
        "full_frame_motion_pct",
        "longest_static_s",
        "static_pct",
        "visual_novelty_pct",
      ]);
    }
    // how-apis-work is the one Phase 0 episode with Ken Burns + a chart: its static_pct (16.1)
    // and full_frame_motion_pct (76.2) are fine, so only the frozen hold and the novelty fail.
    expect(metricsOf(lintMetrics(withAudio(BENCH.p0_apis)).errors)).toEqual([
      "longest_static_s",
      "visual_novelty_pct",
    ]);
  });

  it("still errors on the Phase 1 renders — beats alone were half a fix", () => {
    for (const key of ["p1_apis", "p1_rag", "p1_mcp"] as const) {
      expect(lintMetrics(withAudio(BENCH[key])).errors.length, `${key}`).toBeGreaterThan(0);
    }
  });

  it("warns, without failing, on the open weaknesses the Phase 2/3 reports name", () => {
    // grammar-pack.md: what-is-mcp static_pct 21.6, still over score.py's 15% slide flag.
    expect(metricsOf(lintMetrics(withAudio(BENCH.p3_mcp)).warnings)).toEqual(["static_pct"]);
    // camera-engine.md: how-apis-work longest_static_s 1.7, "right at or just over the target".
    expect(metricsOf(lintMetrics(withAudio(BENCH.p3_apis)).warnings)).toEqual([
      "dead_hold_count",
      "longest_static_s",
    ]);
    // how-rag-works is clean on both at Phase 3.
    expect(lintMetrics(withAudio(BENCH.p3_rag)).warnings).toEqual([]);
  });

  it("never gates cuts_per_min or motion_energy_cv", () => {
    // Every recorded run is under score.py's 8 cuts/min bar, including the best-measured one.
    for (const key of Object.keys(BENCH) as (keyof typeof BENCH)[]) {
      const result = lintMetrics(withAudio(BENCH[key]));
      expect(metricsOf(result.findings)).not.toContain("cuts_per_min");
      expect(metricsOf(result.findings)).not.toContain("motion_energy_cv");
    }
    expect(Object.keys(INFORMATIONAL_METRICS).sort()).toEqual([
      "cuts_per_min",
      "motion_energy_cv",
    ]);
  });

  it("reports both informational metrics with their measured values", () => {
    const result = lintMetrics(withAudio(BENCH.p3_rag));
    expect(result.info.some((line) => line.startsWith("cuts_per_min = 0"))).toBe(true);
    expect(result.info.some((line) => line.startsWith("motion_energy_cv = 1.23"))).toBe(true);
  });
});

describe("lintMetrics — error bounds sit in the measured gap", () => {
  it("separates the Phase 2/3 novelty floor (40.0) from the Phase 1 ceiling (31.2)", () => {
    // The tightest bound in the table: an 8.8-point gap, 5.0 points of margin under the
    // current worst episode. If this ever has to move, move it with a new measurement.
    expect(THRESHOLDS.visualNoveltyPct.error).toBeGreaterThan(31.2);
    expect(THRESHOLDS.visualNoveltyPct.error).toBeLessThan(40.0);
  });

  it("separates the Phase 2/3 static_pct worst (27.0) from the Phase 1 worst (74.2)", () => {
    expect(THRESHOLDS.staticPct.error).toBeGreaterThan(27.0);
    expect(THRESHOLDS.staticPct.error).toBeLessThan(74.2);
  });

  it("separates the Phase 2/3 longest hold (1.7s) from the Phase 1 best (3.7s)", () => {
    expect(THRESHOLDS.longestStaticS.error).toBeGreaterThan(1.7);
    expect(THRESHOLDS.longestStaticS.error).toBeLessThanOrEqual(3.7);
  });

  it("separates the Phase 2/3 camera-motion floor (54.8%) from the Phase 1 values (15.1%)", () => {
    expect(THRESHOLDS.fullFrameMotionPct.error).toBeGreaterThan(15.7);
    expect(THRESHOLDS.fullFrameMotionPct.error).toBeLessThan(54.8);
  });

  it("separates the Phase 2/3 dead-hold worst (1) from the pre-camera values (5)", () => {
    expect(THRESHOLDS.deadHoldCount.error).toBeGreaterThan(1);
    expect(THRESHOLDS.deadHoldCount.error).toBeLessThanOrEqual(5);
  });
});

describe("lintMetrics — audio", () => {
  it("fails a true peak over the -1 dBTP ceiling, as every pre-Phase-4 render did", () => {
    // docs/benchmarks/grammar-pack.md: how-rag-works measured +0.3 dBTP.
    const result = lintMetrics(withAudio({ ...BENCH.p3_rag, true_peak_dbtp: 0.3 }));
    expect(metricsOf(result.errors)).toEqual(["true_peak_dbtp"]);
  });

  it("passes the true peaks the Phase 4 mastering chain measured (-1.1 to -1.5 dBTP)", () => {
    for (const peak of [-1.1, -1.4, -1.5]) {
      const result = lintMetrics(withAudio({ ...BENCH.p3_rag, true_peak_dbtp: peak }));
      expect(result.findings.filter((f) => f.metric === "true_peak_dbtp")).toEqual([]);
    }
  });

  it("has no true-peak warn band — the chain either clears the ceiling or fails", () => {
    expect(THRESHOLDS.truePeakDbtp).not.toHaveProperty("warn");
  });

  it("accepts the -14.0/-14.1 LUFS every recorded run landed on", () => {
    for (const lufs of [-14.0, -14.1]) {
      const result = lintMetrics(withAudio({ ...BENCH.p3_rag, integrated_lufs: lufs }));
      expect(result.findings.filter((f) => f.metric === "integrated_lufs")).toEqual([]);
    }
  });

  it("warns then errors as loudness drifts from -14", () => {
    expect(metricsOf(lintMetrics(withAudio({ ...BENCH.p3_rag, integrated_lufs: -15.5 })).warnings))
      .toContain("integrated_lufs");
    expect(metricsOf(lintMetrics(withAudio({ ...BENCH.p3_rag, integrated_lufs: -17 })).errors))
      .toContain("integrated_lufs");
  });

  it("warns rather than errors when the render has no audio yet (tts has not run)", () => {
    const result = lintMetrics({
      file: "silent.mp4",
      has_audio: false,
      integrated_lufs: null,
      ...BENCH.p3_rag,
    });
    expect(metricsOf(result.errors)).not.toContain("integrated_lufs");
    expect(metricsOf(result.warnings)).toContain("integrated_lufs");
  });

  it("errors when a file claims audio but no loudness can be measured", () => {
    const result = lintMetrics({
      file: "broken.mp4",
      has_audio: true,
      integrated_lufs: null,
      ...BENCH.p3_rag,
    });
    expect(metricsOf(result.errors)).toContain("integrated_lufs");
  });
});

describe("lintMetrics — enforce:false (ad cut-downs)", () => {
  it("downgrades every error to a warning and keeps the message", () => {
    const strict = lintMetrics(withAudio(BENCH.p0_rag));
    const lenient = lintMetrics(withAudio(BENCH.p0_rag), { enforce: false });
    expect(strict.errors.length).toBeGreaterThan(0);
    expect(lenient.errors).toEqual([]);
    expect(lenient.warnings.length).toBe(strict.findings.length);
    expect(metricsOf(lenient.warnings)).toEqual(metricsOf(strict.findings));
  });
});

describe("lintMetrics — missing metrics", () => {
  it("skips any metric score.py did not produce rather than treating it as 0", () => {
    const result = lintMetrics({ file: "short.mp4", has_audio: false });
    expect(result.errors).toEqual([]);
    expect(metricsOf(result.warnings)).toEqual(["integrated_lufs"]);
  });

  it("ignores a null visual_novelty_pct (score.py returns null for clips under ~1s)", () => {
    const result = lintMetrics(withAudio({ ...BENCH.p3_rag, visual_novelty_pct: null }));
    expect(metricsOf(result.findings)).not.toContain("visual_novelty_pct");
  });
});
