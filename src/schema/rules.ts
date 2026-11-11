import fs from "node:fs";
import path from "node:path";
import type { Episode } from "./episode";
import type { Cast } from "./cast";
import { FORMATS } from "../formats";

export type ValidationResult = { errors: string[]; warnings: string[] };

export type RuleContext = {
  projectRoot: string;
  cast: Cast;
  fps: number;
  /** Absolute path to the episode's lipsync output dir (lipsync json per scene+character). */
  lipsyncDir: string;
  brandLegalDisclaimers: string[];
  musicLicenses: Record<string, { commercialUseAllowed: boolean }>;
};

const fileExists = (p: string) => fs.existsSync(p);

function checkDuration(episode: Episode, ctx: RuleContext, errors: string[]) {
  const known = episode.scenes.every((s) => s.durationInFrames !== undefined);
  if (!known) return;

  const totalSeconds =
    episode.scenes.reduce((sum, s) => sum + (s.durationInFrames ?? 0), 0) /
    ctx.fps;
  if (episode.kind === "content" && (totalSeconds < 30 || totalSeconds > 60)) {
    errors.push(
      `episode runs ${totalSeconds.toFixed(1)}s, content must be 30-60s`,
    );
  }

  if (episode.kind === "ad" && episode.ad) {
    const ad = episode.ad;
    for (const cutLength of ad.cutLengths) {
      const cutScenes = episode.scenes.filter((s) =>
        s.cuts?.includes(cutLength),
      );
      const bodySeconds =
        cutScenes.reduce((sum, s) => sum + (s.durationInFrames ?? 0), 0) /
        ctx.fps;
      // `render` always prepends the selected hookVariant to every cut (see Episode.tsx's
      // selectScenes), so the target duration is hook + body, not body alone.
      for (const hook of ad.hookVariants) {
        const cutSeconds = bodySeconds + (hook.durationInFrames ?? 0) / ctx.fps;
        if (Math.abs(cutSeconds - cutLength) > 0.5) {
          errors.push(
            `${cutLength}s cut (hook "${hook.id}") runs ${cutSeconds.toFixed(1)}s, outside +/-0.5s of target`,
          );
        }
      }
    }
  }
}

function checkHook(episode: Episode, errors: string[]) {
  const hook = episode.scenes[0];
  if (hook?.durationInFrames !== undefined && hook.durationInFrames > 60) {
    errors.push(`hook scene "${hook.id}" runs past frame 60`);
  }
}

function checkDialogueSpeakers(
  episode: Episode,
  ctx: RuleContext,
  errors: string[],
) {
  for (const scene of episode.scenes) {
    for (const line of scene.lines ?? []) {
      if (!ctx.cast[line.speaker]) {
        errors.push(
          `scene "${scene.id}": speaker "${line.speaker}" is not in cast.json`,
        );
      }
    }
  }
}

function checkLipsync(episode: Episode, ctx: RuleContext, errors: string[]) {
  for (const scene of episode.scenes) {
    const isSpeaking = (name: string) =>
      Boolean(scene.narration) ||
      (scene.lines ?? []).some((l) => l.speaker === name);
    for (const character of scene.characters) {
      if (!character.onScreen || !isSpeaking(character.name)) continue;
      const lipsyncPath = path.join(
        ctx.lipsyncDir,
        `${scene.id}_${character.name}.json`,
      );
      if (!fileExists(lipsyncPath)) {
        errors.push(
          `scene "${scene.id}": missing lipsync data for "${character.name}"`,
        );
      }
    }
  }
}

function checkAssetsExist(
  episode: Episode,
  ctx: RuleContext,
  errors: string[],
) {
  for (const scene of episode.scenes) {
    const v = scene.visual;
    const assetPath = "assetPath" in v ? v.assetPath : undefined;
    if (assetPath && !fileExists(path.join(ctx.projectRoot, assetPath))) {
      errors.push(`scene "${scene.id}": asset "${assetPath}" does not exist`);
    }
    const backgroundAssetPath =
      "backgroundAssetPath" in v ? v.backgroundAssetPath : undefined;
    if (
      backgroundAssetPath &&
      !fileExists(path.join(ctx.projectRoot, backgroundAssetPath))
    ) {
      errors.push(
        `scene "${scene.id}": background asset "${backgroundAssetPath}" does not exist`,
      );
    }
    if (
      v.mode === "diagram" &&
      !fileExists(path.join(ctx.projectRoot, v.manimScript))
    ) {
      errors.push(
        `scene "${scene.id}": manim script "${v.manimScript}" does not exist`,
      );
    }
  }
}

type BlenderAssetMeta = {
  resolution?: [number, number];
  fps?: number;
};

/** Blender MCP output (`3d-blender` skill): a sibling meta.json next to the rendered asset. */
function check3dAssets(episode: Episode, ctx: RuleContext, errors: string[]) {
  const targetResolutions = episode.aspectRatios.map((ratio) => {
    const format = FORMATS[ratio];
    return `${format.width}x${format.height}`;
  });

  for (const scene of episode.scenes) {
    const v = scene.visual;
    if (v.mode !== "3d" || v.source !== "prerendered" || !v.assetPath) continue;

    const metaPath = path.join(
      ctx.projectRoot,
      path.dirname(v.assetPath),
      "meta.json",
    );
    if (!fileExists(metaPath)) {
      errors.push(`scene "${scene.id}": missing meta.json for its 3d asset`);
      continue;
    }

    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8")) as BlenderAssetMeta;
    if (meta.fps !== ctx.fps) {
      errors.push(
        `scene "${scene.id}": 3d asset meta.json fps (${meta.fps}) doesn't match the episode's ${ctx.fps}fps`,
      );
    }
    const assetResolution = meta.resolution
      ? `${meta.resolution[0]}x${meta.resolution[1]}`
      : undefined;
    if (!assetResolution || !targetResolutions.includes(assetResolution)) {
      errors.push(
        `scene "${scene.id}": 3d asset meta.json resolution (${assetResolution ?? "missing"}) doesn't match any of the episode's aspect ratios (${targetResolutions.join(", ")})`,
      );
    }
  }
}

function checkAdRules(
  episode: Episode,
  ctx: RuleContext,
  errors: string[],
  warnings: string[],
) {
  const ad = episode.ad;
  if (!ad) return;

  for (const cutLength of ad.cutLengths) {
    const cutScenes = episode.scenes.filter((s) => s.cuts?.includes(cutLength));
    if (!cutScenes.some((s) => s.ctaEndCard)) {
      errors.push(`${cutLength}s cut has no CTA end card`);
    }
  }

  for (const disclaimer of ctx.brandLegalDisclaimers) {
    const present = episode.scenes.some((s) =>
      s.onScreenText?.includes(disclaimer),
    );
    if (!present) {
      errors.push(`required disclaimer missing from screen: "${disclaimer}"`);
    }
  }

  if (
    episode.music &&
    !ctx.musicLicenses[episode.music.track]?.commercialUseAllowed
  ) {
    errors.push(
      `music track "${episode.music.track}" is not licensed for commercial use`,
    );
  }

  if (ad.client && ad.client.headcount >= 4) {
    warnings.push(
      `client "${ad.client.name}" has headcount >= 4 — check Remotion Company License`,
    );
  }
}

/** Business rules that need filesystem/cast/license context, beyond what zod alone can check. */
export const validateEpisodeRules = (
  episode: Episode,
  ctx: RuleContext,
): ValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];

  checkDuration(episode, ctx, errors);
  checkHook(episode, errors);
  checkDialogueSpeakers(episode, ctx, errors);
  checkLipsync(episode, ctx, errors);
  checkAssetsExist(episode, ctx, errors);
  check3dAssets(episode, ctx, errors);
  checkAdRules(episode, ctx, errors, warnings);

  return { errors, warnings };
};
