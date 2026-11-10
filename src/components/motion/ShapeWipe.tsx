import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { useBrand } from "../brand/BrandContext";

type Props = {
  durationInFrames: number;
  direction?:
    | "left-to-right"
    | "right-to-left"
    | "top-to-bottom"
    | "bottom-to-top";
  color?: string;
};

/** A solid color panel that wipes across the full frame — used standalone or inside SceneTransition. */
export const ShapeWipe: React.FC<Props> = ({
  durationInFrames,
  direction = "left-to-right",
  color,
}) => {
  const frame = useCurrentFrame();
  const brand = useBrand();
  const fill = color ?? brand.colors.primary;

  const progress = interpolate(frame, [0, durationInFrames], [0, 1], {
    easing: Easing.inOut(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const horizontal =
    direction === "left-to-right" || direction === "right-to-left";
  const reversed =
    direction === "right-to-left" || direction === "bottom-to-top";
  const travel = interpolate(
    progress,
    [0, 0.5, 1],
    reversed ? [100, 0, -100] : [-100, 0, 100],
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: fill,
        transform: horizontal
          ? `translateX(${travel}%)`
          : `translateY(${travel}%)`,
      }}
    />
  );
};
