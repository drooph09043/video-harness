import fs from "node:fs";
import path from "node:path";
import { episodeSchema } from "../../src/schema";
import { musicDir, projectRoot } from "../lib/paths";
import { downloadSound, searchSound, type FreesoundResult } from "../lib/freesound";
import { fitToDuration } from "../lib/audio";
import { readStoryboard, writeStoryboard } from "../lib/storyboard";
import { checkFfmpeg, checkFreesound } from "../lib/tools";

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

export const music = async (slug: string): Promise<boolean> => {
  const freesoundCheck = checkFreesound();
  if (!freesoundCheck.ok) {
    console.log(`music ${slug}: SKIPPED — ${freesoundCheck.message}`);
    return false;
  }
  const ffmpegCheck = checkFfmpeg();
  if (!ffmpegCheck.ok) {
    console.log(`music ${slug}: FAILED — ${ffmpegCheck.message}`);
    return false;
  }

  const parsed = episodeSchema.safeParse(readStoryboard(slug));
  if (!parsed.success) {
    console.log(`music ${slug}: FAILED — storyboard does not validate, run \`validate\` first`);
    return false;
  }
  const episode = parsed.data;
  if (!episode.music || episode.music.track) {
    console.log(`music ${slug}: nothing to do`);
    return true;
  }

  const totalFrames = episode.scenes.reduce((sum, s) => sum + (s.durationInFrames ?? 0), 0);
  if (totalFrames === 0) {
    console.log(`music ${slug}: FAILED — scene durations unknown, run \`tts\` first`);
    return false;
  }
  const totalSeconds = totalFrames / 30;

  const assetName = slugifyBrief(episode.music.brief);
  const assetDir = path.join(musicDir(), assetName);
  const licensePath = path.join(assetDir, "license.json");

  if (!fs.existsSync(licensePath)) {
    let candidates: FreesoundResult[];
    try {
      candidates = await searchSound(episode.music.brief, {
        apiKey: process.env.FREESOUND_API_KEY ?? "",
      });
    } catch (err) {
      console.log(`music ${slug}: FAILED searching "${episode.music.brief}" — ${(err as Error).message}`);
      return false;
    }
    const best = candidates[0];
    if (!best) {
      console.log(`music ${slug}: FAILED — no CC0/CC-BY result for "${episode.music.brief}"`);
      return false;
    }

    const rawFile = path.join(assetDir, `${best.id}_raw.mp3`);
    try {
      await downloadSound(best, rawFile);
    } catch (err) {
      console.log(`music ${slug}: FAILED downloading "${episode.music.brief}" — ${(err as Error).message}`);
      return false;
    }
    const fittedFile = path.join(assetDir, `${best.id}.mp3`);
    try {
      fitToDuration(rawFile, totalSeconds, fittedFile);
    } catch (err) {
      fs.rmSync(rawFile, { force: true });
      console.log(`music ${slug}: FAILED fitting duration — ${(err as Error).message}`);
      return false;
    }
    fs.unlinkSync(rawFile);
    writeLicense(assetDir, best);
    appendAttribution(assetName, best);
  }

  const file = fs.readdirSync(assetDir).find((f) => !f.endsWith(".json"));
  if (!file) {
    console.log(`music ${slug}: FAILED — no audio file found in ${assetDir}`);
    return false;
  }
  episode.music.track = assetName;
  writeStoryboard(slug, episode);
  console.log(`music ${slug}: -> ${assetName}`);
  return true;
};
