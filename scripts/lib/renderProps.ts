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

/** Path relative to the project root, for staticFile() — required for `<Img>`, `<Audio>`, and `<OffthreadVideo>` alike: a raw absolute path is rejected by the render pipeline's asset-download proxy during a real `remotion render` (see CLAUDE.md's "Local media in Remotion" note). */
const toPublicPath = (absPath: string): string =>
  path.relative(projectRoot, absPath).split(path.sep).join("/");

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
  brand.logo.light = toPublicPath(path.join(dir, brand.logo.light));
  brand.logo.dark = toPublicPath(path.join(dir, brand.logo.dark));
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
    if (fs.existsSync(file)) out[scene.id] = toPublicPath(file);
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
      // product renders via <Img>; 3d (prerendered) renders via <OffthreadVideo> — both go
      // through staticFile() + a public-relative path, per CLAUDE.md's "Local media in
      // Remotion" note. broll/diagram render via <OffthreadVideo> too but still resolve to
      // an absolute path below: KNOWN BUG, not intentional — this branch fixed the 3d case
      // only. Same defect as EnvironmentBackdrop's video-kind path; see CLAUDE.md.
      out[scene.id] =
        v.mode === "product" || v.mode === "3d"
          ? toPublicPath(path.join(projectRoot, v.assetPath))
          : path.join(projectRoot, v.assetPath);
    }
  }
  return out;
};

export type ResolvedBackground = { src: string; kind: "image" | "video" };
const VIDEO_EXTENSIONS = /\.(mp4|webm|mov)$/i;

/** Generated environment plates/clips behind character/dialogue/motion scenes (see visual-world, /gemini-asset). */
export const backgroundAssetPathsFor = (
  episode: Episode,
): Record<string, ResolvedBackground> => {
  const out: Record<string, ResolvedBackground> = {};
  for (const scene of episode.scenes) {
    const v = scene.visual;
    if (!("backgroundAssetPath" in v) || !v.backgroundAssetPath) continue;
    const isVideo = VIDEO_EXTENSIONS.test(v.backgroundAssetPath);
    const abs = path.join(projectRoot, v.backgroundAssetPath);
    out[scene.id] = {
      // images render via <Img> (staticFile + public-relative path). Video should too, since
      // <OffthreadVideo> rejects an absolute path during a real render just like <Audio> —
      // see CLAUDE.md's "Local media in Remotion" note. KNOWN BUG: still absolute here,
      // unfixed (same defect as EnvironmentBackdrop's video-kind path).
      src: isVideo ? abs : toPublicPath(abs),
      kind: isVideo ? "video" : "image",
    };
  }
  return out;
};

export type ResolvedSfxCue = { src: string; startFrame: number; volume: number };

export const sfxPathsFor = (episode: Episode): Record<string, ResolvedSfxCue[]> => {
  const out: Record<string, ResolvedSfxCue[]> = {};
  for (const scene of episode.scenes) {
    const cues = scene.sfx
      .filter((cue): cue is typeof cue & { src: string } => Boolean(cue.src))
      .map((cue) => ({
        src: cue.src,
        startFrame: cue.startFrame,
        volume: cue.volume,
      }));
    if (cues.length) out[scene.id] = cues;
  }
  return out;
};

export const musicPathFor = (episode: Episode): string | undefined => {
  if (!episode.music?.track) return undefined;
  const dir = path.join(musicDir(), episode.music.track);
  if (!fs.existsSync(dir)) return undefined;
  const file = fs.readdirSync(dir).find((f) => !f.endsWith(".json"));
  return file ? toPublicPath(path.join(dir, file)) : undefined;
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
    const expression = rig.expressions?.neutral ?? Object.values(rig.expressions ?? {})[0];
    out[name] = {
      poseSrc: toPublicPath(path.join(characterDir(name), firstPose)),
      expressionSrc: expression
        ? toPublicPath(path.join(characterDir(name), expression))
        : undefined,
    };
  }
  return out;
};
