import fs from "node:fs";
import path from "node:path";
import { episodeSchema } from "../../src/schema";
import { run } from "../lib/exec";
import { audioDir } from "../lib/paths";
import { readCast, readStoryboard, writeStoryboard } from "../lib/storyboard";
import { checkTts } from "../lib/tools";

const synthesizeElevenLabs = async (
  text: string,
  voice: string,
  outFile: string,
): Promise<void> => {
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voice}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text, model_id: "eleven_turbo_v2_5" }),
    },
  );
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${await res.text()}`);
  fs.writeFileSync(outFile, Buffer.from(await res.arrayBuffer()));
};

const synthesizeKokoro = (
  text: string,
  voice: string,
  outFile: string,
): void => {
  const code = [
    "from kokoro_onnx import Kokoro",
    "import soundfile as sf",
    'kokoro = Kokoro("assets/tts/kokoro-v1.0.onnx", "assets/tts/voices-v1.0.bin")',
    `samples, sr = kokoro.create(${JSON.stringify(text)}, voice=${JSON.stringify(voice)}, speed=1.0)`,
    `sf.write(${JSON.stringify(outFile)}, samples, sr)`,
  ].join("\n");
  const result = run("python", ["-c", code]);
  if (!result.ok) throw new Error(result.stderr);
};

const wavSeconds = (file: string): number => {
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

export const tts = async (slug: string): Promise<boolean> => {
  const engine = checkTts();
  if (!engine.ok) {
    console.log(`tts ${slug}: SKIPPED — ${engine.message}`);
    return false;
  }

  const parsed = episodeSchema.safeParse(readStoryboard(slug));
  if (!parsed.success) {
    console.log(
      `tts ${slug}: FAILED — storyboard does not validate, run \`validate\` first`,
    );
    return false;
  }
  const episode = parsed.data;
  const cast = readCast();
  fs.mkdirSync(audioDir(slug), { recursive: true });

  for (const scene of episode.scenes) {
    const text = scene.narration || scene.lines?.map((l) => l.text).join(" ");
    if (!text) continue;
    const speaker = scene.lines?.[0]?.speaker;
    const voice = (speaker && cast[speaker]?.voice) || "af_heart";
    const outFile = path.join(audioDir(slug), `${scene.id}.wav`);

    try {
      if (engine.engine === "elevenlabs")
        await synthesizeElevenLabs(text, voice, outFile);
      else synthesizeKokoro(text, voice, outFile);
    } catch (err) {
      console.log(
        `tts ${slug}: FAILED on scene "${scene.id}" — ${(err as Error).message}`,
      );
      return false;
    }

    if (scene.visual.mode === "3d" && scene.visual.source === "prerendered") {
      console.log(
        `tts ${slug}: scene "${scene.id}" — skipped duration overwrite (3d/prerendered asset duration is authoritative)`,
      );
      continue;
    }

    scene.durationInFrames = Math.ceil(wavSeconds(outFile) * 30);
    console.log(
      `tts ${slug}: scene "${scene.id}" -> ${scene.durationInFrames} frames`,
    );
  }

  writeStoryboard(slug, episode);
  console.log(`tts ${slug}: done`);
  return true;
};
