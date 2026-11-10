import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";
import { getFormatByDimensions } from "../../formats";

export type CaptionWord = {
  text: string;
  startFrame: number;
  endFrame: number;
  /** Dialogue scenes: which character said this word, for per-speaker color. */
  speaker?: string;
};

type Props = {
  words: CaptionWord[];
  /** Character name -> color, for dialogue captions. Falls back to the brand's captionHighlight. */
  speakerColors?: Record<string, string>;
};

/** Burned-in, word-highlighted captions driven by Whisper word timings. Shows a short rolling window. */
export const Caption: React.FC<Props> = ({ words, speakerColors = {} }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const brand = useBrand();
  const { safeArea } = getFormatByDimensions(width, height);

  const visible = words.filter(
    (w) => frame >= w.startFrame - 20 && frame <= w.endFrame + 10,
  );

  return (
    <div
      style={{
        position: "absolute",
        left: safeArea.left,
        right: safeArea.right,
        bottom: safeArea.bottom,
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: `0 ${brand.spacing.xs}px`,
      }}
    >
      {visible.map((word, i) => {
        const active = frame >= word.startFrame && frame <= word.endFrame;
        const color = active
          ? (speakerColors[word.speaker ?? ""] ?? brand.colors.captionHighlight)
          : brand.colors.foreground;
        return (
          <span
            key={`${word.text}-${word.startFrame}-${i}`}
            style={{
              fontFamily: brand.fonts.body,
              fontWeight: 700,
              fontSize: 44,
              color,
              textShadow: "0 2px 8px rgba(0,0,0,0.6)",
            }}
          >
            {word.text}
          </span>
        );
      })}
    </div>
  );
};
