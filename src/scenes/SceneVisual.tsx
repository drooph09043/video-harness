import React from "react";
import { AbsoluteFill } from "remotion";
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

export type CharacterAsset = {
  poseSrc: string;
  expressionSrc?: string;
  mouthSrc?: string;
};

type Props = {
  scene: Scene;
  /** character name -> resolved rig asset paths, from /characters/<name>/character.json. */
  characterAssets?: Record<string, CharacterAsset>;
  /** Absolute path to this scene's registered/rendered asset (3d/product/broll clip, or manim output), resolved by the CLI. */
  resolvedAssetPath?: string;
};

/** Picks and renders the one visual-mode component a scene declares. Never more than one per scene. */
export const SceneVisual: React.FC<Props> = ({
  scene,
  characterAssets = {},
  resolvedAssetPath,
}) => {
  const brand = useBrand();
  const v = scene.visual;
  const text = scene.onScreenText ?? scene.narration ?? "";

  switch (v.mode) {
    case "motion": {
      const words = text.split(/\s+/).filter(Boolean);
      if (v.template === "kinetic-title") return <KineticTitle words={words} />;
      if (v.template === "title-card") return <TitleCard title={text} />;
      if (v.template === "lower-third") return <LowerThird name={text} />;
      return (
        <IconStack
          items={words.map((word) => ({
            label: word,
            glyph: word.charAt(0).toUpperCase(),
          }))}
        />
      );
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
        return (
          <AbsoluteFill style={{ backgroundColor: brand.colors.background }} />
        );
      }
      return (
        <Character
          poseSrc={asset.poseSrc}
          expressionSrc={asset.expressionSrc}
          mouthSrc={asset.mouthSrc}
          position={scene.characters[0].position}
        />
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
      return (
        <DialogueStage
          characters={characters}
          activeSpeaker={scene.lines?.[0]?.speaker}
          shot={v.shot}
        />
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
