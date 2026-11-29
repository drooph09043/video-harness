import React from "react";
import { AbsoluteFill, Audio, Composition, Sequence, staticFile } from "remotion";
import type { CalculateMetadataFunction } from "remotion";
import { BrandProvider } from "./components/brand/BrandContext";
import { SceneTransition } from "./components/motion/SceneTransition";
import { CTAEndCard } from "./components/ads/CTAEndCard";
import { DisclaimerBar } from "./components/ads/DisclaimerBar";
import { OfferBadge } from "./components/ads/OfferBadge";
import { MusicBed } from "./components/audio/MusicBed";
import { SfxCue } from "./components/audio/SfxCue";
import { Caption, type CaptionWord } from "./components/captions/Caption";
import { hashSeed } from "./components/motion/camera";
import {
  SceneVisual,
  type CharacterAsset,
  type ResolvedBackground,
} from "./scenes/SceneVisual";
import type { Episode as EpisodeData, Scene, CutLength, ResolvedBeat } from "./schema";
import { FORMATS, type AspectRatioId } from "./formats";
import { defaultBrand, type BrandTokens } from "../brands/default/tokens";

export type EpisodeProps = {
  episode: EpisodeData;
  brand: BrandTokens;
  aspectRatio: AspectRatioId;
  cutLength?: CutLength;
  variant?: number;
  characterAssets?: Record<string, CharacterAsset>;
  resolvedAssetPaths?: Record<string, string>;
  /** Generated environment plates/clips for character/dialogue/motion scenes, keyed by scene id. */
  backgroundAssetPaths?: Record<string, ResolvedBackground>;
  audioPaths?: Record<string, string>;
  /** Per-scene caption words, keyed by scene id (filled in by the `captions` pipeline step). */
  captionWords?: Record<string, CaptionWord[]>;
  /** Per-scene beats resolved against captions/words.json, keyed by scene id. */
  resolvedBeats?: Record<string, ResolvedBeat[]>;
  /** Path relative to the project root (passed to staticFile()) to the resolved music track file, if `episode.music` is set. */
  musicPath?: string;
  /** Sourced SFX cues per scene, keyed by scene id (filled in by the `sfx` pipeline step). */
  sfxPaths?: Record<string, Array<{ src: string; startFrame: number; volume: number }>>;
};

/** Scene length before `tts` has run and filled in a real duration. */
const DEFAULT_SCENE_FRAMES = 90;

/** Picks the scene sequence for one render target: full episode, or one ad cut + hook variant. */
export const selectScenes = (
  episode: EpisodeData,
  cutLength?: CutLength,
  variant?: number,
): Scene[] => {
  if (episode.kind !== "ad" || !episode.ad) return episode.scenes;

  const hook =
    episode.ad.hookVariants[variant ?? 0] ?? episode.ad.hookVariants[0];
  const rest = episode.scenes.filter((scene) =>
    cutLength === undefined ? true : (scene.cuts ?? []).includes(cutLength),
  );
  return [hook, ...rest];
};

export const EpisodeComposition: React.FC<EpisodeProps> = ({
  episode,
  brand,
  cutLength,
  variant,
  characterAssets = {},
  resolvedAssetPaths = {},
  backgroundAssetPaths = {},
  audioPaths = {},
  captionWords = {},
  resolvedBeats = {},
  musicPath,
  sfxPaths = {},
}) => {
  const scenes = selectScenes(episode, cutLength, variant);
  let cursor = 0;
  const placed = scenes.map((scene) => {
    const from = cursor;
    const durationInFrames = scene.durationInFrames ?? DEFAULT_SCENE_FRAMES;
    cursor += durationInFrames;
    return { scene, from, durationInFrames };
  });

  // Per-boundary whip axis/sign, deterministic from the episode+boundary index, so the outgoing
  // scene's whip-out and the next scene's whip-in always agree on direction. Boundary i sits
  // between scenes[i] and scenes[i+1].
  const boundaryWhip = (boundaryIndex: number): { axis: "x" | "y"; sign: 1 | -1 } => ({
    axis: hashSeed(`${episode.slug}:${boundaryIndex}`) % 2 ? "x" : "y",
    sign: boundaryIndex % 2 === 0 ? 1 : -1,
  });

  // Duck the music bed under any scene that has real narration audio.
  const duckRanges = placed
    .filter(({ scene }) => audioPaths[scene.id])
    .map(({ from, durationInFrames }) => ({
      startFrame: from,
      endFrame: from + durationInFrames,
    }));

  return (
    <BrandProvider brand={brand}>
      <AbsoluteFill style={{ backgroundColor: brand.colors.background }}>
        {placed.map(({ scene, from, durationInFrames }, index) => {
          const inWhip = index > 0 ? boundaryWhip(index - 1) : undefined;
          const outWhip = index < placed.length - 1 ? boundaryWhip(index) : undefined;
          return (
          <Sequence
            key={scene.id}
            from={from}
            durationInFrames={durationInFrames}
            name={scene.id}
          >
            <SceneTransition
              type={scene.transitionIn}
              outType={scene.transitionOut}
              sceneDurationInFrames={durationInFrames}
              inWhipAxis={inWhip?.axis}
              inWhipSign={inWhip?.sign}
              outWhipAxis={outWhip?.axis}
              outWhipSign={outWhip?.sign}
            >
              <SceneVisual
                scene={scene}
                characterAssets={characterAssets}
                resolvedAssetPath={resolvedAssetPaths[scene.id]}
                background={backgroundAssetPaths[scene.id]}
                beats={resolvedBeats[scene.id] ?? []}
                sceneDurationInFrames={durationInFrames}
                seed={`${episode.slug}:${scene.id}`}
              />
            </SceneTransition>
            {audioPaths[scene.id] && (
              <Audio src={staticFile(audioPaths[scene.id])} />
            )}
            {(sfxPaths[scene.id] ?? []).map((cue, i) => (
              <SfxCue key={i} src={cue.src} startFrame={cue.startFrame} volume={cue.volume} />
            ))}
            {episode.captions && captionWords[scene.id] && (
              <Caption words={captionWords[scene.id]} />
            )}
            {episode.ad?.offer && !scene.ctaEndCard && (
              <OfferBadge text={episode.ad.offer} />
            )}
            {scene.ctaEndCard && episode.ad && (
              <CTAEndCard ctaText={episode.ad.ctaText} url={episode.ad.url} />
            )}
          </Sequence>
          );
        })}
        {episode.ad && episode.ad.disclaimers.length > 0 && (
          <DisclaimerBar text={episode.ad.disclaimers.join("   ·   ")} />
        )}
        {episode.music && musicPath && (
          <MusicBed
            src={musicPath}
            baseVolume={episode.music.volume}
            duckRanges={duckRanges}
          />
        )}
      </AbsoluteFill>
    </BrandProvider>
  );
};

const calculateEpisodeMetadata: CalculateMetadataFunction<EpisodeProps> = ({
  props,
}) => {
  const format = FORMATS[props.aspectRatio];
  const scenes = selectScenes(props.episode, props.cutLength, props.variant);
  const durationInFrames = Math.max(
    1,
    scenes.reduce(
      (sum, scene) => sum + (scene.durationInFrames ?? DEFAULT_SCENE_FRAMES),
      0,
    ),
  );
  return {
    width: format.width,
    height: format.height,
    fps: format.fps,
    durationInFrames,
  };
};

const placeholderEpisode: EpisodeData = {
  slug: "placeholder",
  title: "Placeholder",
  kind: "content",
  brand: "default",
  format: "faceless-motion",
  aspectRatios: ["9:16"],
  captions: true,
  cast: [],
  scenes: [
    {
      id: "placeholder",
      narration: "",
      onScreenText: "Open with `npm run reel -- new <slug>`",
      visual: { mode: "text", background: "solid", depthField: "off" },
      characters: [],
      sfx: [],
      beats: [],
      transitionIn: "cut",
      transitionOut: "cut",
      ctaEndCard: false,
      durationInFrames: 90,
    },
  ],
};

export const EpisodeCompositionRoot: React.FC = () => (
  <Composition
    id="Episode"
    component={EpisodeComposition}
    fps={30}
    width={1080}
    height={1920}
    durationInFrames={90}
    calculateMetadata={calculateEpisodeMetadata}
    defaultProps={{
      episode: placeholderEpisode,
      brand: defaultBrand,
      aspectRatio: "9:16",
    }}
  />
);
