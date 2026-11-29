import React from "react";
import { AbsoluteFill, Easing, interpolate } from "remotion";

type Props = {
  /** Already shifted so 0 = the whip window's own start (not the scene's). */
  frame: number;
  durationInFrames: number;
  /** "out": the outgoing scene accelerates away. "in": the incoming scene decelerates to rest. */
  kind: "out" | "in";
  axis: "x" | "y";
  sign: 1 | -1;
  children: React.ReactNode;
};

/**
 * A fast directional translate plus a short motion blur. Used as a non-overlapping pair:
 * the outgoing scene's tail whips out along an axis, the incoming scene's head whips in along
 * the same axis, and the cut between them reads as one gesture (see
 * docs/specs/phase2-camera-engine.md §7 for why this works without overlapping sequences).
 */
export const Whip: React.FC<Props> = ({ frame, durationInFrames, kind, axis, sign, children }) => {
  const t = interpolate(frame, [0, durationInFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  // progress: 0 at rest, 1 at full whip, for both kinds — "out" ramps up to 1, "in" ramps down
  // from 1, so the same travel/blur/opacity formulas apply to both.
  const progress =
    kind === "out" ? Easing.in(Easing.cubic)(t) : 1 - Easing.out(Easing.cubic)(t);
  const travel = progress * 120 * sign;
  const blurPx = 18 * progress;
  const opacity = 1 - 0.6 * progress;

  return (
    <AbsoluteFill
      style={{
        transform: axis === "x" ? `translateX(${travel}%)` : `translateY(${travel}%)`,
        filter: blurPx > 0.5 ? `blur(${blurPx}px)` : undefined,
        opacity,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};
