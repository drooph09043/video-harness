import fs from "node:fs";
import path from "node:path";
import type { Episode } from "./episode";
import type { Cast } from "./cast";
import { FORMATS } from "../formats";
import { normalizeWord, parseAnchor, resolveBeat, type TimedWord } from "./beats";
import { MOVE_FRAMES } from "../components/motion/camera";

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

function checkDuration(episode: Episode, ctx: RuleContext, errors: string[]) {
  const known =
    episode.scenes.length > 0 &&
    episode.scenes.every((s) => s.durationInFrames !== undefined);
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

/** Minimal edit distance, used only to suggest near-miss transcript words in an error message. */
function levenshtein(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[a.length][b.length];
}

const nearestWords = (target: string, pool: string[], count = 3): string[] =>
  Array.from(new Set(pool))
    .sort((a, b) => levenshtein(target, a) - levenshtein(target, b))
    .slice(0, count);

type SceneWords = Record<string, TimedWord[]>;

/** Reads captions/words.json the same way scripts/lib/renderProps.ts's loadCaptionWords does,
 *  but rules.ts can't import from scripts/ (see src/schema/beats.ts's module boundary note). */
function loadSceneWords(ctx: RuleContext): SceneWords {
  const wordsPath = path.join(ctx.captionsDir, "words.json");
  if (!fileExists(wordsPath)) return {};
  try {
    const raw = JSON.parse(fs.readFileSync(wordsPath, "utf8")) as Record<
      string,
      { text: string; start: number; end: number }[]
    >;
    const out: SceneWords = {};
    for (const [sceneId, words] of Object.entries(raw)) {
      out[sceneId] = words.map((w) => ({
        text: w.text,
        startFrame: Math.round(w.start * ctx.fps),
        endFrame: Math.round(w.end * ctx.fps),
      }));
    }
    return out;
  } catch {
    return {};
  }
}

function checkBeatAnchors(episode: Episode, ctx: RuleContext, errors: string[]) {
  const sceneWords = loadSceneWords(ctx);

  for (const scene of episode.scenes) {
    for (const beat of scene.beats ?? []) {
      const anchor = parseAnchor(beat.at);
      if (anchor.kind !== "word") continue;

      if (!scene.narration) {
        errors.push(
          `scene "${scene.id}": beat anchor "${beat.at}" needs narration, but this scene has none`,
        );
        continue;
      }

      const narrationWords = scene.narration
        .split(/\s+/)
        .map(normalizeWord)
        .filter(Boolean);
      const narrationMatches = narrationWords.filter((w) => w === anchor.word).length;
      if (narrationMatches === 0) {
        errors.push(
          `scene "${scene.id}": beat anchor "${beat.at}" — "${anchor.word}" does not appear in this scene's narration`,
        );
        continue;
      }
      if (anchor.occurrence > narrationMatches) {
        errors.push(
          `scene "${scene.id}": beat anchor "${beat.at}" asks for occurrence ${anchor.occurrence}, but "${anchor.word}" appears ${narrationMatches} time(s) in the narration`,
        );
        continue;
      }

      const words = sceneWords[scene.id];
      if (!words) continue; // transcript not generated yet — narration-level check above is all we can do.

      const result = resolveBeat(beat, 0, words);
      if (!result.ok) {
        const nearest = nearestWords(
          anchor.word,
          words.map((w) => normalizeWord(w.text)).filter(Boolean),
        );
        errors.push(
          `scene "${scene.id}": beat anchor "${beat.at}" does not match the real transcript (captions/words.json) — ${result.detail}. Nearest transcript words: ${nearest.join(", ") || "(none)"}`,
        );
      }
    }
  }
}

const BEAT_RENDERABLE_TEMPLATES = new Set(["kinetic-title", "title-card", "lower-third"]);
// `camera` beats render on any motion template (including icon-stack), plus text and chart —
// CameraStage wraps all three (see NO_CAMERA_MODES below for the inverse). `reveal`/`swap`/
// `emphasize` keep the narrower BEAT_RENDERABLE_TEMPLATES list.

function checkBeatCoverage(episode: Episode, ctx: RuleContext, warnings: string[]) {
  const sceneWords = loadSceneWords(ctx);

  for (const scene of episode.scenes) {
    const beats = scene.beats ?? [];
    const v = scene.visual;
    const hasRenderer =
      v.mode === "text" || (v.mode === "motion" && BEAT_RENDERABLE_TEMPLATES.has(v.template));
    const nonCameraBeats = beats.filter((b) => b.action !== "camera");

    if (nonCameraBeats.length && !hasRenderer) {
      warnings.push(`scene "${scene.id}": no beat renderer for this template in Phase 1`);
    }

    for (const beat of beats) {
      if (
        (beat.action === "reveal" || beat.action === "swap") &&
        beat.text &&
        beat.text.split(/\s+/).filter(Boolean).length > 5
      ) {
        warnings.push(
          `scene "${scene.id}": beat "${beat.at}" text is longer than 5 words — on-screen text should be a keyword, not a sentence`,
        );
      }

      const anchor = parseAnchor(beat.at);
      if (anchor.kind === "word" && !beat.at.includes("#") && scene.narration) {
        const count = scene.narration
          .split(/\s+/)
          .map(normalizeWord)
          .filter((w) => w === anchor.word).length;
        if (count > 1) {
          warnings.push(
            `scene "${scene.id}": beat anchor "${beat.at}" matches ${count} words — add #n to be explicit`,
          );
        }
      }
    }

    const words = sceneWords[scene.id] ?? [];
    for (const beat of beats) {
      const result = resolveBeat(beat, 0, words);
      if (
        result.ok &&
        scene.durationInFrames !== undefined &&
        (result.beat.frame < 0 || result.beat.frame >= scene.durationInFrames)
      ) {
        warnings.push(`scene "${scene.id}": beat "${beat.at}" never fires (resolves outside the scene)`);
      }
    }

    if (
      hasRenderer &&
      beats.length === 0 &&
      scene.durationInFrames !== undefined &&
      scene.durationInFrames > 45
    ) {
      const depthField = "depthField" in v ? v.depthField : "auto";
      const seconds = (scene.durationInFrames / ctx.fps).toFixed(1);
      warnings.push(
        depthField === "auto"
          ? `scene "${scene.id}": holds for ${seconds}s with no beats; relies on idle camera motion only`
          : `scene "${scene.id}": holds for ${seconds}s with no beats`,
      );
    }

    for (const cue of scene.sfx) {
      if (!cue.fromBeat) continue;
      const beat = beats[Number(cue.fromBeat)];
      if (!beat) continue;
      const result = resolveBeat(beat, Number(cue.fromBeat), words);
      if (result.ok && result.beat.frame !== cue.startFrame) {
        warnings.push(
          `scene "${scene.id}": sfx cue from beat ${cue.fromBeat} is stale (frame ${cue.startFrame} vs. resolved ${result.beat.frame}) — re-run \`beats\``,
        );
      }
    }
  }
}

/** Visual modes with no CameraStage wrapping in Phase 2 (see SceneVisual.tsx's withCamera). */
const NO_CAMERA_MODES = new Set(["3d", "diagram", "product", "broll", "character", "dialogue"]);

function checkCameraBeats(episode: Episode, ctx: RuleContext, errors: string[], warnings: string[]) {
  const sceneWords = loadSceneWords(ctx);

  for (const scene of episode.scenes) {
    const beats = scene.beats ?? [];
    const cameraBeats = beats.filter((b) => b.action === "camera");
    if (!cameraBeats.length) continue;

    const v = scene.visual;
    if (NO_CAMERA_MODES.has(v.mode)) {
      errors.push(`scene "${scene.id}": no camera renderer for this visual mode ("${v.mode}")`);
    }

    if (cameraBeats.length > 4) {
      warnings.push(
        `scene "${scene.id}": ${cameraBeats.length} camera beats — a move every ~1.5s reads as a handheld wobble`,
      );
    }

    const words = sceneWords[scene.id] ?? [];
    const resolved = cameraBeats
      .map((beat) => ({ beat, result: resolveBeat(beat, 0, words) }))
      .filter((r): r is { beat: typeof r.beat; result: Extract<typeof r.result, { ok: true }> } => r.result.ok)
      .sort((a, b) => a.result.beat.frame - b.result.beat.frame);

    for (let i = 1; i < resolved.length; i++) {
      const gap = resolved[i].result.beat.frame - resolved[i - 1].result.beat.frame;
      if (gap < MOVE_FRAMES) {
        warnings.push(
          `scene "${scene.id}": camera beats "${resolved[i - 1].beat.at}" and "${resolved[i].beat.at}" resolve ${gap} frame(s) apart — the second move interrupts the first; they will read as a jitter, not two moves`,
        );
      }
    }

    if (scene.durationInFrames !== undefined) {
      for (const { beat, result } of resolved) {
        if (result.beat.frame > scene.durationInFrames - MOVE_FRAMES) {
          warnings.push(
            `scene "${scene.id}": camera beat "${beat.at}" resolves within ${MOVE_FRAMES} frames of the scene end — the move never completes`,
          );
        }
      }
    }
  }
}

function checkDepthCoverage(episode: Episode, warnings: string[]) {
  for (const scene of episode.scenes) {
    const v = scene.visual;
    const depthField = "depthField" in v ? v.depthField : "auto";
    const hasBackground = "backgroundAssetPath" in v && Boolean(v.backgroundAssetPath);
    if (
      depthField === "off" &&
      !hasBackground &&
      scene.durationInFrames !== undefined &&
      scene.durationInFrames > 45
    ) {
      warnings.push(
        `scene "${scene.id}": depthField is "off" with no background asset — nothing on the far or mid plane can move; this scene will score as static`,
      );
    }
  }
}

function checkTransitions(episode: Episode, warnings: string[]) {
  const scenes = episode.scenes;
  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const next = scenes[i + 1];

    if (scene.transitionOut === "whip" && !next) {
      warnings.push(`scene "${scene.id}": transitionOut "whip" on the last scene — nothing follows to catch the whip`);
    }
    if (scene.transitionOut === "whip" && next && next.transitionIn !== "whip") {
      warnings.push(
        `scene "${scene.id}" -> "${next.id}": transitionOut "whip" but the next scene's transitionIn is "${next.transitionIn}" — an unmotivated half-whip`,
      );
    }
    if (next && next.transitionIn === "whip" && scene.transitionOut !== "whip") {
      warnings.push(
        `scene "${scene.id}" -> "${next.id}": transitionIn "whip" but the previous scene's transitionOut is "${scene.transitionOut}" — an unmotivated half-whip`,
      );
    }
    if (
      scene.transitionOut &&
      scene.transitionOut !== "cut" &&
      scene.durationInFrames !== undefined &&
      scene.durationInFrames < 36
    ) {
      warnings.push(
        `scene "${scene.id}": transitionOut "${scene.transitionOut}" on a ${scene.durationInFrames}-frame scene — the out effect eats a third of the scene`,
      );
    }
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
  checkCaptionsExist(episode, ctx, errors);
  checkSfxAssetsExist(episode, ctx, errors);
  checkAttribution(episode, ctx, errors);
  check3dAssets(episode, ctx, errors);
  checkAdRules(episode, ctx, errors, warnings);
  checkBeatAnchors(episode, ctx, errors);
  checkBeatCoverage(episode, ctx, warnings);
  checkCameraBeats(episode, ctx, errors, warnings);
  checkDepthCoverage(episode, warnings);
  checkTransitions(episode, warnings);

  return { errors, warnings };
};
