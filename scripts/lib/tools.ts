import fs from "node:fs";
import path from "node:path";
import { pythonCheck, toolExists } from "./exec";
import { projectRoot } from "./paths";

export type ToolCheck = { ok: boolean; message: string };

export const checkFfmpeg = (): ToolCheck =>
  toolExists("ffmpeg") && toolExists("ffprobe")
    ? { ok: true, message: "ffmpeg/ffprobe available" }
    : {
        ok: false,
        message: "ffmpeg/ffprobe missing — see README.md install steps",
      };

export const rhubarbBinary = (): string =>
  path.join(projectRoot, "tools", "rhubarb", "rhubarb.exe");

export const checkRhubarb = (): ToolCheck => {
  if (toolExists("rhubarb"))
    return { ok: true, message: "Rhubarb available (PATH)" };
  if (fs.existsSync(rhubarbBinary()))
    return { ok: true, message: "Rhubarb available (tools/rhubarb)" };
  return { ok: false, message: "Rhubarb Lip Sync not installed — see README.md" };
};

export const checkCaptionsTool = (): ToolCheck => {
  if (pythonCheck("from faster_whisper import WhisperModel")) {
    return { ok: true, message: "faster-whisper available" };
  }
  if (toolExists("whisper"))
    return { ok: true, message: "whisper CLI available" };
  return {
    ok: false,
    message: "faster-whisper/whisper not installed — see README.md",
  };
};

export const checkManim = (): ToolCheck =>
  pythonCheck("from manim import Scene")
    ? { ok: true, message: "Manim available" }
    : { ok: false, message: "Manim not installed — see README.md" };

export type TtsEngine = "elevenlabs" | "kokoro" | "none";

export const checkTts = (): ToolCheck & { engine: TtsEngine } => {
  if (process.env.ELEVENLABS_API_KEY) {
    return { ok: true, message: "ElevenLabs key found", engine: "elevenlabs" };
  }
  if (pythonCheck("from kokoro_onnx import Kokoro")) {
    return { ok: true, message: "Kokoro available", engine: "kokoro" };
  }
  return {
    ok: false,
    message:
      "No TTS engine — set ELEVENLABS_API_KEY or install Kokoro, see README.md",
    engine: "none",
  };
};

export const checkFreesound = (): ToolCheck =>
  process.env.FREESOUND_API_KEY
    ? { ok: true, message: "Freesound API key found" }
    : { ok: false, message: "FREESOUND_API_KEY not set in .env — see README.md" };
