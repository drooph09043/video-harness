import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";
import { getFormatByDimensions } from "../../formats";

type Props = {
  text: string;
};

/** Required disclaimer text from the brand's legal.md. Must stay on screen long enough to read. */
export const DisclaimerBar: React.FC<Props> = ({ text }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const brand = useBrand();
  const { safeArea } = getFormatByDimensions(width, height);

  const opacity = interpolate(frame, [0, 10], [0, 1], {
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        left: safeArea.left,
        right: safeArea.right,
        bottom: Math.max(safeArea.bottom - 60, 0),
        opacity,
        backgroundColor: "rgba(0,0,0,0.55)",
        color: brand.colors.foreground,
        fontFamily: brand.fonts.body,
        fontSize: 18,
        padding: `${brand.spacing.xs}px ${brand.spacing.sm}px`,
        textAlign: "center",
      }}
    >
      {text}
    </div>
  );
};
