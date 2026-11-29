import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";
import { getFormatByDimensions } from "../../formats";
import { EmphasisText } from "./EmphasisText";

type Props = {
  name: string;
  role?: string;
  /** Ordered text states; the active one is the last entry with fromFrame <= frame. When
   *  present, overrides `name`. */
  segments?: { text: string; fromFrame: number }[];
  /** Per-token emphasis frames, index-aligned with the active text's whitespace split. */
  emphasisFrames?: number[][];
};

export const LowerThird: React.FC<Props> = ({ name, role, segments, emphasisFrames }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const brand = useBrand();
  const { safeArea } = getFormatByDimensions(width, height);

  const activeCandidates = segments?.filter((s) => s.fromFrame <= frame);
  const active = activeCandidates?.[activeCandidates.length - 1];
  const text = active?.text ?? name;
  const entrance = spring({ frame: frame - (active?.fromFrame ?? 0), fps, config: { damping: 18 } });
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
        <EmphasisText
          text={text}
          emphasisFrames={emphasisFrames}
          frame={frame}
          fps={fps}
          accentColor={brand.colors.primary}
        />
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
