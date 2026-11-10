import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { useBrand } from "../brand/BrandContext";
import type { CharacterPosition } from "./Character";

type Props = {
  text: string;
  /** Which side of the frame this bubble anchors toward, matching its character's position. */
  position?: CharacterPosition;
};

export const SpeechBubble: React.FC<Props> = ({
  text,
  position = "center",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();

  const entrance = spring({ frame, fps, config: { damping: 12 } });
  const scale = interpolate(entrance, [0, 1], [0.6, 1]);
  const opacity = interpolate(entrance, [0, 1], [0, 1]);
  const align =
    position === "left"
      ? "flex-start"
      : position === "right"
        ? "flex-end"
        : "center";

  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-start",
        alignItems: align,
        paddingTop: brand.spacing.xl,
      }}
    >
      <div
        style={{
          opacity,
          transform: `scale(${scale})`,
          backgroundColor: brand.colors.foreground,
          color: brand.colors.background,
          borderRadius: 24,
          padding: `${brand.spacing.sm}px ${brand.spacing.md}px`,
          maxWidth: "70%",
          fontFamily: brand.fonts.body,
          fontSize: 28,
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};
