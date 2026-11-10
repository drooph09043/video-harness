import React from "react";
import {
  AbsoluteFill,
  OffthreadVideo,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

type Props = {
  src: string;
  treatment?: "cut" | "ken-burns";
};

/** User-supplied or stock footage. Ken Burns treatment adds a slow zoom/pan over the clip. */
export const BrollSlot: React.FC<Props> = ({ src, treatment = "cut" }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const scale =
    treatment === "ken-burns"
      ? interpolate(frame, [0, durationInFrames], [1, 1.12])
      : 1;
  const translateX =
    treatment === "ken-burns"
      ? interpolate(frame, [0, durationInFrames], [0, -24])
      : 0;

  return (
    <AbsoluteFill>
      <OffthreadVideo
        src={src}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: `scale(${scale}) translateX(${translateX}px)`,
        }}
      />
    </AbsoluteFill>
  );
};
