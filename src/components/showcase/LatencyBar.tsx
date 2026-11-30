import React from "react";
import {
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { useBrand } from "../brand/BrandContext";
import {
  fontStack,
  panelBorder,
  panelFill,
  rampColor,
  withAlpha,
} from "./showcaseTokens";
import { layoutSegments, totalMs, type LatencySegment } from "./latencySegments";

const SEGMENT_STAGGER = 7;
const SEGMENT_GROW_FRAMES = 18;
const LABEL_DELAY = 8;
const COUNT_UP_FRAMES = 60;

type Props = {
  /** Ordered slices of the round trip. The readout is their sum — there is no total prop to
   *  disagree with them. */
  segments: LatencySegment[];
  /** Frame the panel springs in on; segments then fill left to right. */
  entranceFrame?: number;
  /** Panel width in composition px. */
  width?: number;
  unit?: string;
  /** Prefix on the readout, signalling the number is approximate. */
  approxPrefix?: string;
};

/**
 * The segmented latency bar: a panel holding a counted-up total and a bar whose slices fill in
 * sequence under their labels.
 *
 * Segment widths are fractions of the summed total (see `layoutSegments`), so the bar is a
 * true stacked proportion of the number above it whatever durations the caller passes.
 */
export const LatencyBar: React.FC<Props> = ({
  segments,
  entranceFrame = 0,
  width = 880,
  unit = "ms",
  approxPrefix = "≈",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();

  const laid = layoutSegments(segments);
  const total = totalMs(segments);

  const entrance = spring({
    frame: frame - entranceFrame,
    fps,
    config: { damping: 15, mass: 0.7 },
  });

  // The readout climbs to the summed total rather than jumping, so the number and the bar
  // finish together.
  const counted = Math.round(
    total *
      interpolate(frame, [entranceFrame, entranceFrame + COUNT_UP_FRAMES], [0, 1], {
        easing: Easing.out(Easing.cubic),
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      }),
  );

  const barWidth = width - 80;

  return (
    <div
      style={{
        width,
        boxSizing: "border-box",
        padding: "36px 40px 20px",
        borderRadius: 32,
        background: withAlpha(panelFill(brand), 0.93),
        border: `3px solid ${panelBorder(brand)}`,
        boxShadow: `0 40px 120px ${withAlpha(brand.colors.background, 0.75)}`,
        opacity: interpolate(entrance, [0, 1], [0, 1]),
        transform: `translateY(${(1 - entrance) * 60}px)`,
      }}
    >
      <div
        style={{
          fontFamily: fontStack(brand.fonts.heading),
          fontWeight: 900,
          fontSize: 110,
          lineHeight: 1,
          color: brand.colors.foreground,
          marginBottom: 30,
        }}
      >
        {approxPrefix} {counted} {unit}
      </div>

      <div
        style={{
          position: "relative",
          height: 70,
          borderRadius: 20,
          background: withAlpha(brand.colors.muted, 0.12),
          overflow: "hidden",
        }}
      >
        {laid.map((seg, i) => {
          const grow = interpolate(
            frame,
            [
              entranceFrame + i * SEGMENT_STAGGER,
              entranceFrame + i * SEGMENT_STAGGER + SEGMENT_GROW_FRAMES,
            ],
            [0, 1],
            {
              easing: Easing.out(Easing.cubic),
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            },
          );
          return (
            <div
              key={seg.label}
              style={{
                position: "absolute",
                left: seg.offset * barWidth,
                top: 0,
                bottom: 0,
                width: seg.width * barWidth * grow,
                background: rampColor(brand, i, laid.length),
              }}
            />
          );
        })}
      </div>

      <div style={{ position: "relative", height: 50, marginTop: 12 }}>
        {laid.map((seg, i) => (
          <div
            key={seg.label}
            style={{
              position: "absolute",
              left: seg.centre * barWidth - 80,
              width: 160,
              textAlign: "center",
              fontFamily: fontStack(brand.fonts.body),
              fontSize: 26,
              color: brand.colors.muted,
              opacity: interpolate(
                frame,
                [
                  entranceFrame + i * SEGMENT_STAGGER + LABEL_DELAY,
                  entranceFrame + i * SEGMENT_STAGGER + LABEL_DELAY + 10,
                ],
                [0, 1],
                {
                  easing: Easing.out(Easing.cubic),
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                },
              ),
            }}
          >
            {seg.label}
          </div>
        ))}
      </div>
    </div>
  );
};
