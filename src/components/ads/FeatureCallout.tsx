import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";

type Props = {
  /** Anchor point on the product image, in percent of frame width/height. */
  x: number;
  y: number;
  label: string;
  side?: "left" | "right";
};

/** A line plus label pointing to one product part. */
export const FeatureCallout: React.FC<Props> = ({
  x,
  y,
  label,
  side = "right",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();

  const entrance = spring({ frame, fps, config: { damping: 14 } });
  const opacity = interpolate(entrance, [0, 1], [0, 1]);
  const lineLength = interpolate(entrance, [0, 1], [0, 120]);

  return (
    <div style={{ position: "absolute", left: `${x}%`, top: `${y}%`, opacity }}>
      <div
        style={{
          position: "absolute",
          width: 10,
          height: 10,
          borderRadius: "50%",
          backgroundColor: brand.colors.accent,
          left: -5,
          top: -5,
        }}
      />
      <div
        style={{
          position: "absolute",
          height: 3,
          width: lineLength,
          backgroundColor: brand.colors.accent,
          left: side === "right" ? 0 : -lineLength,
          top: -1,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: side === "right" ? lineLength + 8 : -lineLength - 8,
          top: -14,
          transform: side === "right" ? undefined : "translateX(-100%)",
          whiteSpace: "nowrap",
          backgroundColor: brand.colors.background,
          color: brand.colors.foreground,
          padding: `${brand.spacing.xs}px ${brand.spacing.sm}px`,
          borderRadius: 8,
          fontFamily: brand.fonts.body,
          fontSize: 22,
        }}
      >
        {label}
      </div>
    </div>
  );
};
