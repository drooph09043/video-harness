import fs from "node:fs";
import { run } from "./exec";

/**
 * Audio mastering for a finished render: loudness to ~-14 LUFS (CLAUDE.md) and a true-peak
 * ceiling that survives the AAC encode.
 *
 * Why this is not just `loudnorm`: see `masterAudio` below. The short version is that
 * `loudnorm=TP=-1` hits -1.0 dBTP on PCM and then the lossy encode puts it back over, so the
 * ceiling has to be enforced on the *delivered* file, not on the filter graph's output.
 */

export const LOUDNORM_TARGET = "I=-14:TP=-1:LRA=11";

/**
 * Pre-encode brickwall ceiling, in dBFS, applied with `alimiter` after loudnorm.
 *
 * Measured (docs/specs/phase4-qc-gate.md §2): ffmpeg's AAC encoder overshoots its input's true
 * peak by +0.1 to +2.7 dB depending on content and bitrate, so the pre-encode ceiling has to sit
 * below the delivery ceiling by more than loudnorm's own `TP=-1` leaves. At -2.0 dB with
 * `AUDIO_BITRATE`, all three benchmark episodes land at -1.1 to -1.5 dBTP delivered.
 */
export const PRE_ENCODE_CEILING_DB = -2.0;

/** The ceiling the *delivered* file must satisfy. `scripts/qc/README.md` and the audit both say <= -1 dBTP. */
export const DELIVERED_CEILING_DBTP = -1.0;

/**
 * 192k, not the 131k ffmpeg picked by default for Remotion's 96 kHz stereo AAC.
 *
 * Measured over the benchmark set: at 131 kbps the encoder's true-peak overshoot was +1.2 to
 * +2.7 dB; at 192 kbps the same inputs overshot by only +0.3 to +1.3 dB. A smaller, more
 * predictable overshoot is what lets `PRE_ENCODE_CEILING_DB` hold without having to trim gain
 * (and so without pulling integrated loudness away from -14 LUFS).
 */
export const AUDIO_BITRATE = "192k";

/** Extra dB subtracted on a trim pass so a re-encode lands under the ceiling, not exactly on it. */
export const TRIM_SAFETY_DB = 0.3;

/** Hard cap on trim passes. Each pass is one AAC encode plus one ebur128 measurement. */
export const MAX_TRIM_PASSES = 3;

export const hasAudioStream = (file: string): boolean => {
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

export type LoudnessReading = {
  integratedLufs: number | null;
  truePeakDbtp: number | null;
  loudnessRangeLu: number | null;
};

/**
 * Reads the `ebur128` Summary block of a finished file — i.e. what a player (and `score.py`)
 * actually gets after decoding. This is deliberately a different measurement from
 * `measureLoudness`: that one asks loudnorm what it *would* do to the input, this one asks what
 * the delivered bytes measure.
 */
export const measureDelivered = (file: string): LoudnessReading => {
  const result = run("ffmpeg", [
    "-nostdin",
    "-hide_banner",
    "-i",
    file,
    "-af",
    "ebur128=peak=true",
    "-f",
    "null",
    "-",
  ]);
  const tail = result.stderr.slice(result.stderr.lastIndexOf("Summary:"));
  const grab = (label: string): number | null => {
    const match = tail.match(new RegExp(`${label}:\\s+(-?[\\d.]+|-inf)`));
    if (!match || match[1] === "-inf") return null;
    const value = Number(match[1]);
    return Number.isFinite(value) ? value : null;
  };
  return {
    integratedLufs: grab("I"),
    truePeakDbtp: grab("Peak"),
    loudnessRangeLu: grab("LRA"),
  };
};

/**
 * How much gain to subtract so a re-encode lands under `ceiling`.
 *
 * Returns 0 when the file already satisfies the ceiling. Trimming gain (rather than lowering the
 * limiter further) is what actually converges: the overshoot is the encoder's reconstruction
 * error around transients, which scales with the signal, whereas lowering the limiter ceiling was
 * measured *not* to move the delivered peak reliably (what-is-mcp read -0.6 dBTP at every ceiling
 * from -1.5 to -2.5 dB).
 */
export const trimForCeiling = (
  measuredDbtp: number,
  ceiling: number = DELIVERED_CEILING_DBTP,
  safety: number = TRIM_SAFETY_DB,
): number => (measuredDbtp <= ceiling ? 0 : -(measuredDbtp - ceiling + safety));

type LoudnormStats = {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
};

type LoudnormMeasurement =
  | { ok: true; stats: LoudnormStats }
  | { ok: false; error: string };

/**
 * Pass 1 of two-pass loudnorm: measure-only, no output file (`-f null -`). ffmpeg's loudnorm
 * filter writes its stats as JSON on stderr regardless of the process exit code, so we parse
 * `result.stderr` even though a `-f null` run is expected to exit 0.
 *
 * Returns the raw ffmpeg stderr tail as `error` on failure, so callers can report *why*
 * measurement failed instead of a bare "no stats".
 */
export const measureLoudness = (file: string): LoudnormMeasurement => {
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
    return {
      ok: false,
      error: `loudness measurement stats could not be parsed: ${(err as Error).message}`,
    };
  }
};

/** dB -> linear amplitude, for `alimiter`'s `limit` option (which takes 0.0625..1, not dB). */
export const dbToLinear = (db: number): number => 10 ** (db / 20);

export type MasterResult =
  | {
      ok: true;
      /** null when the render has no audio track yet (tts hasn't run) — nothing was done. */
      reading: LoudnessReading | null;
      trimDb: number;
      passes: number;
    }
  | { ok: false; error: string };

/**
 * Masters the audio of a finished render in place.
 *
 * 1. **Measure** (two-pass loudnorm pass 1).
 * 2. **Normalise + limit once, to PCM.** `loudnorm ... linear=true` for loudness, then an
 *    `alimiter` brickwall at `PRE_ENCODE_CEILING_DB`. `level=disabled` matters: `alimiter`'s
 *    auto-level defaults to *on* and would renormalise the output up to the limit, undoing the
 *    -14 LUFS target. The PCM is kept so every later encode starts from it rather than stacking
 *    another lossy generation.
 * 3. **Encode, then measure the delivered file.** If the decoded true peak is still above
 *    `DELIVERED_CEILING_DBTP`, subtract the measured excess as gain and re-encode *from the PCM*.
 *
 * Step 3 is the part the previous chain was missing, and the reason the overshoot survived three
 * phases: `loudnorm=TP=-1` really does deliver -1.0 dBTP, but it delivers it to the *filter
 * graph*. Re-encoding that to AAC was measured to push how-rag-works from -1.0 to +0.2 dBTP, a
 * +1.2 dB codec overshoot that nothing downstream ever checked. The overshoot is also not a
 * constant — it ranged +0.1 to +2.7 dB over the calibration matrix — so it cannot be absorbed by
 * picking a cleverer fixed ceiling; it has to be measured on the output.
 */
export const masterAudio = (file: string): MasterResult => {
  if (!hasAudioStream(file)) return { ok: true, reading: null, trimDb: 0, passes: 0 };

  const measurement = measureLoudness(file);
  if (!measurement.ok) return { ok: false, error: measurement.error };
  const stats = measurement.stats;

  const pcm = `${file}.master.wav`;
  const normalised = run("ffmpeg", [
    "-y",
    "-nostdin",
    "-i",
    file,
    "-vn",
    "-af",
    [
      `loudnorm=${LOUDNORM_TARGET}`,
      `measured_I=${stats.input_i}`,
      `measured_TP=${stats.input_tp}`,
      `measured_LRA=${stats.input_lra}`,
      `measured_thresh=${stats.input_thresh}`,
      `offset=${stats.target_offset}`,
      "linear=true",
    ].join(":") +
      `,alimiter=limit=${dbToLinear(PRE_ENCODE_CEILING_DB).toFixed(6)}` +
      ":level=disabled:latency=true",
    "-c:a",
    "pcm_f32le",
    pcm,
  ]);
  if (!normalised.ok) {
    if (fs.existsSync(pcm)) fs.rmSync(pcm);
    return {
      ok: false,
      error: `ffmpeg loudnorm/limiter pass failed — ffmpeg stderr: ${normalised.stderr.trim().slice(-500)}`,
    };
  }

  const tmp = `${file}.master.mp4`;
  const cleanup = () => {
    for (const path of [pcm, tmp]) if (fs.existsSync(path)) fs.rmSync(path);
  };

  let trimDb = 0;
  for (let pass = 1; pass <= MAX_TRIM_PASSES; pass++) {
    const args = [
      "-y",
      "-nostdin",
      "-i",
      file,
      "-i",
      pcm,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      AUDIO_BITRATE,
    ];
    if (trimDb !== 0) args.push("-filter:a", `volume=${trimDb.toFixed(2)}dB`);
    args.push(tmp);

    const encoded = run("ffmpeg", args);
    if (!encoded.ok) {
      cleanup();
      return {
        ok: false,
        error: `ffmpeg master encode failed — ffmpeg stderr: ${encoded.stderr.trim().slice(-500)}`,
      };
    }

    const reading = measureDelivered(tmp);
    const peak = reading.truePeakDbtp;
    if (peak === null || peak <= DELIVERED_CEILING_DBTP) {
      fs.rmSync(file);
      fs.renameSync(tmp, file);
      if (fs.existsSync(pcm)) fs.rmSync(pcm);
      return { ok: true, reading, trimDb, passes: pass };
    }
    trimDb += trimForCeiling(peak);
  }

  const final = measureDelivered(tmp);
  cleanup();
  return {
    ok: false,
    error:
      `true peak still above ${DELIVERED_CEILING_DBTP} dBTP after ${MAX_TRIM_PASSES} trim passes ` +
      `(last measured ${final.truePeakDbtp} dBTP, total trim ${trimDb.toFixed(2)} dB)`,
  };
};
