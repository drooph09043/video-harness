import React from "react";
import {
  AbsoluteFill,
  Img,
  OffthreadVideo,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

type Props = {
  /**
   * Image: a path relative to the project root (passed to staticFile()). Video: currently an
   * absolute path — KNOWN BUG, not intentional. `<OffthreadVideo>` rejects a raw absolute path
   * during a real `remotion render` the same as `<Audio>` does; this case was never fixed (the
   * 3d/prerendered case was, in `renderProps.ts`). See CLAUDE.md's "Local media in Remotion" note.
   */
  src: string;
  kind: "image" | "video";
  treatment?: "still" | "ken-burns" | "loop";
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
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const scale =
    treatment === "ken-burns"
      ? interpolate(frame, [0, durationInFrames], [1, 1.08])
      : 1;
  const translateX =
    treatment === "ken-burns"
      ? interpolate(frame, [0, durationInFrames], [0, -16])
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
