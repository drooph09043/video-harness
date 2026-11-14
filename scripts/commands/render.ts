import fs from "node:fs";
import path from "node:path";
import { selectScenes, type EpisodeProps } from "../../src/Episode";
import { FORMATS, type AspectRatioId } from "../../src/formats";
import type { CutLength } from "../../src/schema";
import { run } from "../lib/exec";
import { finalDir } from "../lib/paths";
import {
  buildEpisodeProps,
  remotionRender,
  writePropsFile,
} from "../lib/remotionCli";
import { checkFfmpeg } from "../lib/tools";

type Target = {
  ratio: AspectRatioId;
  cutLength?: CutLength;
  variant?: number;
  label: string;
};

const hasAudioStream = (file: string): boolean => {
  const result = run("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "a",
    "-show_entries",
    "stream=index",
    "-of",
    "csv=p=0",
    file,
  ]);
  return result.ok && result.stdout.trim().length > 0;
};

const ffprobeValue = (file: string, args: string[]): string =>
  run("ffprobe", ["-v", "error", ...args, "-of", "csv=p=0", file])
    .stdout.trim()
    .replace(/,+$/, "");

const LOUDNORM_TARGET = "I=-14:TP=-1:LRA=11";

type LoudnormStats = {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
};

type LoudnormMeasurement = { ok: true; stats: LoudnormStats } | { ok: false; error: string };

/**
 * Pass 1 of two-pass loudnorm: measure-only, no output file (`-f null -`). ffmpeg's loudnorm
 * filter writes its stats as JSON on stderr regardless of the process exit code, so we parse
 * `result.stderr` even though a `-f null` run is expected to exit 0.
 *
 * Returns the raw ffmpeg stderr tail as `error` on failure, so callers can report *why*
 * measurement failed instead of a bare "no stats".
 */
const measureLoudness = (file: string): LoudnormMeasurement => {
  const result = run("ffmpeg", [
    "-i",
    file,
    "-af",
    `loudnorm=${LOUDNORM_TARGET}:print_format=json`,
    "-f",
    "null",
    "-",
  ]);
  const match = result.stderr.match(/\{[\s\S]*\}/);
  if (!match) {
    return {
      ok: false,
      error: `loudness measurement produced no stats — ffmpeg stderr: ${result.stderr.trim().slice(-500)}`,
    };
  }
  try {
    return { ok: true, stats: JSON.parse(match[0]) as LoudnormStats };
  } catch (err) {
    return { ok: false, error: `loudness measurement stats could not be parsed: ${(err as Error).message}` };
  }
};

/**
 * Two-pass loudnorm to ~-14 LUFS. Single-pass loudnorm's true-peak limiting is only
 * approximate — ffmpeg's own docs note it can under-correct on dynamic, transient-heavy
 * content (narration + ducked music + a full-volume sfx cue overlapping at a scene cut is
 * exactly that case, and single-pass was measured to let peaks clip past 0dBFS there). The
 * two-pass form measures real loudness/true-peak/LRA stats first, then applies `linear=true`
 * correction using those measured values, which ffmpeg's docs recommend for this accuracy
 * problem. No-op when the render has no audio track yet (tts hasn't run).
 *
 * Returns `null` on success, or a human-readable reason string on failure (so callers can
 * log *why* loudnorm failed instead of a bare "FAILED loudnorm").
 */
const applyLoudnorm = (file: string): string | null => {
  if (!hasAudioStream(file)) return null;

  const measurement = measureLoudness(file);
  if (!measurement.ok) return measurement.error;
  const stats = measurement.stats;

  const tmp = `${file}.loudnorm.mp4`;
  const result = run("ffmpeg", [
    "-y",
    "-i",
    file,
    "-af",
    `loudnorm=${LOUDNORM_TARGET}:measured_I=${stats.input_i}:measured_TP=${stats.input_tp}:measured_LRA=${stats.input_lra}:measured_thresh=${stats.input_thresh}:offset=${stats.target_offset}:linear=true`,
    "-c:v",
    "copy",
    tmp,
  ]);
  if (!result.ok) {
    return `ffmpeg loudnorm apply pass failed — ffmpeg stderr: ${result.stderr.trim().slice(-500)}`;
  }
  fs.renameSync(tmp, file);
  return null;
};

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

export const render = async (slug: string): Promise<boolean> => {
  const ffmpeg = checkFfmpeg();
  if (!ffmpeg.ok) {
    console.log(`render ${slug}: FAILED — ${ffmpeg.message}`);
    return false;
  }

  const baseProps = await buildEpisodeProps(slug, "9:16");
  const targets = targetsFor(baseProps);
  fs.mkdirSync(finalDir(slug), { recursive: true });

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
      scenes.reduce((sum, scene) => sum + (scene.durationInFrames ?? 90), 0) /
      30;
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

    const loudnormError = applyLoudnorm(outFile);
    if (loudnormError) {
      console.log(
        `render ${slug}: FAILED loudnorm on ${path.basename(outFile)} — ${loudnormError}`,
      );
      return false;
    }

    const problems = verify(outFile, width, height, 30, expectedSeconds, expectAudio);
    if (problems.length) {
      console.log(
        `render ${slug}: ${path.basename(outFile)} VERIFY FAILED — ${problems.join("; ")}`,
      );
      return false;
    }

    console.log(
      `render ${slug}: ${path.basename(outFile)} ok (${rendered.ms}ms)`,
    );
  }

  console.log(`render ${slug}: done (${targets.length} file(s))`);
  return true;
};
