import fs from "node:fs";
import path from "node:path";
import { episodeSchema } from "../../src/schema";
import { projectRoot, sfxDir } from "../lib/paths";
import { downloadSound, searchSound, type FreesoundResult } from "../lib/freesound";
import { readStoryboard, writeStoryboard } from "../lib/storyboard";
import { checkFreesound } from "../lib/tools";

const slugifyBrief = (brief: string): string =>
  brief
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const writeLicense = (dir: string, result: FreesoundResult): void => {
  fs.writeFileSync(
    path.join(dir, "license.json"),
    JSON.stringify(
      {
        source: "freesound",
        freesoundId: result.id,
        name: result.name,
        author: result.username,
        license: result.license,
        url: `https://freesound.org/s/${result.id}/`,
        commercialUseAllowed: true,
        attributionRequired: result.license === "CC-BY",
      },
      null,
      2,
    ),
  );
};

const appendAttribution = (assetName: string, result: FreesoundResult): void => {
  if (result.license !== "CC-BY") return;
  const line = `- "${assetName}" — "${result.name}" by ${result.username} (Freesound #${result.id}, CC-BY) https://freesound.org/s/${result.id}/\n`;
  fs.appendFileSync(path.join(projectRoot, "ATTRIBUTIONS.md"), line);
};

export const sfx = async (slug: string): Promise<boolean> => {
  const check = checkFreesound();
  if (!check.ok) {
    console.log(`sfx ${slug}: SKIPPED — ${check.message}`);
    return false;
  }

  const parsed = episodeSchema.safeParse(readStoryboard(slug));
  if (!parsed.success) {
    console.log(`sfx ${slug}: FAILED — storyboard does not validate, run \`validate\` first`);
    return false;
  }
  const episode = parsed.data;
  let changed = false;

  for (const scene of episode.scenes) {
    for (const cue of scene.sfx) {
      if (cue.src) continue;

      const assetName = slugifyBrief(cue.brief);
      const assetDir = path.join(sfxDir(), assetName);
      const licensePath = path.join(assetDir, "license.json");

      if (!fs.existsSync(licensePath)) {
        let candidates: FreesoundResult[];
        try {
          candidates = await searchSound(cue.brief, {
            apiKey: process.env.FREESOUND_API_KEY ?? "",
            maxDurationSec: 15,
          });
        } catch (err) {
          console.log(`sfx ${slug}: FAILED searching "${cue.brief}" — ${(err as Error).message}`);
          return false;
        }
        const best = candidates[0];
        if (!best) {
          console.log(`sfx ${slug}: FAILED — no CC0/CC-BY result for "${cue.brief}"`);
          return false;
        }
        const destFile = path.join(assetDir, `${best.id}.mp3`);
        try {
          await downloadSound(best, destFile);
        } catch (err) {
          console.log(`sfx ${slug}: FAILED downloading "${cue.brief}" — ${(err as Error).message}`);
          return false;
        }
        writeLicense(assetDir, best);
        appendAttribution(assetName, best);
      }

      const file = fs.readdirSync(assetDir).find((f) => !f.endsWith(".json"));
      if (!file) {
        console.log(`sfx ${slug}: FAILED — no audio file found in ${assetDir}`);
        return false;
      }
      cue.src = path.join("assets", "sfx", assetName, file).split(path.sep).join("/");
      changed = true;
      console.log(`sfx ${slug}: scene "${scene.id}" -> ${cue.src}`);
    }
  }

  if (changed) writeStoryboard(slug, episode);
  console.log(`sfx ${slug}: done`);
  return true;
};
