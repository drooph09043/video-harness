import React from "react";
import {
  AbsoluteFill,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { useBrand } from "../brand/BrandContext";

type DataPoint = { label: string; value: number };

type Props = {
  chartType: "bar" | "line" | "counter";
  data: DataPoint[];
  annotations?: string[];
  /** Frame at which the reveal animation completes. */
  revealDuration?: number;
};

const CHART_WIDTH = 760;
const CHART_HEIGHT = 420;

export const AnimatedChart: React.FC<Props> = ({
  chartType,
  data,
  annotations = [],
  revealDuration = 45,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();

  const progress = interpolate(frame, [0, revealDuration], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const maxValue = Math.max(...data.map((d) => d.value), 1);

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: brand.spacing.sm,
        }}
      >
        {chartType === "counter" ? (
          <div
            style={{
              fontFamily: brand.fonts.heading,
              fontWeight: 700,
              fontSize: 140,
              color: brand.colors.primary,
            }}
          >
            {Math.round((data[0]?.value ?? 0) * progress).toLocaleString()}
          </div>
        ) : chartType === "bar" ? (
          <svg width={CHART_WIDTH} height={CHART_HEIGHT}>
            {data.map((d, i) => {
              const barWidth = CHART_WIDTH / data.length - brand.spacing.sm;
              const barHeight =
                (d.value / maxValue) * (CHART_HEIGHT - 60) * progress;
              const x = i * (barWidth + brand.spacing.sm);
              return (
                <g key={d.label}>
                  <rect
                    x={x}
                    y={CHART_HEIGHT - 40 - barHeight}
                    width={barWidth}
                    height={barHeight}
                    fill={brand.colors.primary}
                  />
                  <text
                    x={x + barWidth / 2}
                    y={CHART_HEIGHT - 14}
                    textAnchor="middle"
                    fill={brand.colors.foreground}
                    fontFamily={brand.fonts.body}
                    fontSize={20}
                  >
                    {d.label}
                  </text>
                </g>
              );
            })}
          </svg>
        ) : (
          <svg width={CHART_WIDTH} height={CHART_HEIGHT}>
            <polyline
              points={data
                .map((d, i) => {
                  const x = (i / Math.max(data.length - 1, 1)) * CHART_WIDTH;
                  const y =
                    CHART_HEIGHT -
                    40 -
                    (d.value / maxValue) * (CHART_HEIGHT - 60);
                  return `${x},${y}`;
                })
                .join(" ")}
              fill="none"
              stroke={brand.colors.primary}
              strokeWidth={6}
              strokeDasharray={`${progress * 2000} 2000`}
            />
            {data.map((d, i) => {
              const x = (i / Math.max(data.length - 1, 1)) * CHART_WIDTH;
              return (
                <text
                  key={d.label}
                  x={x}
                  y={CHART_HEIGHT - 14}
                  textAnchor="middle"
                  fill={brand.colors.foreground}
                  fontFamily={brand.fonts.body}
                  fontSize={20}
                >
                  {d.label}
                </text>
              );
            })}
          </svg>
        )}
        {annotations.map((note, i) => (
          <div
            key={note}
            style={{
              fontFamily: brand.fonts.body,
              fontSize: 22,
              color: brand.colors.muted,
              opacity: interpolate(
                frame - fps * i * 0.3,
                [revealDuration, revealDuration + 15],
                [0, 1],
                {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                },
              ),
            }}
          >
            {note}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
