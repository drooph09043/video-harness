import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  OffthreadVideo,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

type Props = {
  /** Image: a path relative to the project root (passed to staticFile()). Video: an absolute path. */
  src: string;
  kind: "image" | "video";
  treatment?: "still" | "ken-burns" | "loop";
  /** The *scene's* duration, not the composition's. useVideoConfig().durationInFrames is the
   *  whole composition (this renders inside a per-scene Sequence), which made the ken-burns
   *  range unreachable — a 239-frame scene in a 968-frame composition only reached scale 1.0198.
   *  Falls back to the composition duration when omitted, which is wrong inside a Sequence —
   *  always pass this when rendering as part of an episode. */
  sceneDurationInFrames?: number;
};

/**
 * A generated environment plate or looping clip behind a character/dialogue/motion scene
 * (see the `visual-world` skill, `/gemini-asset` command). Always a background layer —
 * the scene's own content renders on top of this, not instead of it.
 */
export const EnvironmentBackdrop: React.FC<Props> = ({
  src,
  kind,
  treatment = "still",
  sceneDurationInFrames,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const span = sceneDurationInFrames ?? durationInFrames;
  const kenBurnsOpts = {
    easing: Easing.inOut(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  } as const;

  const scale =
    treatment === "ken-burns"
      ? interpolate(frame, [0, span], [1, 1.08], kenBurnsOpts)
      : 1;
  const translateX =
    treatment === "ken-burns"
      ? interpolate(frame, [0, span], [0, -16], kenBurnsOpts)
      : 0;
  const style: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    scale,
    translate: `${translateX}px 0`,
  };

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {kind === "video" ? (
        // Remotion's OffthreadVideo has no `loop` prop — a "loop" treatment needs the
        // source clip itself generated at (or trimmed to) the scene's actual length.
        <OffthreadVideo src={src} style={style} />
      ) : (
        <Img src={staticFile(src)} style={style} />
      )}
    </AbsoluteFill>
  );
};
