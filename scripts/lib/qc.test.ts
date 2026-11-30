import { describe, expect, it } from "vitest";
import { lintMetrics, type ScoreMetrics } from "./antiSlide";
import { buildQcReport, sceneWindows, type QcEntry } from "./qc";

describe("sceneWindows", () => {
  it("lays scenes end to end at 30fps", () => {
    expect(
      sceneWindows(
        [
          { id: "hook", durationInFrames: 48 },
          { id: "beat-1", durationInFrames: 177 },
        ],
        30,
        90,
      ),
    ).toEqual([
      { id: "hook", startSeconds: 0, endSeconds: 1.6 },
      { id: "beat-1", startSeconds: 1.6, endSeconds: 7.5 },
    ]);
  });

  it("falls back to the default scene length when durationInFrames is absent", () => {
    expect(sceneWindows([{ id: "a" }, { id: "b" }], 30, 90)).toEqual([
      { id: "a", startSeconds: 0, endSeconds: 3 },
      { id: "b", startSeconds: 3, endSeconds: 6 },
    ]);
  });

  it("returns an empty timeline for an empty scene list", () => {
    expect(sceneWindows([], 30, 90)).toEqual([]);
  });
});

const metrics: ScoreMetrics = {
  file: "how-rag-works_9x16_fulls_1.mp4",
  duration_s: 31.3,
  has_audio: true,
  visual_novelty_pct: 45.2,
  static_pct: 13.4,
  dead_hold_count: 0,
  longest_static_s: 0.7,
  full_frame_motion_pct: 56.5,
  motion_energy_cv: 1.23,
  cuts_per_min: 0.0,
  integrated_lufs: -14.1,
  true_peak_dbtp: -1.5,
  silence_pct: 0.0,
  black_s: 0,
};

const entry = (overrides: Partial<QcEntry> = {}): QcEntry => ({
  video: "episodes/how-rag-works/out/final/how-rag-works_9x16_fulls_1.mp4",
  metrics,
  lint: lintMetrics(metrics),
  scenes: sceneWindows(
    [
      { id: "hook", durationInFrames: 48 },
      { id: "beat-1", durationInFrames: 177 },
    ],
    30,
    90,
  ),
  strips: ["qc/scenes/01-hook.png", "qc/scenes/02-beat-1.png"],
  contactSheet: "qc/how-rag-works_9x16_fulls_1_contact.png",
  ...overrides,
});

describe("buildQcReport", () => {
  it("reports a clean render with no findings", () => {
    const report = buildQcReport("how-rag-works", [entry()]);
    expect(report).toContain("# QC — how-rag-works");
    expect(report).toContain("No anti-slide findings.");
    expect(report).not.toContain("**FAIL**");
  });

  it("lists errors under FAIL and warnings separately", () => {
    const failing: ScoreMetrics = { ...metrics, true_peak_dbtp: 0.3, longest_static_s: 1.7 };
    const report = buildQcReport("how-rag-works", [
      entry({ metrics: failing, lint: lintMetrics(failing) }),
    ]);
    expect(report).toContain("**FAIL**");
    expect(report).toContain("`true_peak_dbtp`");
    expect(report).toContain("**Warnings**");
    expect(report).toContain("`longest_static_s`");
  });

  it("always reports the two ungated metrics so they are visible without being enforced", () => {
    const report = buildQcReport("how-rag-works", [entry()]);
    expect(report).toContain("**Reported, not gated**");
    expect(report).toContain("`cuts_per_min` = 0");
    expect(report).toContain("`motion_energy_cv` = 1.23");
  });

  it("maps each scene to its time window, its contact-sheet tiles and its strip", () => {
    const report = buildQcReport("how-rag-works", [entry()]);
    // 31.3s / 24 tiles = 1.304s per tile; beat-1 spans 1.6-7.5s -> tiles 2-6.
    expect(report).toContain("| `hook` | 0.0–1.6s | 1–2 | `scenes/01-hook.png` |");
    expect(report).toContain("| `beat-1` | 1.6–7.5s | 2–6 | `scenes/02-beat-1.png` |");
    expect(report).toContain("one every 1.30s");
  });

  it("renders an em dash for a scene whose strip ffmpeg could not write", () => {
    const report = buildQcReport("how-rag-works", [entry({ strips: [null, null] })]);
    expect(report).toContain("| `hook` | 0.0–1.6s | 1–2 | — |");
  });

  it("omits the contact-sheet section when score.py produced no sheet", () => {
    const report = buildQcReport("how-rag-works", [entry({ contactSheet: null })]);
    expect(report).not.toContain("Whole-episode contact sheet");
    // the per-scene table still renders
    expect(report).toContain("Per-scene motion strips");
  });

  it("sections one heading per rendered file", () => {
    const report = buildQcReport("demo-ad", [
      entry({ video: "a/demo-ad_9x16_6s_1.mp4" }),
      entry({ video: "a/demo-ad_1x1_15s_2.mp4" }),
    ]);
    expect(report).toContain("## demo-ad_9x16_6s_1.mp4");
    expect(report).toContain("## demo-ad_1x1_15s_2.mp4");
  });
});
