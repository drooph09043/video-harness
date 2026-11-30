import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";
import { getFormatByDimensions, getSafeContentBox } from "../../formats";
import { COUNT_RAMP_FRAMES, countStateAt, formatCount, type CountKey } from "./count";

type Props = {
  /** Resolved `count` beats, in any order. */
  keys: CountKey[];
};

/**
 * The `count` beat's renderer: one very large number that rolls to its authored destination.
 *
 * It is a frame-level overlay rather than a visual mode, which is why SceneVisual renders it
 * inside `withCamera` for every mode that goes through the camera rig instead of in one mode's
 * case. A number counting up is a device a chart scene, a terminal scene and a title card all
 * want, and it composes with whatever is underneath.
 *
 * It is also deliberately *big*. 150px+ digits spanning the safe width are the one text device
 * that survives score.py's 32x18 thumbnail: the glyphs change shape across a large fraction of
 * the frame every frame of the ramp, where a typed monospace line changes a few hundred pixels.
 * The progress rail under it is the same argument in a cheaper form.
 */
export const CountPlate: React.FC<Props> = ({ keys }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const brand = useBrand();
  const format = getFormatByDimensions(width, height);
  const box = getSafeContentBox(format.id);
  const { safeArea } = format;

  const state = countStateAt(frame, keys);
  if (!state) return null;

  const text = formatCount(state.value, state.target);
  // Shrinks only when the reading is long enough to need it, so "200 ms" and "1,000 req/s" both
  // fill the safe width rather than one of them overflowing it.
  const fontSize = Math.min(168, Math.floor((box.width * 1.72) / Math.max(text.length, 1)));

  const active = [...keys].sort((a, b) => a.frame - b.frame).filter((k) => k.frame <= frame);
  const rampStart = active[active.length - 1].frame;
  const rail = interpolate(frame, [rampStart, rampStart + COUNT_RAMP_FRAMES], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        alignItems: "center",
        justifyContent: "flex-start",
        paddingTop: safeArea.top + 96,
        paddingLeft: safeArea.left,
        paddingRight: safeArea.right,
        opacity: state.opacity,
      }}
    >
      <div style={{ width: box.width, textAlign: "center" }}>
        <div
          style={{
            fontFamily: brand.fonts.heading,
            fontWeight: 900,
            fontSize,
            lineHeight: 1.05,
            letterSpacing: -4,
            color: brand.colors.accent,
            textShadow: `0 0 54px ${brand.colors.accent}66, 0 14px 40px ${brand.colors.background}`,
            whiteSpace: "nowrap",
          }}
        >
          {text}
        </div>
        <div
          style={{
            marginTop: brand.spacing.sm,
            height: 10,
            borderRadius: 5,
            backgroundColor: `${brand.colors.muted}3D`,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${rail * 100}%`,
              borderRadius: 5,
              backgroundColor: brand.colors.accent,
            }}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};
