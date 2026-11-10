import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";

type Props = {
  text: string;
  corner?: "top-left" | "top-right";
};

export const OfferBadge: React.FC<Props> = ({ text, corner = "top-right" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();

  const entrance = spring({
    frame,
    fps,
    config: { damping: 10, stiffness: 180 },
  });
  const scale = interpolate(entrance, [0, 1], [0, 1]);
  const rotate = corner === "top-right" ? 8 : -8;

  return (
    <div
      style={{
        position: "absolute",
        [corner === "top-right" ? "right" : "left"]: brand.spacing.lg,
        top: brand.spacing.lg,
        transform: `scale(${scale}) rotate(${rotate}deg)`,
        backgroundColor: brand.colors.accent,
        color: brand.colors.background,
        borderRadius: "50%",
        width: 140,
        height: 140,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        fontFamily: brand.fonts.heading,
        fontWeight: 700,
        fontSize: 22,
        padding: brand.spacing.xs,
      }}
    >
      {text}
    </div>
  );
};
