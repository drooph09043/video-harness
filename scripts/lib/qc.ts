import fs from "node:fs";
import path from "node:path";
import {
  INFORMATIONAL_METRICS,
  lintMetrics,
  type LintResult,
  type ScoreMetrics,
} from "./antiSlide";
import { run } from "./exec";
import { outDir, projectRoot } from "./paths";
import type { ToolCheck } from "./tools";

/** Where a render's QC artifacts live: metrics JSON, contact sheet, per-scene strips, qc.md. */
export const qcDir = (slug: string): string => path.join(outDir(slug), "qc");

export const scorerPath = (): string =>
  path.join(projectRoot, "scripts", "qc", "score.py");

/**
 * `score.py` needs python + numpy + ffmpeg. ffmpeg is already checked by `render`; this covers
 * the python side. Treated like `all`'s other optional steps: a missing scorer skips QC with a
 * message rather than failing a render that otherwise succeeded.
 */
export const checkScorer = (): ToolCheck => {
  const result = run("python", ["-c", "import numpy"], {});
  if (!result.ok) {
    return {
      ok: false,
      message:
        "python with numpy not available — `pip install numpy` to enable QC scoring (see scripts/qc/README.md)",
    };
  }
  if (!fs.existsSync(scorerPath())) {
    return { ok: false, message: `scorer missing at ${scorerPath()}` };
  }
  return { ok: true, message: "score.py available" };
};

/**
 * Runs `scripts/qc/score.py` over the given MP4s, writing `<stem>.json`, `<stem>_contact.png`
 * and `summary.md` into `outdir`. Invoked with no `--label` so the filenames stay the plain
 * render stems (the benchmark runs in `docs/benchmarks/` use labels to compare phases; a
 * per-episode QC run has only one phase to report on).
 */
export const runScorer = (
  files: string[],
  outdir: string,
): { ok: boolean; metrics: ScoreMetrics[]; error?: string } => {
  fs.mkdirSync(outdir, { recursive: true });
  const result = run("python", [scorerPath(), ...files, "--out", outdir]);
  const metrics: ScoreMetrics[] = [];
  for (const file of files) {
    const json = path.join(outdir, `${path.basename(file, path.extname(file))}.json`);
    if (fs.existsSync(json)) {
      metrics.push(JSON.parse(fs.readFileSync(json, "utf8")) as ScoreMetrics);
    }
  }
  if (metrics.length !== files.length) {
    return {
      ok: false,
      metrics,
      error: `score.py produced ${metrics.length}/${files.length} metric files — stderr: ${result.stderr.trim().slice(-500)}`,
    };
  }
  return { ok: true, metrics };
};

export type SceneWindow = {
  id: string;
  startSeconds: number;
  endSeconds: number;
};

/** Frames per per-scene motion strip. 6 across a 3-6s scene is ~0.5-1s apart. */
const STRIP_FRAMES = 6;

/**
 * Writes one horizontal filmstrip per scene: `STRIP_FRAMES` frames sampled evenly *inside that
 * scene*, tiled left to right.
 *
 * This is the artifact `score.py`'s whole-episode contact sheet cannot give a reviewer. That
 * sheet samples the episode uniformly, so it shows scene-to-scene variety but says nothing about
 * whether an individual scene moves — which is exactly the failure the audit named ("a scene can
 * pass every rule and still be a static slide"). A per-scene strip answers it directly: six
 * near-identical tiles in a row *is* the static slide, visible at a glance, and the filename says
 * which scene to go fix.
 *
 * Returns one entry per scene, positionally aligned with `scenes`; `null` where ffmpeg produced
 * nothing (so a single failed strip can never shift the rest of the report by one row).
 */
export const writeSceneStrips = (
  video: string,
  scenes: SceneWindow[],
  outdir: string,
): (string | null)[] => {
  const dir = path.join(outdir, "scenes");
  fs.mkdirSync(dir, { recursive: true });
  return scenes.map((scene, index) => {
    const duration = scene.endSeconds - scene.startSeconds;
    if (duration <= 0) return null;
    const file = path.join(
      dir,
      `${String(index + 1).padStart(2, "0")}-${scene.id.replace(/[^\w.-]/g, "_")}.png`,
    );
    // `fps=N/duration` lands STRIP_FRAMES samples inside the window; `tile` pads with the
    // background colour if rounding yields one fewer.
    const result = run("ffmpeg", [
      "-y",
      "-v",
      "error",
      "-ss",
      scene.startSeconds.toFixed(3),
      "-t",
      duration.toFixed(3),
      "-i",
      video,
      "-vf",
      `fps=${STRIP_FRAMES}/${duration.toFixed(3)},scale=200:-2,` +
        `tile=${STRIP_FRAMES}x1:padding=6:margin=6:color=gray`,
      "-frames:v",
      "1",
      file,
    ]);
    return result.ok && fs.existsSync(file) ? file : null;
  });
};

/** Scene start/end seconds from the per-scene frame counts `render` already computes. */
export const sceneWindows = (
  scenes: { id: string; durationInFrames?: number }[],
  fps: number,
  defaultFrames: number,
): SceneWindow[] => {
  let cursor = 0;
  return scenes.map((scene) => {
    const frames = scene.durationInFrames ?? defaultFrames;
    const startSeconds = cursor / fps;
    cursor += frames;
    return { id: scene.id, startSeconds, endSeconds: cursor / fps };
  });
};

export type QcEntry = {
  video: string;
  metrics: ScoreMetrics;
  lint: LintResult;
  scenes: SceneWindow[];
  /** One entry per scene, positionally aligned with `scenes`. */
  strips: (string | null)[];
  contactSheet: string | null;
};

/** `score.py`'s contact sheet is a fixed 6x4 grid. */
export const CONTACT_TILES = 24;

const REPORT_COLUMNS: (keyof ScoreMetrics)[] = [
  "duration_s",
  "visual_novelty_pct",
  "static_pct",
  "dead_hold_count",
  "longest_static_s",
  "full_frame_motion_pct",
  "motion_energy_cv",
  "cuts_per_min",
  "integrated_lufs",
  "true_peak_dbtp",
  "silence_pct",
];

/**
 * Builds `qc.md`: the metric table, the lint verdict, and — the part that makes the pictures
 * usable — a scene timeline mapping each scene id to its time window and its strip file, plus
 * the contact sheet's tile interval so a reviewer can say *which scene* a given tile belongs to.
 *
 * Pure string building, so it is unit-testable without ffmpeg or python.
 */
export const buildQcReport = (slug: string, entries: QcEntry[]): string => {
  const lines: string[] = [
    `# QC — ${slug}`,
    "",
    "Written automatically by `npm run reel -- render`. Metrics from `scripts/qc/score.py`;",
    "thresholds and their benchmark justification in `scripts/lib/antiSlide.ts`, decision record",
    "in `docs/specs/phase4-qc-gate.md`. Re-run without re-rendering: `npm run reel -- qc <slug>`.",
    "",
    "The verdict below is this harness's. The `flags` array inside each `<render>.json` is",
    "`score.py`'s own, kept unchanged so the cross-phase tables in `docs/benchmarks/` stay",
    "comparable — where the two disagree (notably on `cuts_per_min`), the verdict below is the",
    "one that gates a render.",
    "",
  ];

  for (const entry of entries) {
    const name = path.basename(entry.video);
    lines.push(`## ${name}`, "");
    lines.push(
      `| ${REPORT_COLUMNS.join(" | ")} |`,
      `|${"---|".repeat(REPORT_COLUMNS.length)}`,
      `| ${REPORT_COLUMNS.map((c) => String(entry.metrics[c] ?? "")).join(" | ")} |`,
      "",
    );

    if (entry.lint.errors.length) {
      lines.push("**FAIL**", "");
      for (const f of entry.lint.errors) lines.push(`- \`${f.metric}\` — ${f.message}`);
      lines.push("");
    }
    if (entry.lint.warnings.length) {
      lines.push("**Warnings**", "");
      for (const f of entry.lint.warnings) lines.push(`- \`${f.metric}\` — ${f.message}`);
      lines.push("");
    }
    if (!entry.lint.errors.length && !entry.lint.warnings.length) {
      lines.push("No anti-slide findings.", "");
    }

    lines.push("**Reported, not gated**", "");
    for (const metric of Object.keys(INFORMATIONAL_METRICS)) {
      lines.push(`- \`${metric}\` = ${entry.metrics[metric as keyof ScoreMetrics] ?? "?"}`);
    }
    lines.push("");

    const duration = entry.metrics.duration_s ?? 0;
    const perTile = duration ? duration / CONTACT_TILES : 0;

    if (entry.contactSheet) {
      lines.push(
        "**Whole-episode contact sheet** — `" + path.basename(entry.contactSheet) + "`",
        "",
        `${CONTACT_TILES} tiles, left to right then top to bottom, one every ${perTile.toFixed(2)}s.`,
        "",
      );
    }

    if (entry.scenes.length) {
      lines.push(
        "**Per-scene motion strips** — 6 frames sampled inside each scene. Six near-identical",
        "tiles in a row means that scene is a static slide, whatever the storyboard claims.",
        "",
        "| scene | window | contact-sheet tiles | strip |",
        "|---|---|---|---|",
      );
      entry.scenes.forEach((scene, index) => {
        const stripPath = entry.strips[index];
        const strip = stripPath ? `\`scenes/${path.basename(stripPath)}\`` : "—";
        const tiles = perTile
          ? `${Math.floor(scene.startSeconds / perTile) + 1}–${Math.min(CONTACT_TILES, Math.ceil(scene.endSeconds / perTile))}`
          : "—";
        lines.push(
          `| \`${scene.id}\` | ${scene.startSeconds.toFixed(1)}–${scene.endSeconds.toFixed(1)}s | ${tiles} | ${strip} |`,
        );
      });
      lines.push("");
    }
  }

  return lines.join("\n");
};

export type QcOutcome = {
  entries: QcEntry[];
  errorCount: number;
  warningCount: number;
  reportPath: string;
};

/**
 * Scores every rendered file, lints the metrics, writes the per-scene strips and `qc.md`, and
 * reports how many errors/warnings came out. Does not decide what to do about them — `render`
 * owns that.
 */
export const runQc = (
  slug: string,
  targets: { video: string; scenes: SceneWindow[]; enforce: boolean }[],
): { ok: boolean; error?: string; outcome?: QcOutcome } => {
  const outdir = qcDir(slug);
  const scored = runScorer(
    targets.map((t) => t.video),
    outdir,
  );
  if (!scored.ok) return { ok: false, error: scored.error };

  const entries: QcEntry[] = targets.map((target, index) => {
    const metrics = scored.metrics[index];
    const stem = path.basename(target.video, path.extname(target.video));
    const sheet = path.join(outdir, `${stem}_contact.png`);
    return {
      video: target.video,
      metrics,
      lint: lintMetrics(metrics, { enforce: target.enforce }),
      scenes: target.scenes,
      strips: writeSceneStrips(target.video, target.scenes, outdir),
      contactSheet: fs.existsSync(sheet) ? sheet : null,
    };
  });

  const reportPath = path.join(outdir, "qc.md");
  fs.writeFileSync(reportPath, buildQcReport(slug, entries));

  return {
    ok: true,
    outcome: {
      entries,
      errorCount: entries.reduce((sum, e) => sum + e.lint.errors.length, 0),
      warningCount: entries.reduce((sum, e) => sum + e.lint.warnings.length, 0),
      reportPath,
    },
  };
};
