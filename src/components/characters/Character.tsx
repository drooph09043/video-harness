import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

export type CharacterPosition = "left" | "center" | "right";

type Props = {
  /** Path relative to the project root (passed to staticFile()) — never redraw the rig, only swap these. */
  poseSrc: string;
  expressionSrc?: string;
  /** Current Rhubarb viseme shape, only present while the character is speaking. */
  mouthSrc?: string;
  position?: CharacterPosition;
  /** Blink, breathe, small sway. Disable for a perfectly still shot. */
  idle?: boolean;
  height?: number;
};

const JUSTIFY: Record<CharacterPosition, string> = {
  left: "flex-start",
  center: "center",
  right: "flex-end",
};

export const Character: React.FC<Props> = ({
  poseSrc,
  expressionSrc,
  mouthSrc,
  position = "center",
  idle = true,
  height = 1400,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const breathe = idle
    ? interpolate(Math.sin((frame / fps) * Math.PI * 0.6), [-1, 1], [-6, 6])
    : 0;
  const sway = idle
    ? interpolate(Math.sin((frame / fps) * Math.PI * 0.35), [-1, 1], [-3, 3])
    : 0;
  const blinkCycle = frame % (fps * 4);
  const blinking = idle && blinkCycle < 4;

  return (
    <AbsoluteFill
      style={{
        display: "flex",
        flexDirection: "row",
        justifyContent: JUSTIFY[position],
        alignItems: "flex-end",
      }}
    >
      <div
        style={{
          position: "relative",
          height,
          transform: `translateY(${breathe}px) rotate(${sway * 0.2}deg)`,
        }}
      >
        {/* Not absolutely positioned: this is what gives the wrapper div its width. The
            overlays below are absolute, layered on top of the box this establishes. */}
        <Img src={staticFile(poseSrc)} style={{ display: "block", height: "100%" }} />
        {expressionSrc ? (
          <Img
            src={staticFile(expressionSrc)}
            style={{
              position: "absolute",
              bottom: 0,
              height: "100%",
              transform: blinking ? "scaleY(0.05)" : undefined,
              transformOrigin: "center 30%",
            }}
          />
        ) : null}
        {mouthSrc ? (
          <Img
            src={staticFile(mouthSrc)}
            style={{ position: "absolute", bottom: 0, height: "100%" }}
          />
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
