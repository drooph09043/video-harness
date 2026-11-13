import fs from "node:fs";
import path from "node:path";
import { episodeSchema } from "../../src/schema";
import { run, toolExists } from "../lib/exec";
import { audioDir, lipsyncDir } from "../lib/paths";
import { readStoryboard } from "../lib/storyboard";
import { checkRhubarb, rhubarbBinary } from "../lib/tools";

export const lipsync = (slug: string): boolean => {
  const check = checkRhubarb();
  if (!check.ok) {
    console.log(`lipsync ${slug}: SKIPPED — ${check.message}`);
    return false;
  }

  const parsed = episodeSchema.safeParse(readStoryboard(slug));
  if (!parsed.success) {
    console.log(
      `lipsync ${slug}: FAILED — storyboard does not validate, run \`validate\` first`,
    );
    return false;
  }
  fs.mkdirSync(lipsyncDir(slug), { recursive: true });

  let ran = 0;
  for (const scene of parsed.data.scenes) {
    const audioFile = path.join(audioDir(slug), `${scene.id}.wav`);
    if (!fs.existsSync(audioFile)) continue;
    const speakers = scene.characters
      .filter((c) => c.onScreen)
      .map((c) => c.name);

    for (const name of speakers) {
      const outFile = path.join(lipsyncDir(slug), `${scene.id}_${name}.json`);
      const rhubarbCmd = toolExists("rhubarb") ? "rhubarb" : rhubarbBinary();
      const result = run(rhubarbCmd, ["-f", "json", "-o", outFile, audioFile]);
      if (!result.ok) {
        console.log(
          `lipsync ${slug}: FAILED on "${scene.id}/${name}" — ${result.stderr}`,
        );
        return false;
      }
      ran++;
    }
  }

  console.log(`lipsync ${slug}: done (${ran} file(s))`);
  return true;
};
