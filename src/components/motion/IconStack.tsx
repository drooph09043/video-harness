import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { useBrand } from "../brand/BrandContext";

type IconItem = {
  label: string;
  /** Inline SVG markup or emoji glyph — kept generic so any icon source works. */
  glyph: string;
};

type Props = {
  items: IconItem[];
  direction?: "row" | "column";
  stagger?: number;
};

export const IconStack: React.FC<Props> = ({
  items,
  direction = "row",
  stagger = 8,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      <div
        style={{
          display: "flex",
          flexDirection: direction,
          gap: brand.spacing.lg,
        }}
      >
        {items.map((item, i) => {
          const entrance = spring({
            frame: frame - i * stagger,
            fps,
            config: { damping: 12 },
          });
          const scale = interpolate(entrance, [0, 1], [0.4, 1]);
          const opacity = interpolate(entrance, [0, 1], [0, 1]);
          return (
            <div
              key={`${item.label}-${i}`}
              style={{
                opacity,
                transform: `scale(${scale})`,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: brand.spacing.xs,
              }}
            >
              <div style={{ fontSize: 64 }}>{item.glyph}</div>
              <div
                style={{
                  fontFamily: brand.fonts.body,
                  fontSize: 24,
                  color: brand.colors.foreground,
                }}
              >
                {item.label}
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
