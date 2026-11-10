import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";
import { getFormatByDimensions } from "../../formats";

type Props = {
  name: string;
  role?: string;
};

export const LowerThird: React.FC<Props> = ({ name, role }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const brand = useBrand();
  const { safeArea } = getFormatByDimensions(width, height);

  const entrance = spring({ frame, fps, config: { damping: 18 } });
  const translateX = interpolate(entrance, [0, 1], [-60, 0]);
  const opacity = interpolate(entrance, [0, 1], [0, 1]);

  return (
    <div
      style={{
        position: "absolute",
        left: safeArea.left,
        bottom: safeArea.bottom,
        opacity,
        transform: `translateX(${translateX}px)`,
        backgroundColor: brand.colors.background,
        borderLeft: `6px solid ${brand.colors.primary}`,
        padding: `${brand.spacing.xs}px ${brand.spacing.sm}px`,
        maxWidth: `calc(100% - ${safeArea.left + safeArea.right}px)`,
      }}
    >
      <div
        style={{
          fontFamily: brand.fonts.heading,
          fontWeight: 700,
          fontSize: 32,
          color: brand.colors.foreground,
        }}
      >
        {name}
      </div>
      {role ? (
        <div
          style={{
            fontFamily: brand.fonts.body,
            fontSize: 22,
            color: brand.colors.muted,
          }}
        >
          {role}
        </div>
      ) : null}
    </div>
  );
};
