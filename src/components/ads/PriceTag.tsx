import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";

type Props = {
  price: string;
  originalPrice?: string;
};

export const PriceTag: React.FC<Props> = ({ price, originalPrice }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();

  const entrance = spring({ frame, fps, config: { damping: 14 } });
  const translateY = interpolate(entrance, [0, 1], [30, 0]);
  const opacity = interpolate(entrance, [0, 1], [0, 1]);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        gap: brand.spacing.sm,
        opacity,
        transform: `translateY(${translateY}px)`,
        backgroundColor: brand.colors.primary,
        color: brand.colors.foreground,
        borderRadius: 12,
        padding: `${brand.spacing.xs}px ${brand.spacing.md}px`,
      }}
    >
      <span
        style={{
          fontFamily: brand.fonts.heading,
          fontWeight: 700,
          fontSize: 48,
        }}
      >
        {price}
      </span>
      {originalPrice ? (
        <span
          style={{
            fontFamily: brand.fonts.body,
            fontSize: 28,
            textDecoration: "line-through",
            opacity: 0.7,
          }}
        >
          {originalPrice}
        </span>
      ) : null}
    </div>
  );
};
