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
  captionsDir: string;
  audioDir: string;
  brandLegalDisclaimers: string[];
  musicLicenses: Record<string, { commercialUseAllowed: boolean; attributionRequired: boolean }>;
  sfxLicenses: Record<string, { commercialUseAllowed: boolean; attributionRequired: boolean }>;
  attributionsText: string;
};

const fileExists = (p: string) => fs.existsSync(p);

function checkDuration(
  episode: Episode,
  ctx: RuleContext,
  errors: string[],
  warnings: string[],
) {
  const known =
    episode.scenes.length > 0 &&
    episode.scenes.every((s) => s.durationInFrames !== undefined);
  if (!known) {
    warnings.push(
      "episode duration check skipped — not all scenes have a known durationInFrames yet (run `tts` first)",
    );
    return;
  }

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
  // Ad episodes have no intro "hook" in `scenes[0]` — `scenes[0]` there is just the first
  // body scene for whatever cut length. The real hook is one of `ad.hookVariants`, each of
  // which gets prepended to every cut at render time (see Episode.tsx's selectScenes).
  if (episode.kind === "ad" && episode.ad) {
    for (const hook of episode.ad.hookVariants) {
      if (hook.durationInFrames !== undefined && hook.durationInFrames > 60) {
        errors.push(`hook variant "${hook.id}" runs past frame 60`);
      }
    }
    return;
  }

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

function checkCaptionsExist(episode: Episode, ctx: RuleContext, errors: string[]) {
  if (!episode.captions) return;
  // Before `tts` has ever run, there's no narration audio to caption yet — expecting
  // captions/words.json to exist at this point would be premature, not a real problem.
  // `audioDir` is gitignored and won't exist at all on a fresh clone or a freshly `new`'d
  // episode, so guard on that rather than erroring.
  if (!fileExists(ctx.audioDir) || fs.readdirSync(ctx.audioDir).length === 0) return;
  const wordsPath = path.join(ctx.captionsDir, "words.json");
  if (!fileExists(wordsPath)) {
    errors.push("captions are enabled but captions/words.json does not exist — run `captions`");
    return;
  }
  let words: Record<string, unknown[]>;
  try {
    words = JSON.parse(fs.readFileSync(wordsPath, "utf8")) as Record<string, unknown[]>;
  } catch (err) {
    errors.push(`captions/words.json exists but could not be parsed: ${(err as Error).message}`);
    return;
  }
  for (const scene of episode.scenes) {
    const hasSpeech = Boolean(scene.narration) || Boolean(scene.lines?.length);
    if (hasSpeech && !words[scene.id]) {
      errors.push(`scene "${scene.id}": captions enabled but no caption words for this scene`);
    }
  }
}

function sfxAssetName(src: string): string {
  return path.basename(path.dirname(src));
}

function checkSfxAssetsExist(episode: Episode, ctx: RuleContext, errors: string[]) {
  for (const scene of episode.scenes) {
    for (const cue of scene.sfx) {
      if (!cue.src) continue;
      if (!fileExists(path.join(ctx.projectRoot, cue.src))) {
        errors.push(`scene "${scene.id}": sfx asset "${cue.src}" does not exist`);
      }
    }
  }
}

function checkAttribution(episode: Episode, ctx: RuleContext, errors: string[]) {
  const checkOne = (
    name: string,
    licenses: Record<string, { attributionRequired: boolean }>,
    label: string,
  ) => {
    const license = licenses[name];
    if (license?.attributionRequired && !ctx.attributionsText.includes(name)) {
      errors.push(`${label} "${name}" requires attribution but is not listed in ATTRIBUTIONS.md`);
    }
  };
  if (episode.music?.track) checkOne(episode.music.track, ctx.musicLicenses, "music track");
  for (const scene of episode.scenes) {
    for (const cue of scene.sfx) {
      if (cue.src) checkOne(sfxAssetName(cue.src), ctx.sfxLicenses, "sfx asset");
    }
  }
}

type BlenderAssetMeta = {
  resolution?: [number, number];
  fps?: number;
  frameCount?: number;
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

    if (
      scene.durationInFrames !== undefined &&
      meta.frameCount !== undefined &&
      scene.durationInFrames !== meta.frameCount
    ) {
      errors.push(
        `scene "${scene.id}": durationInFrames (${scene.durationInFrames}) does not match its 3d asset's frameCount (${meta.frameCount}) — do not let \`tts\` overwrite this`,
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

  if (episode.music && !episode.music.track) {
    errors.push(
      `music brief "${episode.music.brief}" has not been sourced yet — run \`music\` before this ad can validate`,
    );
  } else if (
    episode.music?.track &&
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

  checkDuration(episode, ctx, errors, warnings);
  checkHook(episode, errors);
  checkDialogueSpeakers(episode, ctx, errors);
  checkLipsync(episode, ctx, errors);
  checkAssetsExist(episode, ctx, errors);
  checkCaptionsExist(episode, ctx, errors);
  checkSfxAssetsExist(episode, ctx, errors);
  checkAttribution(episode, ctx, errors);
  check3dAssets(episode, ctx, errors);
  checkAdRules(episode, ctx, errors, warnings);

  return { errors, warnings };
};
