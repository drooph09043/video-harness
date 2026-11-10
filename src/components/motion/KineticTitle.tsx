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
  words: string[];
  /** Frames between each word's entrance. */
  stagger?: number;
  fontSize?: number;
  align?: "left" | "center" | "right";
};

export const KineticTitle: React.FC<Props> = ({
  words,
  stagger = 6,
  fontSize = 96,
  align = "center",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems:
          align === "center"
            ? "center"
            : align === "left"
              ? "flex-start"
              : "flex-end",
        padding: brand.spacing.lg,
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: align === "center" ? "center" : "flex-start",
          gap: `0 ${brand.spacing.sm}px`,
          fontFamily: brand.fonts.heading,
          fontSize,
          fontWeight: 700,
          color: brand.colors.foreground,
          textAlign: align,
        }}
      >
        {words.map((word, i) => {
          const entrance = spring({
            frame: frame - i * stagger,
            fps,
            config: { damping: 14, mass: 0.6 },
          });
          return (
            <span
              key={`${word}-${i}`}
              style={{
                // Individual transform properties (not a `transform` string) stay
                // editable in Remotion Studio — see remotion-best-practices.
                opacity: interpolate(entrance, [0, 1], [0, 1]),
                translate: `0 ${interpolate(entrance, [0, 1], [40, 0])}px`,
              }}
            >
              {word}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
