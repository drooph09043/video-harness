import React from "react";
import { AbsoluteFill, staticFile } from "remotion";
import type { Scene } from "../schema";
import { useBrand } from "../components/brand/BrandContext";
import { KineticTitle } from "../components/motion/KineticTitle";
import { TitleCard } from "../components/motion/TitleCard";
import { LowerThird } from "../components/motion/LowerThird";
import { IconStack } from "../components/motion/IconStack";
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
};

/** Picks and renders the one visual-mode component a scene declares. Never more than one per scene. */
export const SceneVisual: React.FC<Props> = ({
  scene,
  characterAssets = {},
  resolvedAssetPath,
  background,
}) => {
  const brand = useBrand();
  const v = scene.visual;
  const text = scene.onScreenText ?? scene.narration ?? "";

  /** Wraps content with its generated environment plate behind it, when the scene has one. */
  const withBackground = (content: React.ReactNode): React.ReactNode =>
    background ? (
      <>
        <EnvironmentBackdrop
          src={background.src}
          kind={background.kind}
          treatment={
            "backgroundTreatment" in v ? v.backgroundTreatment : "still"
          }
        />
        {content}
      </>
    ) : (
      content
    );

  switch (v.mode) {
    case "motion": {
      const words = text.split(/\s+/).filter(Boolean);
      const visual = v.template === "kinetic-title" ? (
        <KineticTitle words={words} />
      ) : v.template === "title-card" ? (
        <TitleCard title={text} transparent={Boolean(background)} />
      ) : v.template === "lower-third" ? (
        <LowerThird name={text} />
      ) : (
        <IconStack
          items={words.map((word) => ({
            label: word,
            glyph: word.charAt(0).toUpperCase(),
          }))}
        />
      );
      return withBackground(visual);
    }

    case "text":
      return <TitleCard title={text} />;

    case "chart":
      return (
        <AnimatedChart
          chartType={v.chartType}
          data={v.data ?? []}
          annotations={v.annotations}
        />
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
        // resolvedAssetPath (set by the CLI) is already project-root-relative, like
        // ProductHero's imageSrc; staticFile() resolves it against the public/assets
        // junction (see scripts/lib/publicLinks.ts). Falls back to the raw assetPath only
        // when no CLI-resolved path was supplied (e.g. a unit test rendering in isolation).
        const src = resolvedAssetPath ?? v.assetPath;
        return src ? (
          <AssetInsert src={staticFile(src)} kind="video" fit="cover" />
        ) : null;
      }
      return (
        <ThreeDStage
          cameraPreset={v.cameraPreset}
          lightingPreset={v.lightingPreset as "studio" | "dramatic" | "flat"}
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
