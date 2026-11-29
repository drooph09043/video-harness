import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { useBrand } from "../brand/BrandContext";
import { EmphasisText } from "./EmphasisText";

type Props = {
  title: string;
  subtitle?: string;
  /** Skip the solid fill — for when an EnvironmentBackdrop is already behind this. */
  transparent?: boolean;
  /** Ordered text states; the active one is the last entry with fromFrame <= frame. When
   *  present, overrides `title`. */
  segments?: { text: string; fromFrame: number }[];
  /** Per-token emphasis frames, index-aligned with the active text's whitespace split. */
  emphasisFrames?: number[][];
};

export const TitleCard: React.FC<Props> = ({
  title,
  subtitle,
  transparent = false,
  segments,
  emphasisFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();

  const activeCandidates = segments?.filter((s) => s.fromFrame <= frame);
  const active = activeCandidates?.[activeCandidates.length - 1];
  const text = active?.text ?? title;
  const entrance = spring({
    frame: frame - (active?.fromFrame ?? 0),
    fps,
    config: { damping: 16, mass: 0.7 },
  });
  const scale = interpolate(entrance, [0, 1], [0.9, 1]);
  const opacity = interpolate(entrance, [0, 1], [0, 1]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: transparent ? undefined : brand.colors.background,
        justifyContent: "center",
        alignItems: "center",
        padding: brand.spacing.xl,
      }}
    >
      <div
        style={{
          opacity,
          transform: `scale(${scale})`,
          textAlign: "center",
          // A scrim keeps text legible over an arbitrary generated backdrop, whatever its brightness.
          ...(transparent
            ? {
                background: "rgba(0,0,0,0.45)",
                borderRadius: 16,
                padding: `${brand.spacing.sm}px ${brand.spacing.lg}px`,
              }
            : {}),
        }}
      >
        <div
          style={{
            fontFamily: brand.fonts.heading,
            fontWeight: 700,
            fontSize: 88,
            color: brand.colors.foreground,
          }}
        >
          <EmphasisText
            text={text}
            emphasisFrames={emphasisFrames}
            frame={frame}
            fps={fps}
            accentColor={brand.colors.primary}
          />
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
