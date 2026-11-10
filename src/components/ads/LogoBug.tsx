import React from "react";
import { Img, staticFile, useVideoConfig } from "remotion";
import { getFormatByDimensions } from "../../formats";

type Props = {
  logoSrc: string;
  corner?: "top-right" | "bottom-right";
};

/** Small persistent corner watermark. */
export const LogoBug: React.FC<Props> = ({ logoSrc, corner = "top-right" }) => {
  const { width, height } = useVideoConfig();
  const { safeArea } = getFormatByDimensions(width, height);

  return (
    <Img
      src={staticFile(logoSrc)}
      style={{
        position: "absolute",
        right: safeArea.right,
        top: corner === "top-right" ? safeArea.top : undefined,
        bottom: corner === "bottom-right" ? safeArea.bottom : undefined,
        height: 48,
        opacity: 0.85,
        filter: `drop-shadow(0 1px 4px rgba(0,0,0,0.4))`,
      }}
    />
  );
};
