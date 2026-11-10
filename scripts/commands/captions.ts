import fs from "node:fs";
import path from "node:path";
import { episodeSchema } from "../../src/schema";
import { run, toolExists } from "../lib/exec";
import { audioDir, captionsDir } from "../lib/paths";
import { readStoryboard } from "../lib/storyboard";
import { checkCaptionsTool } from "../lib/tools";

type Word = { text: string; start: number; end: number };

const toSrtTime = (seconds: number): string => {
  const ms = Math.round(seconds * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const rem = ms % 1000;
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(rem, 3)}`;
};

export const captions = (slug: string): boolean => {
  const check = checkCaptionsTool();
  if (!check.ok) {
    console.log(`captions ${slug}: SKIPPED — ${check.message}`);
    return false;
  }

  const parsed = episodeSchema.safeParse(readStoryboard(slug));
  if (!parsed.success) {
    console.log(
      `captions ${slug}: FAILED — storyboard does not validate, run \`validate\` first`,
    );
    return false;
  }
  fs.mkdirSync(captionsDir(slug), { recursive: true });

  const allWords: Record<string, Word[]> = {};
  let srtIndex = 1;
  let srt = "";

  for (const scene of parsed.data.scenes) {
    const audioFile = path.join(audioDir(slug), `${scene.id}.wav`);
    if (!fs.existsSync(audioFile)) continue;
    const jsonOut = path.join(captionsDir(slug), `${scene.id}.json`);

    const result = toolExists("whisper")
      ? run("whisper", [
          audioFile,
          "--word_timestamps",
          "True",
          "--output_format",
          "json",
          "--output_dir",
          captionsDir(slug),
        ])
      : run("python", [
          "-c",
          [
            "from faster_whisper import WhisperModel",
            "import json",
            'model = WhisperModel("small")',
            `segments, _ = model.transcribe(${JSON.stringify(audioFile)}, word_timestamps=True)`,
            "words = [{'text': w.word, 'start': w.start, 'end': w.end} for s in segments for w in s.words]",
            `json.dump(words, open(${JSON.stringify(jsonOut)}, "w"))`,
          ].join("\n"),
        ]);

    if (!result.ok) {
      console.log(
        `captions ${slug}: FAILED on "${scene.id}" — ${result.stderr}`,
      );
      return false;
    }
    if (!fs.existsSync(jsonOut)) continue;

    const words = JSON.parse(fs.readFileSync(jsonOut, "utf8")) as Word[];
    allWords[scene.id] = words;
    for (const w of words) {
      srt += `${srtIndex++}\n${toSrtTime(w.start)} --> ${toSrtTime(w.end)}\n${w.text}\n\n`;
    }
  }

  fs.writeFileSync(
    path.join(captionsDir(slug), "words.json"),
    JSON.stringify(allWords, null, 2),
  );
  fs.writeFileSync(path.join(captionsDir(slug), `${slug}.srt`), srt);
  console.log(`captions ${slug}: done`);
  return true;
};
