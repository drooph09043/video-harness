import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { getFormatByDimensions, getSafeContentBox } from "../../formats";

type Props = {
  primary: React.ReactNode;
  /** Rendered beside `primary` in landscape formats, below it in portrait/square. */
  secondary?: React.ReactNode;
};

/** Adapts a scene to the active aspect ratio's safe area, repositioning elements rather than cropping. */
export const FormatFrame: React.FC<Props> = ({ primary, secondary }) => {
  const { width, height } = useVideoConfig();
  const format = getFormatByDimensions(width, height);
  const box = getSafeContentBox(format.id);
  const isLandscape = format.width > format.height;

  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          left: box.x,
          top: box.y,
          width: box.width,
          height: box.height,
          display: "flex",
          flexDirection: isLandscape ? "row" : "column",
          gap: 24,
        }}
      >
        <div
          style={{
            position: "relative",
            flex: secondary ? 1 : undefined,
            width: "100%",
            height: "100%",
          }}
        >
          {primary}
        </div>
        {secondary ? (
          <div style={{ position: "relative", flex: 1 }}>{secondary}</div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
