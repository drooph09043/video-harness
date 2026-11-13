import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { run } from "./exec";
import { fitToDuration, probeDurationSeconds } from "./audio";

describe("fitToDuration", () => {
  let tmpDir: string;
  let srcFile: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "audio-test-"));
    srcFile = path.join(tmpDir, "src.wav");
    // 2 seconds of silence — a real, tiny audio file, no network/binary assets needed.
    const result = run("ffmpeg", [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "anullsrc=r=44100:cl=mono",
      "-t",
      "2",
      srcFile,
    ]);
    if (!result.ok) throw new Error(`setup failed: ${result.stderr}`);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("trims a file longer than the target", () => {
    const dest = path.join(tmpDir, "trimmed.wav");
    fitToDuration(srcFile, 1, dest);
    expect(probeDurationSeconds(dest)).toBeGreaterThan(0.8);
    expect(probeDurationSeconds(dest)).toBeLessThan(1.2);
  });

  it("loops a file shorter than the target", () => {
    const dest = path.join(tmpDir, "looped.wav");
    fitToDuration(srcFile, 5, dest);
    expect(probeDurationSeconds(dest)).toBeGreaterThan(4.5);
    expect(probeDurationSeconds(dest)).toBeLessThan(5.5);
  });

  it("throws clear error when ffprobe cannot read duration (NaN case)", () => {
    const nonExistentFile = path.join(tmpDir, "does-not-exist.wav");
    const dest = path.join(tmpDir, "output.wav");
    expect(() => fitToDuration(nonExistentFile, 1, dest)).toThrow(
      /could not read duration/,
    );
  });
});
