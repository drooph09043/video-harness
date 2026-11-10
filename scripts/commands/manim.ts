import fs from "node:fs";
import path from "node:path";
import { episodeSchema } from "../../src/schema";
import { run } from "../lib/exec";
import { manimOutDir, projectRoot } from "../lib/paths";
import { readStoryboard } from "../lib/storyboard";
import { checkManim } from "../lib/tools";

export const manim = (slug: string): boolean => {
  const check = checkManim();
  if (!check.ok) {
    console.log(`manim ${slug}: SKIPPED — ${check.message}`);
    return false;
  }

  const parsed = episodeSchema.safeParse(readStoryboard(slug));
  if (!parsed.success) {
    console.log(
      `manim ${slug}: FAILED — storyboard does not validate, run \`validate\` first`,
    );
    return false;
  }
  fs.mkdirSync(manimOutDir(slug), { recursive: true });

  let ran = 0;
  for (const scene of parsed.data.scenes) {
    if (scene.visual.mode !== "diagram") continue;
    const script = path.join(projectRoot, scene.visual.manimScript);
    const result = run("python", [
      "-m",
      "manim",
      "-r",
      "1080,1920",
      "-o",
      `${scene.id}.mp4`,
      "--media_dir",
      manimOutDir(slug),
      script,
    ]);
    if (!result.ok) {
      console.log(`manim ${slug}: FAILED on "${scene.id}" — ${result.stderr}`);
      return false;
    }
    ran++;
  }

  console.log(`manim ${slug}: done (${ran} scene(s))`);
  return true;
};
