import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { episodeSchema, type Episode } from "../../src/schema";
import type { CaptionWord } from "../../src/components/captions/Caption";
import { readStoryboard } from "./storyboard";
import {
  audioDir,
  brandDir,
  captionsDir,
  characterDir,
  musicDir,
  projectRoot,
} from "./paths";

export const loadEpisode = (slug: string): Episode => {
  const parsed = episodeSchema.safeParse(readStoryboard(slug));
  if (!parsed.success) {
    throw new Error(
      `storyboard for "${slug}" does not validate — run \`validate\` first`,
    );
  }
  return parsed.data;
};

/** Loads a brand's tokens.ts (tsx resolves the .ts import at runtime) and resolves its logo paths to absolute files. */
export const loadBrand = async (brandName: string) => {
  const dir = brandDir(brandName);
  const mod = await import(pathToFileURL(path.join(dir, "tokens.ts")).href);
  const brand = structuredClone(mod.brand ?? mod.defaultBrand);
  brand.logo.light = path.join(dir, brand.logo.light);
  brand.logo.dark = path.join(dir, brand.logo.dark);
  return brand;
};

export const loadCaptionWords = (
  slug: string,
  episode: Episode,
): Record<string, CaptionWord[]> => {
  const wordsPath = path.join(captionsDir(slug), "words.json");
  if (!fs.existsSync(wordsPath)) return {};
  const raw = JSON.parse(fs.readFileSync(wordsPath, "utf8")) as Record<
    string,
    { text: string; start: number; end: number }[]
  >;
  const out: Record<string, CaptionWord[]> = {};
  for (const scene of episode.scenes) {
    const words = raw[scene.id];
    if (!words) continue;
    out[scene.id] = words.map((w) => ({
      text: w.text,
      startFrame: Math.round(w.start * 30),
      endFrame: Math.round(w.end * 30),
    }));
  }
  return out;
};

export const audioPathsFor = (
  slug: string,
  episode: Episode,
): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const scene of episode.scenes) {
    const file = path.join(audioDir(slug), `${scene.id}.wav`);
    if (fs.existsSync(file)) out[scene.id] = file;
  }
  return out;
};

/** Resolves each scene's 3d/product/broll/diagram asset to an absolute path. */
export const resolvedAssetPathsFor = (
  slug: string,
  episode: Episode,
): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const scene of episode.scenes) {
    const v = scene.visual;
    if (v.mode === "diagram") {
      out[scene.id] = path.join(projectRoot, "manim", slug, `${scene.id}.mp4`);
    } else if ("assetPath" in v && v.assetPath) {
      out[scene.id] = path.join(projectRoot, v.assetPath);
    }
  }
  return out;
};

export const musicPathFor = (episode: Episode): string | undefined => {
  if (!episode.music) return undefined;
  const dir = path.join(musicDir(), episode.music.track);
  if (!fs.existsSync(dir)) return undefined;
  const file = fs.readdirSync(dir).find((f) => !f.endsWith(".json"));
  return file ? path.join(dir, file) : undefined;
};

export type ResolvedCharacterAsset = {
  poseSrc: string;
  expressionSrc?: string;
  mouthSrc?: string;
};

/** character.json maps pose/expression/mouth names to files inside /characters/<name>/. */
export const characterAssetsFor = (
  episode: Episode,
): Record<string, ResolvedCharacterAsset> => {
  const out: Record<string, ResolvedCharacterAsset> = {};
  for (const name of episode.cast) {
    const jsonPath = path.join(characterDir(name), "character.json");
    if (!fs.existsSync(jsonPath)) continue;
    const rig = JSON.parse(fs.readFileSync(jsonPath, "utf8")) as {
      poses?: Record<string, string>;
      expressions?: Record<string, string>;
    };
    const firstPose = Object.values(rig.poses ?? {})[0];
    if (!firstPose) continue;
    out[name] = { poseSrc: path.join(characterDir(name), firstPose) };
  }
  return out;
};
