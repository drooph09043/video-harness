import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { useBrand } from "../brand/BrandContext";

type Props = {
  title: string;
  subtitle?: string;
};

export const TitleCard: React.FC<Props> = ({ title, subtitle }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();

  const entrance = spring({ frame, fps, config: { damping: 16, mass: 0.7 } });
  const scale = interpolate(entrance, [0, 1], [0.9, 1]);
  const opacity = interpolate(entrance, [0, 1], [0, 1]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: brand.colors.background,
        justifyContent: "center",
        alignItems: "center",
        padding: brand.spacing.xl,
      }}
    >
      <div
        style={{ opacity, transform: `scale(${scale})`, textAlign: "center" }}
      >
        <div
          style={{
            fontFamily: brand.fonts.heading,
            fontWeight: 700,
            fontSize: 88,
            color: brand.colors.foreground,
          }}
        >
          {title}
        </div>
        {subtitle ? (
          <div
            style={{
              marginTop: brand.spacing.sm,
              fontFamily: brand.fonts.body,
              fontSize: 40,
              color: brand.colors.muted,
            }}
          >
            {subtitle}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
