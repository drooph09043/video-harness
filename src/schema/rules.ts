import fs from "node:fs";
import path from "node:path";
import type { Episode } from "./episode";
import type { Cast } from "./cast";
import type { VisualMode } from "./visual";
import { FORMATS, getSafeContentBox } from "../formats";
import { normalizeWord, parseAnchor, parseBeatTarget, resolveBeat, type TimedWord } from "./beats";
import { MOVE_FRAMES } from "../components/motion/camera";
import { nodeCentre } from "../components/flow/flowGeometry";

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
// `camera` beats render on any motion template (including icon-stack), plus text, chart, flow
// and vector-space — CameraStage wraps all of them (see NO_CAMERA_MODES below for the inverse).
// `move` beats only render on flow/vector-space (see checkMoveBeats). `reveal`/`swap`/
// `emphasize` render on text, the narrower BEAT_RENDERABLE_TEMPLATES motion templates, and (via
// the kicker line) flow/vector-space.
const KICKER_MODES = new Set(["flow", "vector-space", "terminal", "stack", "isometric"]);

function checkBeatCoverage(episode: Episode, ctx: RuleContext, warnings: string[]) {
  const sceneWords = loadSceneWords(ctx);

  for (const scene of episode.scenes) {
    const beats = scene.beats ?? [];
    const v = scene.visual;
    const hasRenderer =
      v.mode === "text" ||
      KICKER_MODES.has(v.mode) ||
      (v.mode === "motion" && BEAT_RENDERABLE_TEMPLATES.has(v.template));
    const nonCameraBeats = beats.filter(
      (b) => b.action !== "camera" && b.action !== "move" && b.action !== "count",
    );

    if (nonCameraBeats.length && !hasRenderer) {
      warnings.push(`scene "${scene.id}": no beat renderer for this visual mode`);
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

// flow still has ambient packets and vector-space still has the point cloud under a trucking
// camera when depthField is "off" — depthField only controls the far/mid ParallaxField, and
// these two modes' own near-layer content keeps moving regardless.
const DEPTH_EXEMPT_MODES = new Set(["flow", "vector-space", "terminal", "isometric"]);

function checkDepthCoverage(episode: Episode, warnings: string[]) {
  for (const scene of episode.scenes) {
    const v = scene.visual;
    const depthField = "depthField" in v ? v.depthField : "auto";
    const hasBackground = "backgroundAssetPath" in v && Boolean(v.backgroundAssetPath);
    if (
      depthField === "off" &&
      !hasBackground &&
      !DEPTH_EXEMPT_MODES.has(v.mode) &&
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

function checkFlowScenes(episode: Episode, errors: string[], warnings: string[]) {
  for (const scene of episode.scenes) {
    if (scene.visual.mode !== "flow") continue;
    const v = scene.visual;
    const beats = scene.beats ?? [];

    const nodeIds = new Set<string>();
    for (const node of v.nodes) {
      if (nodeIds.has(node.id)) {
        errors.push(`scene "${scene.id}": duplicate node id "${node.id}"`);
      }
      nodeIds.add(node.id);
    }
    const edgeIds = new Set<string>();
    for (const edge of v.edges) {
      if (edgeIds.has(edge.id)) {
        errors.push(`scene "${scene.id}": duplicate edge id "${edge.id}"`);
      }
      edgeIds.add(edge.id);
      if (edge.from === edge.to) {
        errors.push(`scene "${scene.id}": edge "${edge.id}" has from === to ("${edge.from}")`);
      }
      if (!nodeIds.has(edge.from)) {
        errors.push(
          `scene "${scene.id}": edge "${edge.id}" references unknown node "${edge.from}" — valid nodes: ${[...nodeIds].join(", ")}`,
        );
      }
      if (!nodeIds.has(edge.to)) {
        errors.push(
          `scene "${scene.id}": edge "${edge.id}" references unknown node "${edge.to}" — valid nodes: ${[...nodeIds].join(", ")}`,
        );
      }
    }

    for (const beat of beats) {
      if (!beat.text) continue;
      const target = parseBeatTarget(beat.text);
      if (target.kind === "node" && !nodeIds.has(target.id)) {
        errors.push(`scene "${scene.id}": beat "${beat.at}" targets unknown node "${target.id}"`);
      }
      if (target.kind === "edge" && !edgeIds.has(target.id)) {
        errors.push(`scene "${scene.id}": beat "${beat.at}" targets unknown edge "${target.id}"`);
      }
      if (target.kind === "point") {
        errors.push(
          `scene "${scene.id}": beat "${beat.at}" targets "${beat.text}" — point: is vector-space vocabulary, not flow`,
        );
      }
      if (beat.action === "move" && target.kind !== "edge") {
        errors.push(
          `scene "${scene.id}": move beat "${beat.at}" must target an edge:<id> on a flow scene`,
        );
      }
      if (beat.action === "swap" && target.kind !== "text") {
        errors.push(
          `scene "${scene.id}": swap beat "${beat.at}" targets an address ("${beat.text}") — did you mean move or reveal?`,
        );
      }
    }

    const touchedNodes = new Set(v.edges.flatMap((e) => [e.from, e.to]));
    for (const node of v.nodes) {
      if (!touchedNodes.has(node.id)) {
        warnings.push(`scene "${scene.id}": node "${node.id}" has no edge — will sit there with no traffic`);
      }
    }

    const box = getSafeContentBox("9:16");
    for (let i = 0; i < v.nodes.length; i++) {
      for (let j = i + 1; j < v.nodes.length; j++) {
        const a = nodeCentre(v.nodes[i], box);
        const b = nodeCentre(v.nodes[j], box);
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < 240) {
          warnings.push(
            `scene "${scene.id}": nodes "${v.nodes[i].id}" and "${v.nodes[j].id}" are ${Math.round(dist)}px apart at 9:16 — labels will overlap; there is no auto-layout`,
          );
        }
      }
    }

    if (v.status && !v.edges.some((e) => e.kind === "response")) {
      warnings.push(
        `scene "${scene.id}": status is set but no edge has kind "response" — the status pill appears on a response packet's arrival; nothing will trigger it`,
      );
    }

    if (!beats.some((b) => b.action === "move")) {
      warnings.push(
        `scene "${scene.id}": no move beats — only ambient traffic; a move beat is what makes a packet read as the thing being described`,
      );
    }
  }
}

function checkVectorSpaceScenes(episode: Episode, errors: string[], warnings: string[]) {
  for (const scene of episode.scenes) {
    if (scene.visual.mode !== "vector-space") continue;
    const v = scene.visual;
    const beats = scene.beats ?? [];

    const pointIds = new Set<string>();
    for (const point of v.points) {
      if (pointIds.has(point.id)) {
        errors.push(`scene "${scene.id}": duplicate point id "${point.id}"`);
      }
      pointIds.add(point.id);
    }

    if (v.k > v.points.length) {
      errors.push(
        `scene "${scene.id}": k (${v.k}) is greater than the number of named points (${v.points.length}) — the glow can never reach k; filler points are not addressable`,
      );
    }

    let moveCount = 0;
    for (const beat of beats) {
      if (!beat.text) continue;
      const target = parseBeatTarget(beat.text);
      if (target.kind === "point" && !pointIds.has(target.id)) {
        errors.push(`scene "${scene.id}": beat "${beat.at}" targets unknown point "${target.id}"`);
      }
      if (target.kind === "node" || target.kind === "edge") {
        errors.push(
          `scene "${scene.id}": beat "${beat.at}" targets "${beat.text}" — node:/edge: is flow vocabulary, not vector-space`,
        );
      }
      if (beat.action === "move") {
        moveCount++;
        const isValid = target.kind === "point" || (target.kind === "reserved" && target.word === "origin");
        if (!isValid) {
          errors.push(
            `scene "${scene.id}": move beat "${beat.at}" must target a point:<id> or "origin" on a vector-space scene`,
          );
        }
      }
      if (beat.action === "swap" && target.kind !== "text") {
        errors.push(
          `scene "${scene.id}": swap beat "${beat.at}" targets an address ("${beat.text}") — did you mean move or reveal?`,
        );
      }
    }

    if (v.cloudCount < 120 && scene.durationInFrames !== undefined && scene.durationInFrames > 90) {
      warnings.push(
        `scene "${scene.id}": cloudCount (${v.cloudCount}) is too sparse to register as motion on a ${scene.durationInFrames}-frame scene`,
      );
    }
    if (moveCount === 0) {
      warnings.push(
        `scene "${scene.id}": no move beats — the orb will only drift; a move beat is what makes the retrieval land`,
      );
    }
    if (moveCount > 4) {
      warnings.push(`scene "${scene.id}": ${moveCount} move beats — the orb will never settle`);
    }
  }
}

const MOVE_RENDERABLE_MODES = new Set(["flow", "vector-space", "isometric"]);

/** `count` renders as an overlay inside withCamera, so every camera-wrapped mode gets it. The
 *  inverse — character/dialogue/3d/diagram/product/broll — has no camera rig to hang it on. */
const COUNT_RENDERABLE_MODES = new Set([
  "motion",
  "text",
  "chart",
  "flow",
  "vector-space",
  "terminal",
  "stack",
  "isometric",
]);

function checkMoveBeats(episode: Episode, errors: string[]) {
  for (const scene of episode.scenes) {
    const beats = scene.beats ?? [];
    if (!beats.some((b) => b.action === "move")) continue;
    if (!MOVE_RENDERABLE_MODES.has(scene.visual.mode)) {
      errors.push(`scene "${scene.id}": no move renderer for this visual mode ("${scene.visual.mode}")`);
    }
  }
}

/** Every mode in visualModeSchema now has a renderer case in SceneVisual, so §6's shared
 *  "no renderer yet" error has nothing left to guard and is gone. The guard that replaces it is
 *  structural: a mode that reaches `default: return null` would be a mode missing from this
 *  list, which is what checkEveryModeRenders catches. */
const RENDERED_MODES: ReadonlySet<VisualMode> = new Set<VisualMode>([
  "character",
  "dialogue",
  "motion",
  "chart",
  "3d",
  "diagram",
  "product",
  "broll",
  "text",
  "flow",
  "vector-space",
  "stack",
  "isometric",
  "terminal",
]);

function checkEveryModeRenders(episode: Episode, errors: string[]) {
  for (const scene of episode.scenes) {
    if (!RENDERED_MODES.has(scene.visual.mode)) {
      errors.push(
        `scene "${scene.id}": visual mode "${scene.visual.mode}" has no renderer — it will render nothing`,
      );
    }
  }
}

function checkIsometricScenes(episode: Episode, errors: string[], warnings: string[]) {
  for (const scene of episode.scenes) {
    if (scene.visual.mode !== "isometric") continue;
    const v = scene.visual;
    const beats = scene.beats ?? [];

    const unitIds = new Set<string>();
    const cells = new Map<string, string>();
    for (const unit of v.units) {
      if (unitIds.has(unit.id)) {
        errors.push(`scene "${scene.id}": duplicate unit id "${unit.id}"`);
      }
      unitIds.add(unit.id);
      const cell = `${unit.col},${unit.row}`;
      const occupant = cells.get(cell);
      if (occupant) {
        errors.push(
          `scene "${scene.id}": units "${occupant}" and "${unit.id}" both sit on floor cell (${cell}) — they will render on top of each other`,
        );
      } else {
        cells.set(cell, unit.id);
      }
    }

    const linkIds = new Set<string>();
    for (const link of v.links) {
      if (linkIds.has(link.id)) {
        errors.push(`scene "${scene.id}": duplicate link id "${link.id}"`);
      }
      linkIds.add(link.id);
      if (link.from === link.to) {
        errors.push(`scene "${scene.id}": link "${link.id}" has from === to ("${link.from}")`);
      }
      for (const end of [link.from, link.to]) {
        if (!unitIds.has(end)) {
          errors.push(
            `scene "${scene.id}": link "${link.id}" references unknown unit "${end}" — valid units: ${[...unitIds].join(", ")}`,
          );
        }
      }
    }

    for (const beat of beats) {
      if (!beat.text) continue;
      const target = parseBeatTarget(beat.text);
      if (target.kind === "unit" && !unitIds.has(target.id)) {
        errors.push(`scene "${scene.id}": beat "${beat.at}" targets unknown unit "${target.id}"`);
      }
      if (target.kind === "link" && !linkIds.has(target.id)) {
        errors.push(`scene "${scene.id}": beat "${beat.at}" targets unknown link "${target.id}"`);
      }
      if (target.kind === "node" || target.kind === "edge" || target.kind === "point") {
        errors.push(
          `scene "${scene.id}": beat "${beat.at}" targets "${beat.text}" — ${target.kind}: is flow/vector-space vocabulary, not isometric`,
        );
      }
      if (beat.action === "move" && target.kind !== "link") {
        errors.push(
          `scene "${scene.id}": move beat "${beat.at}" must target a link:<id> on an isometric scene`,
        );
      }
      if (beat.action === "swap" && target.kind !== "text") {
        errors.push(
          `scene "${scene.id}": swap beat "${beat.at}" targets an address ("${beat.text}") — did you mean reveal?`,
        );
      }
    }

    const linked = new Set(v.links.flatMap((l) => [l.from, l.to]));
    for (const unit of v.units) {
      if (!linked.has(unit.id)) {
        warnings.push(
          `scene "${scene.id}": unit "${unit.id}" has no link — it will sit on the floor plan with nothing connecting it`,
        );
      }
    }
  }
}

function checkStackScenes(episode: Episode, errors: string[], warnings: string[]) {
  for (const scene of episode.scenes) {
    if (scene.visual.mode !== "stack") continue;
    const v = scene.visual;
    const beats = scene.beats ?? [];

    const layerIds = new Set<string>();
    for (const layer of v.layers) {
      if (layerIds.has(layer.id)) {
        errors.push(`scene "${scene.id}": duplicate layer id "${layer.id}"`);
      }
      layerIds.add(layer.id);
    }

    for (const beat of beats) {
      if (!beat.text) continue;
      const target = parseBeatTarget(beat.text);
      if (target.kind === "layer" && !layerIds.has(target.id)) {
        errors.push(
          `scene "${scene.id}": beat "${beat.at}" targets unknown layer "${target.id}" — valid layers: ${[...layerIds].join(", ")}`,
        );
      }
      if (target.kind === "node" || target.kind === "edge" || target.kind === "point") {
        errors.push(
          `scene "${scene.id}": beat "${beat.at}" targets "${beat.text}" — ${target.kind}: is flow/vector-space vocabulary, not stack`,
        );
      }
      if (beat.action === "swap" && target.kind !== "text") {
        errors.push(
          `scene "${scene.id}": swap beat "${beat.at}" targets an address ("${beat.text}") — did you mean reveal?`,
        );
      }
    }

    const emphasized = new Set(
      beats
        .filter((b) => b.action === "emphasize" && b.text)
        .map((b) => parseBeatTarget(b.text as string))
        .filter((t) => t.kind === "layer")
        .map((t) => (t as { id: string }).id),
    );
    if (emphasized.size === v.layers.length && v.layers.length > 1) {
      warnings.push(
        `scene "${scene.id}": every layer is emphasized — the lift dims the other slabs, so emphasizing all of them reads as no emphasis at all`,
      );
    }
    if (!beats.some((b) => b.action === "reveal" && parseBeatTarget(b.text ?? "").kind === "layer")) {
      warnings.push(
        `scene "${scene.id}": no reveal beats — the stack assembles itself on a fixed stagger instead of landing each layer on a word`,
      );
    }
  }
}

function checkCountBeats(episode: Episode, errors: string[]) {
  for (const scene of episode.scenes) {
    const beats = scene.beats ?? [];
    if (!beats.some((b) => b.action === "count")) continue;
    if (!COUNT_RENDERABLE_MODES.has(scene.visual.mode)) {
      errors.push(
        `scene "${scene.id}": no count renderer for this visual mode ("${scene.visual.mode}") — the count plate hangs off the camera rig, which this mode does not use`,
      );
    }
  }
}

/** Longest line that still renders at a legible size in TerminalStage's column at 9:16.
 *  Derived, not guessed: the card's inner column is 840 - 2*40 = 760px and the stage clamps
 *  the mono size at MIN_FONT 20px with a 0.6em advance, so 760 / (20 * 0.6) = 63 characters. */
const TERMINAL_MAX_LEGIBLE_CHARS = 63;
/** Below this the column has shrunk enough that the card reads as a grey block on a phone. */
const TERMINAL_COMFORTABLE_CHARS = 44;

function checkTerminalScenes(episode: Episode, errors: string[], warnings: string[]) {
  for (const scene of episode.scenes) {
    if (scene.visual.mode !== "terminal") continue;
    const v = scene.visual;
    const beats = scene.beats ?? [];

    const lineIds = new Set<string>();
    for (const line of v.lines) {
      if (lineIds.has(line.id)) {
        errors.push(`scene "${scene.id}": duplicate line id "${line.id}"`);
      }
      lineIds.add(line.id);
      if (line.text.length > TERMINAL_MAX_LEGIBLE_CHARS) {
        errors.push(
          `scene "${scene.id}": line "${line.id}" is ${line.text.length} characters — over ${TERMINAL_MAX_LEGIBLE_CHARS} the mono column drops below 20px at 9:16 and the card stops being readable`,
        );
      }
    }

    const longest = Math.max(0, ...v.lines.map((l) => l.text.length));
    if (longest > TERMINAL_COMFORTABLE_CHARS && longest <= TERMINAL_MAX_LEGIBLE_CHARS) {
      warnings.push(
        `scene "${scene.id}": longest line is ${longest} characters — every line shrinks to fit it; under ${TERMINAL_COMFORTABLE_CHARS} reads comfortably on a phone`,
      );
    }

    const highlightIds = new Set<string>();
    for (const h of v.highlights) {
      if (highlightIds.has(h.id)) {
        errors.push(`scene "${scene.id}": duplicate highlight id "${h.id}"`);
      }
      highlightIds.add(h.id);
      const line = v.lines.find((l) => l.id === h.line);
      if (!line) {
        errors.push(
          `scene "${scene.id}": highlight "${h.id}" references unknown line "${h.line}" — valid lines: ${[...lineIds].join(", ")}`,
        );
        continue;
      }
      if (h.to <= h.from) {
        errors.push(
          `scene "${scene.id}": highlight "${h.id}" has to (${h.to}) <= from (${h.from}) — the range is [from, to) and must cover at least one character`,
        );
      }
      if (h.to > line.text.length) {
        errors.push(
          `scene "${scene.id}": highlight "${h.id}" ends at character ${h.to} but line "${h.line}" is only ${line.text.length} characters long`,
        );
      }
    }

    for (const beat of beats) {
      if (!beat.text) continue;
      const target = parseBeatTarget(beat.text);
      if (target.kind === "line" && !lineIds.has(target.id)) {
        errors.push(`scene "${scene.id}": beat "${beat.at}" targets unknown line "${target.id}"`);
      }
      if (target.kind === "highlight" && !highlightIds.has(target.id)) {
        errors.push(
          `scene "${scene.id}": beat "${beat.at}" targets unknown highlight "${target.id}"`,
        );
      }
      if (target.kind === "node" || target.kind === "edge" || target.kind === "point") {
        errors.push(
          `scene "${scene.id}": beat "${beat.at}" targets "${beat.text}" — ${target.kind}: is flow/vector-space vocabulary, not terminal`,
        );
      }
      if (beat.action === "emphasize" && target.kind === "line") {
        errors.push(
          `scene "${scene.id}": emphasize beat "${beat.at}" targets a line — emphasis boxes a character range, so address a highlight:<id> instead`,
        );
      }
      if (beat.action === "reveal" && target.kind === "highlight") {
        errors.push(
          `scene "${scene.id}": reveal beat "${beat.at}" targets a highlight — a highlight appears on emphasize; reveal addresses a line:<id>`,
        );
      }
      if (beat.action === "swap" && target.kind !== "text") {
        errors.push(
          `scene "${scene.id}": swap beat "${beat.at}" targets an address ("${beat.text}") — did you mean reveal?`,
        );
      }
    }

    for (const h of v.highlights) {
      const hasBeat = beats.some(
        (b) => b.action === "emphasize" && b.text === `highlight:${h.id}`,
      );
      if (!hasBeat) {
        warnings.push(
          `scene "${scene.id}": highlight "${h.id}" has no emphasize beat — it will never be drawn`,
        );
      }
    }

    const hasLineReveal = beats.some(
      (b) => b.action === "reveal" && parseBeatTarget(b.text ?? "").kind === "line",
    );
    if (!hasLineReveal) {
      warnings.push(
        `scene "${scene.id}": no reveal beats — the card types itself straight through from frame 0 instead of landing each line on a word`,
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
  checkFlowScenes(episode, errors, warnings);
  checkVectorSpaceScenes(episode, errors, warnings);
  checkMoveBeats(episode, errors);
  checkCountBeats(episode, errors);
  checkTerminalScenes(episode, errors, warnings);
  checkStackScenes(episode, errors, warnings);
  checkIsometricScenes(episode, errors, warnings);
  checkEveryModeRenders(episode, errors);

  return { errors, warnings };
};
