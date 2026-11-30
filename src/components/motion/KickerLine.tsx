import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";
import { getFormatByDimensions } from "../../formats";
import { EmphasisText } from "./EmphasisText";

type Props = {
  /** Ordered text states from reveal/swap beats; same shape TitleCard/LowerThird take. */
  segments?: { text: string; fromFrame: number }[];
  fallback: string;
  emphasisFrames?: number[][];
};

/**
 * A short label strip shared by `flow` and `vector-space` — both modes need the same
 * "≤5-word label with segments and per-token emphasis" strip Phase 1 gave LowerThird/TitleCard,
 * extracted once rather than duplicated. Renders at the *top* of the safe content box, not the
 * bottom: Caption is pinned near the bottom (src/Episode.tsx), and the pre-existing
 * LowerThird/Caption bottom-anchor overlap (docs/benchmarks/beat-engine.md) should not be made
 * worse by new content landing in the same place.
 */
export const KickerLine: React.FC<Props> = ({ segments, fallback, emphasisFrames }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const brand = useBrand();
  const { safeArea } = getFormatByDimensions(width, height);

  const activeCandidates = segments?.filter((s) => s.fromFrame <= frame);
  const active = activeCandidates?.[activeCandidates.length - 1];
  const text = active?.text ?? fallback;
  const entrance = spring({
    frame: frame - (active?.fromFrame ?? 0),
    fps,
    config: { damping: 18 },
  });
  const opacity = interpolate(entrance, [0, 1], [0, 1]);
  const translateY = interpolate(entrance, [0, 1], [-20, 0]);

  if (!text) return null;

  return (
    <AbsoluteFill
      style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: safeArea.top }}
    >
      <div
        style={{
          opacity,
          translate: `0 ${translateY}px`,
          backgroundColor: brand.colors.background,
          borderRadius: 999,
          padding: `${brand.spacing.xs}px ${brand.spacing.md}px`,
          maxWidth: `calc(100% - ${safeArea.left + safeArea.right}px)`,
        }}
      >
        <div
          style={{
            fontFamily: brand.fonts.heading,
            fontWeight: 700,
            fontSize: 32,
            color: brand.colors.foreground,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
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
      </div>
    </AbsoluteFill>
  );
};
