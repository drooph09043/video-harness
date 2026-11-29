import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";
import { hashSeed } from "./camera";
import { maxPulse } from "./beatPulse";

const GRID_COLS = 3;
const GRID_ROWS = 4;
const BLOB_COUNT = GRID_COLS * GRID_ROWS;

/** Deterministic [0, 1) from a seed string. */
const rand01 = (seed: string): number => (hashSeed(seed) % 10_000) / 10_000;

const withAlpha = (hex: string, alpha01: number): string => {
  const a = Math.round(Math.max(0, Math.min(1, alpha01)) * 255);
  return `${hex}${a.toString(16).padStart(2, "0")}`;
};

type Props = {
  /** Deterministic — `${episodeSlug}:${sceneId}`. Same seed, same field, every render. */
  seed: string;
  variant: "wash" | "blobs";
  /** Scene-local frames of this scene's beats, so the field reacts rather than just drifting. */
  beatFrames?: number[];
};

/**
 * A procedural, brand-token-driven depth layer — the whole answer to a scene having no
 * generated background art. A deterministic jittered grid of soft blobs, built once per
 * (seed, variant) and re-evaluated every frame only for opacity (the beat reaction); position
 * and size never change after mount, so this is a pure function of (frame, seed, variant,
 * beatFrames).
 */
export const ParallaxField: React.FC<Props> = ({ seed, variant, beatFrames = [] }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();
  const pulse = maxPulse(frame, beatFrames, fps);

  if (variant === "wash") {
    return (
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at 50% 50%, ${withAlpha(brand.colors.primary, 0.08 * (1 + 0.35 * pulse))} 0%, ${brand.colors.background} 75%)`,
        }}
      />
    );
  }

  const colors = [brand.colors.primary, brand.colors.accent, brand.colors.muted];
  const cellWidth = 100 / GRID_COLS;
  const cellHeight = 100 / GRID_ROWS;

  return (
    <AbsoluteFill>
      {Array.from({ length: BLOB_COUNT }, (_, i) => {
        const col = i % GRID_COLS;
        const row = Math.floor(i / GRID_COLS);
        const jitterX = (rand01(`${seed}:${i}:jx`) * 2 - 1) * 0.18 * cellWidth;
        const jitterY = (rand01(`${seed}:${i}:jy`) * 2 - 1) * 0.18 * cellHeight;
        const centerXPct = (col + 0.5) * cellWidth + jitterX;
        const centerYPct = (row + 0.5) * cellHeight + jitterY;
        const diameter = 380 + rand01(`${seed}:${i}:d`) * (560 - 380);
        const baseAlpha = 0.1 + rand01(`${seed}:${i}:a`) * (0.22 - 0.1);
        const color = colors[i % colors.length];
        const alpha = Math.min(0.4, baseAlpha * (1 + 0.35 * pulse));

        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: `${centerXPct}%`,
              top: `${centerYPct}%`,
              width: diameter,
              height: diameter,
              translate: "-50% -50%",
              borderRadius: "50%",
              background: `radial-gradient(circle, ${withAlpha(color, alpha)} 0%, transparent 70%)`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
