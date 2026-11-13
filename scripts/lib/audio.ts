import { run } from "./exec";

export const probeDurationSeconds = (file: string): number => {
  const result = run("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "csv=p=0",
    file,
  ]);
  return result.ok ? parseFloat(result.stdout.trim()) : 0;
};

/** Trims a longer file or loops a shorter one so it matches `targetSeconds`. */
export const fitToDuration = (
  srcFile: string,
  targetSeconds: number,
  destFile: string,
): void => {
  const srcSeconds = probeDurationSeconds(srcFile);
  if (!Number.isFinite(srcSeconds) || srcSeconds <= 0) {
    throw new Error(`fitToDuration: could not read duration of "${srcFile}"`);
  }

  const result =
    srcSeconds >= targetSeconds
      ? run("ffmpeg", ["-y", "-i", srcFile, "-t", String(targetSeconds), "-c", "copy", destFile])
      : run("ffmpeg", [
          "-y",
          "-stream_loop",
          String(Math.ceil(targetSeconds / srcSeconds) - 1),
          "-i",
          srcFile,
          "-t",
          String(targetSeconds),
          "-c",
          "copy",
          destFile,
        ]);

  if (!result.ok) {
    throw new Error(`fitToDuration: ffmpeg failed — ${result.stderr}`);
  }
};
