import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import type { Scene } from "../schema";
import { normalizeWord, type ResolvedBeat } from "../schema/beats";
import type { CameraTarget } from "../schema/camera";
import { useBrand } from "../components/brand/BrandContext";
import { KineticTitle } from "../components/motion/KineticTitle";
import { TitleCard } from "../components/motion/TitleCard";
import { LowerThird } from "../components/motion/LowerThird";
import { IconStack } from "../components/motion/IconStack";
import { SwapFlash } from "../components/motion/SwapFlash";
import { CameraStage } from "../components/motion/CameraStage";
import { ParallaxField } from "../components/motion/ParallaxField";
import type { CameraKey } from "../components/motion/camera";
import { AnimatedChart } from "../components/data/AnimatedChart";
import { ThreeDStage } from "../components/three/ThreeDStage";
import { Character } from "../components/characters/Character";
import { DialogueStage } from "../components/characters/DialogueStage";
import { ProductHero } from "../components/ads/ProductHero";
import { AssetInsert } from "../components/assets/AssetInsert";
import { BrollSlot } from "../components/assets/BrollSlot";
import { EnvironmentBackdrop } from "../components/assets/EnvironmentBackdrop";

export type CharacterAsset = {
  poseSrc: string;
  expressionSrc?: string;
  mouthSrc?: string;
};

export type ResolvedBackground = { src: string; kind: "image" | "video" };

type Props = {
  scene: Scene;
  /** character name -> resolved rig asset paths, from /characters/<name>/character.json. */
  characterAssets?: Record<string, CharacterAsset>;
  /** Absolute path to this scene's registered/rendered asset (3d/product/broll clip, or manim output), resolved by the CLI. */
  resolvedAssetPath?: string;
  /** Generated environment plate/clip behind character/dialogue/motion content — see visual-world skill. */
  background?: ResolvedBackground;
  /** Resolved word-timed beats for this scene (see src/schema/beats.ts). */
  beats?: ResolvedBeat[];
  /** The scene's own duration — needed by the camera engine and Ken Burns fix; useVideoConfig()
   *  only reports the whole composition's duration from inside a per-scene Sequence. */
  sceneDurationInFrames?: number;
  /** Deterministic seed for this scene's camera/parallax, e.g. `${episodeSlug}:${sceneId}`. */
  seed?: string;
};

/**
 * Assigns each beat to the first not-yet-claimed token index whose normalized text matches the
 * beat's normalized text. Unmatched beats are ignored. Beats are walked in frame order so an
 * earlier occurrence claims an earlier matching token first.
 */
const indexBeatsByWord = (tokens: string[], beats: ResolvedBeat[]): number[][] => {
  const normalizedTokens = tokens.map(normalizeWord);
  const claimed = new Set<number>();
  const out: number[][] = tokens.map(() => []);
  for (const beat of beats) {
    const wanted = normalizeWord(beat.text);
    const tokenIndex = normalizedTokens.findIndex(
      (t, i) => t === wanted && !claimed.has(i),
    );
    if (tokenIndex === -1) continue;
    claimed.add(tokenIndex);
    out[tokenIndex].push(beat.frame);
  }
  return out;
};

type TextSegment = { text: string; fromFrame: number };

/** Folds reveal/swap beats into an ordered list of on-screen text states, starting from
 *  whatever the scene would show with no beats at all. */
const foldTextSegments = (start: string, textBeats: ResolvedBeat[]): TextSegment[] | undefined => {
  if (!textBeats.length) return undefined;
  const segments: TextSegment[] = start ? [{ text: start, fromFrame: 0 }] : [];
  let accumulator = start;
  for (const beat of textBeats) {
    accumulator = beat.action === "swap" ? beat.text : `${accumulator} ${beat.text}`.trim();
    segments.push({ text: accumulator, fromFrame: beat.frame });
  }
  return segments;
};

/** Picks and renders the one visual-mode component a scene declares. Never more than one per scene. */
export const SceneVisual: React.FC<Props> = ({
  scene,
  characterAssets = {},
  resolvedAssetPath,
  background,
  beats = [],
  sceneDurationInFrames,
  seed,
}) => {
  const brand = useBrand();
  const frame = useCurrentFrame();
  const v = scene.visual;
  const text = scene.onScreenText ?? scene.narration ?? "";
  const textBeats = beats.filter((b) => b.action === "reveal" || b.action === "swap");
  const emphasisBeats = beats.filter((b) => b.action === "emphasize");
  const cameraKeys: CameraKey[] = beats
    .filter((b) => b.action === "camera")
    .map((b) => ({ frame: b.frame, target: (b.text || "close") as CameraTarget }));
  const segments = foldTextSegments(text, textBeats);
  // Index-align emphasis to whichever text state is actually on screen at this frame — segments
  // can fully replace the text (swap), so token positions aren't stable across segment changes.
  const activeSegmentCandidates = segments?.filter((s) => s.fromFrame <= frame);
  const activeText =
    activeSegmentCandidates?.[activeSegmentCandidates.length - 1]?.text ?? text;
  const activeTokens = activeText.split(/\s+/).filter(Boolean);
  const activeEmphasisFrames = indexBeatsByWord(activeTokens, emphasisBeats);
  const swapFrames = beats.filter((b) => b.action === "swap").map((b) => b.frame);
  const allBeatFrames = beats.map((b) => b.frame);
  const effectiveSeed = seed ?? scene.id;
  const effectiveDuration = sceneDurationInFrames ?? 90;

  /** Wraps content with its generated environment plate behind it, when the scene has one —
   *  unchanged behaviour for character/dialogue, which don't get the new camera/depth wrapping. */
  const withBackground = (content: React.ReactNode): React.ReactNode =>
    background ? (
      <>
        <EnvironmentBackdrop
          src={background.src}
          kind={background.kind}
          treatment={"backgroundTreatment" in v ? v.backgroundTreatment : "still"}
          sceneDurationInFrames={sceneDurationInFrames}
        />
        {content}
      </>
    ) : (
      content
    );

  /**
   * Wraps motion/text/chart content in the camera primitive: far (the backdrop when present,
   * else a brand-token wash), mid (a procedural parallax field), near (the scene's own content).
   * Always wraps — including scenes with no background art — since two of the three benchmark
   * episodes have none (see docs/specs/phase2-camera-engine.md finding 3).
   */
  const treatment = "backgroundTreatment" in v ? v.backgroundTreatment : "still";
  const depthField = "depthField" in v ? v.depthField : "auto";
  /** True whenever CameraStage will paint something at far depth — a title-card-style opaque
   *  fill would otherwise hide it completely. */
  const hasFarContent = Boolean(background) || depthField === "auto";

  const withCamera = (content: React.ReactNode): React.ReactNode => {
    const idleOnly = Boolean(background) && treatment === "ken-burns";

    const far = background ? (
      <EnvironmentBackdrop
        src={background.src}
        kind={background.kind}
        treatment={treatment}
        sceneDurationInFrames={sceneDurationInFrames}
      />
    ) : depthField === "auto" ? (
      <ParallaxField seed={effectiveSeed} variant="wash" />
    ) : undefined;

    const mid =
      depthField === "auto" ? (
        <ParallaxField seed={effectiveSeed} variant="blobs" beatFrames={allBeatFrames} />
      ) : undefined;

    return (
      <CameraStage
        keys={cameraKeys}
        sceneDurationInFrames={effectiveDuration}
        seed={effectiveSeed}
        idleOnly={idleOnly}
        far={far}
        mid={mid}
      >
        {content}
      </CameraStage>
    );
  };

  switch (v.mode) {
    case "motion": {
      const words = text.split(/\s+/).filter(Boolean);
      const visual = v.template === "kinetic-title" ? (
        <KineticTitle
          words={words}
          wordFrames={textBeats.length ? indexBeatsByWord(words, textBeats).map((frames) => frames[0]) : undefined}
          emphasisFrames={indexBeatsByWord(words, emphasisBeats)}
        />
      ) : v.template === "title-card" ? (
        <TitleCard
          title={text}
          transparent={hasFarContent}
          segments={segments}
          emphasisFrames={activeEmphasisFrames}
        />
      ) : v.template === "lower-third" ? (
        <LowerThird name={text} segments={segments} emphasisFrames={activeEmphasisFrames} />
      ) : (
        <IconStack
          items={words.map((word) => ({
            label: word,
            glyph: word.charAt(0).toUpperCase(),
          }))}
        />
      );
      return withCamera(
        <>
          {visual}
          {swapFrames.length > 0 && <SwapFlash beatFrames={swapFrames} />}
        </>,
      );
    }

    case "text":
      return withCamera(
        <>
          <TitleCard
            title={text}
            transparent={hasFarContent}
            segments={segments}
            emphasisFrames={activeEmphasisFrames}
          />
          {swapFrames.length > 0 && <SwapFlash beatFrames={swapFrames} />}
        </>
      );

    case "chart":
      return withCamera(
        <AnimatedChart
          chartType={v.chartType}
          data={v.data ?? []}
          annotations={v.annotations}
        />,
      );

    case "character": {
      const name = scene.characters[0]?.name;
      const asset = name ? characterAssets[name] : undefined;
      if (!asset) {
        return withBackground(
          <AbsoluteFill style={{ backgroundColor: brand.colors.background }} />,
        );
      }
      return withBackground(
        <Character
          poseSrc={asset.poseSrc}
          expressionSrc={asset.expressionSrc}
          mouthSrc={asset.mouthSrc}
          position={scene.characters[0].position}
        />,
      );
    }

    case "dialogue": {
      const characters = scene.characters
        .filter((c) => c.onScreen)
        .map((c) => {
          const asset = characterAssets[c.name];
          return asset
            ? { name: c.name, position: c.position, ...asset }
            : null;
        })
        .filter((c): c is NonNullable<typeof c> => c !== null);
      return withBackground(
        <DialogueStage
          characters={characters}
          activeSpeaker={scene.lines?.[0]?.speaker}
          shot={v.shot}
        />,
      );
    }

    case "3d":
      if (v.source === "prerendered") {
        const src = resolvedAssetPath ?? v.assetPath;
        return src ? <AssetInsert src={src} kind="video" fit="cover" /> : null;
      }
      return (
        <ThreeDStage
          cameraPreset={v.cameraPreset}
          lightingPreset={v.lightingPreset as "studio" | "dramatic" | "flat"}
          sceneDurationInFrames={sceneDurationInFrames}
        >
          <mesh>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial color={brand.colors.primary} />
          </mesh>
        </ThreeDStage>
      );

    case "diagram":
      return resolvedAssetPath ? (
        <AssetInsert src={resolvedAssetPath} kind="video" fit="contain" />
      ) : null;

    case "product":
      return (
        <ProductHero
          shotType={v.shotType}
          imageSrc={resolvedAssetPath ?? v.assetPath}
        />
      );

    case "broll":
      return (
        <BrollSlot
          src={resolvedAssetPath ?? v.assetPath}
          treatment={v.treatment}
        />
      );

    default:
      return null;
  }
};
