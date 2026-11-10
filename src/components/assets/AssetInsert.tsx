import React from "react";
import {
  AbsoluteFill,
  Img,
  OffthreadVideo,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

type Props = {
  src: string;
  kind?: "image" | "video";
  fit?: "cover" | "contain";
};

/** A still asset insert (product shot, diagram export, screenshot) with a simple entrance. */
export const AssetInsert: React.FC<Props> = ({
  src,
  kind = "image",
  fit = "contain",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const entrance = spring({ frame, fps, config: { damping: 16 } });
  const opacity = interpolate(entrance, [0, 1], [0, 1]);
  const scale = interpolate(entrance, [0, 1], [0.96, 1]);
  const style: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: fit,
    opacity,
    transform: `scale(${scale})`,
  };

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      {kind === "video" ? (
        <OffthreadVideo src={src} style={style} />
      ) : (
        <Img src={src} style={style} />
      )}
    </AbsoluteFill>
  );
};
