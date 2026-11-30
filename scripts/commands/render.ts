import fs from "node:fs";
import path from "node:path";
import { selectScenes, type EpisodeProps } from "../../src/Episode";
import { FORMATS, type AspectRatioId } from "../../src/formats";
import type { CutLength } from "../../src/schema";
import { run } from "../lib/exec";
import { hasAudioStream, masterAudio } from "../lib/master";
import { finalDir } from "../lib/paths";
import { checkScorer, qcDir, runQc, sceneWindows, type SceneWindow } from "../lib/qc";
import {
  buildEpisodeProps,
  remotionRender,
  writePropsFile,
} from "../lib/remotionCli";
import { checkFfmpeg } from "../lib/tools";

const FPS = 30;
const DEFAULT_SCENE_FRAMES = 90;

export type RenderOptions = {
  /** Skip scoring and the anti-slide lint entirely (no python/numpy needed). */
  skipQc?: boolean;
  /** Report anti-slide errors but still exit 0. */
  qcWarnOnly?: boolean;
};

type Target = {
  ratio: AspectRatioId;
  cutLength?: CutLength;
  variant?: number;
  label: string;
};

const ffprobeValue = (file: string, args: string[]): string =>
  run("ffprobe", ["-v", "error", ...args, "-of", "csv=p=0", file])
    .stdout.trim()
    .replace(/,+$/, "");

const verify = (
  file: string,
  expectedWidth: number,
  expectedHeight: number,
  expectedFps: number,
  expectedSeconds: number,
  expectAudio: boolean,
): string[] => {
  const problems: string[] = [];
  const [w, h] = ffprobeValue(file, [
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=width,height",
  ])
    .split(",")
    .map(Number);
  const fpsRaw = ffprobeValue(file, [
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=r_frame_rate",
  ]);
  const fps = fpsRaw.includes("/")
    ? Number(fpsRaw.split("/")[0]) / Number(fpsRaw.split("/")[1])
    : Number(fpsRaw);
  const duration = parseFloat(
    ffprobeValue(file, ["-show_entries", "format=duration"]),
  );

  if (w !== expectedWidth || h !== expectedHeight) {
    problems.push(
      `resolution ${w}x${h}, expected ${expectedWidth}x${expectedHeight}`,
    );
  }
  if (Math.round(fps) !== expectedFps)
    problems.push(`fps ${fps}, expected ${expectedFps}`);
  if (Math.abs(duration - expectedSeconds) > 1) {
    problems.push(
      `duration ${duration.toFixed(1)}s, expected ~${expectedSeconds.toFixed(1)}s`,
    );
  }
  if (expectAudio && !hasAudioStream(file)) {
    problems.push("no audio stream, expected narration audio");
  }
  return problems;
};

const targetsFor = (props: EpisodeProps): Target[] => {
  const ratios = props.episode.aspectRatios;
  if (props.episode.kind === "ad" && props.episode.ad) {
    const ad = props.episode.ad;
    const targets: Target[] = [];
    for (const ratio of ratios) {
      for (const cutLength of ad.cutLengths) {
        for (let variant = 0; variant < ad.hookVariants.length; variant++) {
          targets.push({
            ratio,
            cutLength,
            variant,
            label: `${cutLength}s_${variant + 1}`,
          });
        }
      }
    }
    return targets;
  }
  return ratios.map((ratio) => ({ ratio, label: "fulls_1" }));
};

export const render = async (
  slug: string,
  options: RenderOptions = {},
): Promise<boolean> => {
  const ffmpeg = checkFfmpeg();
  if (!ffmpeg.ok) {
    console.log(`render ${slug}: FAILED — ${ffmpeg.message}`);
    return false;
  }

  const baseProps = await buildEpisodeProps(slug, "9:16");
  const targets = targetsFor(baseProps);
  fs.mkdirSync(finalDir(slug), { recursive: true });

  /** Collected as each target finishes, then scored in one `score.py` invocation at the end. */
  const scored: { video: string; scenes: SceneWindow[]; enforce: boolean }[] = [];

  for (const target of targets) {
    const props = await buildEpisodeProps(
      slug,
      target.ratio,
      target.cutLength,
      target.variant,
    );
    const scenes = selectScenes(
      props.episode,
      target.cutLength,
      target.variant,
    );
    const expectedSeconds =
      scenes.reduce(
        (sum, scene) => sum + (scene.durationInFrames ?? DEFAULT_SCENE_FRAMES),
        0,
      ) / FPS;
    const { width, height } = FORMATS[target.ratio];
    const expectAudio = Object.keys(props.audioPaths ?? {}).length > 0;

    const propsFile = writePropsFile(
      slug,
      `render-${target.ratio}-${target.label}`,
      props,
    );
    const outFile = path.join(
      finalDir(slug),
      `${slug}_${target.ratio.replace(":", "x")}_${target.label}.mp4`,
    );

    const rendered = remotionRender(outFile, propsFile);
    if (!rendered.ok) {
      console.log(
        `render ${slug}: FAILED on ${path.basename(outFile)} — ${rendered.stderr}`,
      );
      return false;
    }

    const mastered = masterAudio(outFile);
    if (!mastered.ok) {
      console.log(
        `render ${slug}: FAILED mastering on ${path.basename(outFile)} — ${mastered.error}`,
      );
      return false;
    }
    if (mastered.reading) {
      const { integratedLufs, truePeakDbtp } = mastered.reading;
      const trim = mastered.trimDb ? `, trim ${mastered.trimDb.toFixed(2)}dB` : "";
      console.log(
        `render ${slug}: ${path.basename(outFile)} mastered to ${integratedLufs} LUFS / ${truePeakDbtp} dBTP` +
          ` (${mastered.passes} encode pass${mastered.passes === 1 ? "" : "es"}${trim})`,
      );
    }

    const problems = verify(outFile, width, height, FPS, expectedSeconds, expectAudio);
    if (problems.length) {
      console.log(
        `render ${slug}: ${path.basename(outFile)} VERIFY FAILED — ${problems.join("; ")}`,
      );
      return false;
    }

    scored.push({
      video: outFile,
      scenes: sceneWindows(scenes, FPS, DEFAULT_SCENE_FRAMES),
      // Ad cut-downs are reported but not failed — see `lintMetrics`'s `enforce` note: the
      // thresholds are calibrated on 31-32s content reels only.
      enforce: target.cutLength === undefined,
    });

    console.log(
      `render ${slug}: ${path.basename(outFile)} ok (${rendered.ms}ms)`,
    );
  }

  console.log(`render ${slug}: done (${targets.length} file(s))`);

  if (options.skipQc) {
    console.log(`render ${slug}: qc skipped (--skip-qc)`);
    return true;
  }

  const scorer = checkScorer();
  if (!scorer.ok) {
    console.log(`render ${slug}: qc skipped — ${scorer.message}`);
    return true;
  }

  const qc = runQc(slug, scored);
  if (!qc.ok || !qc.outcome) {
    console.log(`render ${slug}: FAILED qc — ${qc.error}`);
    return false;
  }

  for (const entry of qc.outcome.entries) {
    const name = path.basename(entry.video);
    for (const finding of entry.lint.findings) {
      const tag = finding.severity === "error" ? "QC FAIL" : "qc warn";
      console.log(`render ${slug}: ${tag} ${name} — ${finding.metric}: ${finding.message}`);
    }
  }
  console.log(
    `render ${slug}: qc ${qc.outcome.errorCount} error(s), ${qc.outcome.warningCount} warning(s)` +
      ` — report ${path.relative(process.cwd(), qc.outcome.reportPath)}, sheets in ${path.relative(process.cwd(), qcDir(slug))}`,
  );

  if (qc.outcome.errorCount > 0 && !options.qcWarnOnly) {
    console.log(
      `render ${slug}: FAILED anti-slide lint (${qc.outcome.errorCount} error(s)).` +
        " The MP4s and the QC report were still written; rerun with --qc-warn-only to ship anyway.",
    );
    return false;
  }
  return true;
};
