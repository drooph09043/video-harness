import fs from "node:fs";
import path from "node:path";
import type { EpisodeProps } from "../../src/Episode";
import type { AspectRatioId } from "../../src/formats";
import type { CutLength } from "../../src/schema";
import { projectRoot, workDir } from "./paths";
import { ensurePublicLinks } from "./publicLinks";
import {
  audioPathsFor,
  backgroundAssetPathsFor,
  characterAssetsFor,
  loadBrand,
  loadCaptionWords,
  loadEpisode,
  musicPathFor,
  resolvedAssetPathsFor,
  resolvedBeatsFor,
  sfxPathsFor,
} from "./renderProps";
import { run } from "./exec";

export const buildEpisodeProps = async (
  slug: string,
  aspectRatio: AspectRatioId,
  cutLength?: CutLength,
  variant?: number,
): Promise<EpisodeProps> => {
  ensurePublicLinks();
  const episode = loadEpisode(slug);
  const brand = await loadBrand(episode.brand);
  const captionWords = loadCaptionWords(slug, episode);
  return {
    episode,
    brand,
    aspectRatio,
    cutLength,
    variant,
    characterAssets: characterAssetsFor(episode),
    resolvedAssetPaths: resolvedAssetPathsFor(slug, episode),
    backgroundAssetPaths: backgroundAssetPathsFor(episode),
    audioPaths: audioPathsFor(slug, episode),
    captionWords,
    resolvedBeats: resolvedBeatsFor(episode, captionWords),
    musicPath: musicPathFor(episode),
    sfxPaths: sfxPathsFor(episode),
  };
};

/** Remotion's --props flag reads a JSON file; write one per render target under out/.work — scratch, not a deliverable. */
export const writePropsFile = (
  slug: string,
  name: string,
  props: EpisodeProps,
): string => {
  fs.mkdirSync(workDir(slug), { recursive: true });
  // ":" is invalid in Windows filenames (and collides with NTFS alternate-data-stream syntax).
  const safeName = name.replace(/:/g, "x");
  const file = path.join(workDir(slug), `props-${safeName}.json`);
  fs.writeFileSync(file, JSON.stringify(props));
  return file;
};

export const remotionStill = (
  outFile: string,
  frame: number,
  propsFile: string,
) =>
  run(
    "npx",
    [
      "remotion",
      "still",
      "Episode",
      outFile,
      `--frame=${frame}`,
      `--props=${propsFile}`,
    ],
    { shell: true },
  );

export const remotionRender = (outFile: string, propsFile: string) =>
  run(
    "npx",
    ["remotion", "render", "Episode", outFile, `--props=${propsFile}`],
    {
      shell: true,
    },
  );

export const projectRootDir = projectRoot;
