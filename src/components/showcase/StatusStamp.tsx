import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";
import { fontStack, toneColor, withAlpha, type ShowcaseTone } from "./showcaseTokens";
import { stampTransform } from "./showcaseMotion";

/** Authored at this font size; border, radius and padding scale from it. */
const BASE_SIZE = 120;

type Props = {
  /** The headline glyphs — `200`, `404`, `500`. */
  code: string;
  /** Optional trailing word, rendered on the same line: `OK`, `Not Found`. */
  label?: string;
  tone?: ShowcaseTone;
  /** Frame the stamp lands on. Nothing renders before it. */
  entranceFrame?: number;
  /** Resting rotation in degrees. The stamp lands 4deg off this and settles onto it. */
  rotation?: number;
  fontSize?: number;
};

/**
 * The `200 OK` stamp: an outlined, rotated badge that slams in oversized and settles.
 *
 * `spring()` with low damping does the whole thing — scale runs 2.2 -> 1 with a visible
 * overshoot past 1, and the rotation unwinds onto its resting angle over the same spring, so
 * size and angle stay locked together.
 */
export const StatusStamp: React.FC<Props> = ({
  code,
  label,
  tone = "success",
  entranceFrame = 0,
  rotation = -8,
  fontSize = BASE_SIZE,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();

  if (frame < entranceFrame) return null;

  const s = fontSize / BASE_SIZE;
  // Measured: peaks at 1.076 on frame 8 and is at rest by frame 13 — a ~9% overshoot once the
  // 2.2x start scale is mapped through it, and no second bounce. The reference's damping of 8
  // peaks at 1.335, which reads as a wobble rather than a stamp at this scale range.
  const land = spring({
    frame: frame - entranceFrame,
    fps,
    config: { damping: 16, stiffness: 200, mass: 0.8 },
  });
  const color = toneColor(brand, tone);
  const pose = stampTransform(land, rotation);

  return (
    <div
      style={{
        display: "inline-block",
        transform: `scale(${pose.scale}) rotate(${pose.rotation}deg)`,
        opacity: interpolate(land, [0, 0.25], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        }),
      }}
    >
      <span
        style={{
          display: "inline-block",
          padding: `${16 * s}px ${40 * s}px`,
          borderRadius: 26 * s,
          border: `${8 * s}px solid ${color}`,
          // Just enough fill to survive a dark backdrop at thumbnail size, plus the
          // prototype's outer glow.
          background: withAlpha(color, 0.1),
          boxShadow: `0 0 ${50 * s}px ${withAlpha(color, 0.35)}`,
          color,
          fontFamily: fontStack(brand.fonts.heading),
          fontWeight: 900,
          fontSize,
          lineHeight: 1,
          letterSpacing: -2 * s,
          whiteSpace: "nowrap",
        }}
      >
        {code}
        {label ? ` ${label}` : ""}
      </span>
    </div>
  );
};
