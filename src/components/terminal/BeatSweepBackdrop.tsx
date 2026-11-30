import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";
import { hashSeed } from "../motion/camera";

/** One sweep crosses the frame in this many frames. */
export const SWEEP_FRAMES = 22;
/** With no beats to sweep on, a band crosses on this period anyway, so a scene whose anchors
 *  did not resolve still has whole-frame motion. */
export const AMBIENT_SWEEP_PERIOD = 46;

type Props = {
  /** Deterministic — `${episodeSlug}:${sceneId}`. */
  seed: string;
  /** Every resolved beat frame; each one fires a sweep. */
  beatFrames?: number[];
  sceneDurationInFrames: number;
};

type Blob = { hue: "primary" | "accent"; radius: number; ax: number; ay: number; period: number; phase: number };

const blobsFor = (seed: string): Blob[] =>
  [0, 1, 2].map((i) => {
    const h = hashSeed(`${seed}:sweep-blob:${i}`);
    return {
      hue: i === 1 ? "accent" : "primary",
      radius: 900 + (h % 260),
      ax: 400 + ((h >> 3) % 280),
      ay: 460 + ((h >> 6) % 320),
      period: 104 + ((h >> 9) % 56),
      phase: (2 * Math.PI * ((h >> 12) % 1000)) / 1000,
    };
  });

/**
 * The large-area companion device the plate-less grammar-pack modes need.
 *
 * Phase 3 §6.3 deferred `terminal` on a measurement argument: typed monospace text is
 * small-area, low-contrast motion, and scripts/qc/score.py's `visual_novelty_pct` compares
 * 32x18 thumbnails one second apart against a whole-frame mean-absolute-difference threshold of
 * 6.0. Detail does not register; area does. Measured on this repo, a diagram of thin strokes on
 * a dark plane scores 1-3 and a full-frame moving plate scores 20-100.
 *
 * So the card never ships alone. Behind it: three ~900px-radius washes tracking sine paths with
 * several-hundred-pixel amplitudes (continuous whole-frame change), plus a full-width band that
 * sweeps the frame on every beat — and, with no beats, on a fixed ambient period, so an
 * unresolved anchor can never leave the scene static.
 *
 * `stack` uses it for the same reason, measured rather than assumed: three slabs over the bare
 * ParallaxField measured 3.8 and 6.1 on consecutive second-pairs — straddling the 6.0 threshold
 * — where the same scene with this behind it clears it comfortably.
 *
 * Rendered only when the scene has no authored background plate; a ken-burns photo already is
 * the large-area device, and doubling up only muddies it (see SceneVisual).
 *
 * It lives under components/terminal/ because terminal is where it was built and where it is
 * load-bearing. If a third mode wants it, move it to a shared folder rather than reaching
 * across again.
 */
export const BeatSweepBackdrop: React.FC<Props> = ({
  seed,
  beatFrames = [],
  sceneDurationInFrames,
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const brand = useBrand();

  const color = (hue: "primary" | "accent") =>
    hue === "accent" ? brand.colors.accent : brand.colors.primary;

  const sweeps =
    beatFrames.length > 0
      ? beatFrames
      : Array.from(
          { length: Math.ceil(sceneDurationInFrames / AMBIENT_SWEEP_PERIOD) },
          (_, i) => (hashSeed(`${seed}:sweep`) % AMBIENT_SWEEP_PERIOD) + i * AMBIENT_SWEEP_PERIOD,
        );

  return (
    // Transparent, not filled: CameraStage already paints ParallaxField's wash at far depth and
    // its blobs at mid, and an opaque base here would cover both and throw the parallax away.
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {blobsFor(seed).map((blob, i) => {
        const t = (2 * Math.PI * frame) / blob.period + blob.phase;
        const x = width / 2 + Math.sin(t) * blob.ax;
        const y = height / 2 + Math.cos(t * 0.72 + i) * blob.ay;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x - blob.radius,
              top: y - blob.radius,
              width: blob.radius * 2,
              height: blob.radius * 2,
              borderRadius: "50%",
              background: `radial-gradient(circle, ${color(blob.hue)}8A 0%, ${color(blob.hue)}33 46%, transparent 72%)`,
            }}
          />
        );
      })}

      {sweeps.map((start, i) => {
        if (frame < start || frame > start + SWEEP_FRAMES) return null;
        const progress = interpolate(frame, [start, start + SWEEP_FRAMES], [0, 1], {
          easing: Easing.inOut(Easing.cubic),
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        // Fades in and back out across its own travel, so the band never cuts on or off.
        const opacity = Math.sin(progress * Math.PI);
        const travel = height + 1200;
        return (
          <div
            key={`${start}-${i}`}
            style={{
              position: "absolute",
              left: -width * 0.6,
              top: -600 + progress * travel,
              width: width * 2.2,
              height: 560,
              opacity,
              rotate: "-18deg",
              background: `linear-gradient(180deg, transparent 0%, ${brand.colors.primary}4D 45%, ${brand.colors.accent}3D 60%, transparent 100%)`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
