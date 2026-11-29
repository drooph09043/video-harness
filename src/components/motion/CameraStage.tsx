import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { getFormatByDimensions } from "../../formats";
import {
  cameraStateAt,
  idleOffset,
  layerStyle,
  type CameraKey,
} from "./camera";

type Props = {
  /** Scene-local camera keys resolved from `camera` beats. */
  keys: CameraKey[];
  sceneDurationInFrames: number;
  /** Deterministic — `${episodeSlug}:${sceneId}`. */
  seed: string;
  /** Suppresses the default push when the scene's own backdrop already owns the drift
   *  (ken-burns treatment). Idle motion and any explicit camera beats still apply. */
  idleOnly?: boolean;
  /** Rendered at far depth, behind everything — the EnvironmentBackdrop, when the scene has one. */
  far?: React.ReactNode;
  /** Rendered at mid depth — the ParallaxField. */
  mid?: React.ReactNode;
  /** The scene's own template output, at near depth. */
  children: React.ReactNode;
};

const addOffset = (
  state: { scale: number; x: number; y: number },
  offset: { x: number; y: number; scale: number },
) => ({
  scale: state.scale + offset.scale,
  x: state.x + offset.x,
  y: state.y + offset.y,
});

/** The reusable camera primitive: three nested depth layers, each moving at a different rate
 *  under the same eased camera state plus idle secondary motion. Phase 3's isometric mode is
 *  specified to reuse cameraStateAt directly for its own orthographic truck. */
export const CameraStage: React.FC<Props> = ({
  keys,
  sceneDurationInFrames,
  seed,
  idleOnly,
  far,
  mid,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const { safeArea } = getFormatByDimensions(width, height);

  const base = cameraStateAt(frame, keys, {
    fps,
    sceneDurationInFrames,
    seed,
    idleOnly,
  });

  const farState = addOffset(base, idleOffset(frame, fps, seed, "far"));
  const midState = addOffset(base, idleOffset(frame, fps, seed, "mid"));
  const nearState = addOffset(base, idleOffset(frame, fps, seed, "near"));

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {far && (
        <AbsoluteFill style={layerStyle(farState, "far", safeArea)}>{far}</AbsoluteFill>
      )}
      {mid && (
        <AbsoluteFill style={layerStyle(midState, "mid", safeArea)}>{mid}</AbsoluteFill>
      )}
      <AbsoluteFill style={layerStyle(nearState, "near", safeArea)}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};
