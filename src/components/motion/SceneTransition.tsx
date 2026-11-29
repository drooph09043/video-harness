import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import type { Transition } from "../../schema/scene";
import { ShapeWipe } from "./ShapeWipe";
import { Whip } from "./Whip";

type Kind = "in" | "out";

const renderEffect = (
  type: Transition,
  localFrame: number,
  durationInFrames: number,
  kind: Kind,
  whipAxis: "x" | "y",
  whipSign: 1 | -1,
  children: React.ReactNode,
): React.ReactNode => {
  if (type === "cut" || durationInFrames <= 0) return children;

  if (type === "whip") {
    return (
      <Whip
        frame={localFrame}
        durationInFrames={durationInFrames}
        kind={kind}
        axis={whipAxis}
        sign={whipSign}
      >
        {children}
      </Whip>
    );
  }

  if (type === "wipe") {
    const active = localFrame >= 0 && localFrame < durationInFrames;
    return (
      <>
        {children}
        {active && <ShapeWipe durationInFrames={durationInFrames} />}
      </>
    );
  }

  const raw = interpolate(localFrame, [0, durationInFrames], [0, 1], {
    easing: Easing.inOut(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  // "in" runs 0 -> 1 as the effect completes; "out" runs the same shape but inverted, so the
  // same formulas read as "arriving" for `in` and "leaving" for `out`.
  const progress = kind === "in" ? raw : 1 - raw;

  if (type === "fade") {
    return <AbsoluteFill style={{ opacity: progress }}>{children}</AbsoluteFill>;
  }

  if (type === "slide") {
    const translateX = interpolate(progress, [0, 1], [100, 0]) * (kind === "in" ? 1 : -1);
    return (
      <AbsoluteFill style={{ transform: `translateX(${translateX}%)` }}>{children}</AbsoluteFill>
    );
  }

  // zoom
  const scale = interpolate(progress, [0, 1], [1.15, 1]);
  return (
    <AbsoluteFill style={{ opacity: progress, transform: `scale(${scale})` }}>
      {children}
    </AbsoluteFill>
  );
};

type Props = {
  /** transitionIn. */
  type: Transition;
  /** transitionOut. Defaults to "cut" (no-op), matching the schema's own default. */
  outType?: Transition;
  /** How long the transition-in effect itself runs, in frames. */
  durationInFrames?: number;
  /** How long the transition-out effect runs, in frames. Clamped to at most a third of the
   *  scene's own duration, so a short hook scene never spends most of itself transitioning. */
  outDurationInFrames?: number;
  /** The scene's own duration — required to place the out-effect's tail window and to clamp
   *  outDurationInFrames. */
  sceneDurationInFrames: number;
  /** Axis/sign for the transitionIn whip — this scene's boundary with the *previous* scene,
   *  coordinated by Episode.tsx so the previous scene's whip-out agrees with this whip-in. */
  inWhipAxis?: "x" | "y";
  inWhipSign?: 1 | -1;
  /** Axis/sign for the transitionOut whip — this scene's boundary with the *next* scene. */
  outWhipAxis?: "x" | "y";
  outWhipSign?: 1 | -1;
  children: React.ReactNode;
};

/** Wraps a scene's content and applies its declared transitionIn/transitionOut effects. The two
 *  never overlap in time for any scene longer than 27 frames (outDurationInFrames is clamped to
 *  sceneDurationInFrames / 3), so they compose by simple nesting rather than blending. */
export const SceneTransition: React.FC<Props> = ({
  type,
  outType = "cut",
  durationInFrames = 15,
  outDurationInFrames = 12,
  sceneDurationInFrames,
  inWhipAxis = "x",
  inWhipSign = 1,
  outWhipAxis = "x",
  outWhipSign = 1,
  children,
}) => {
  const frame = useCurrentFrame();
  const clampedOutDuration = Math.max(
    0,
    Math.min(outDurationInFrames, Math.floor(sceneDurationInFrames / 3)),
  );

  const withIn = renderEffect(type, frame, durationInFrames, "in", inWhipAxis, inWhipSign, children);
  const outLocalFrame = frame - (sceneDurationInFrames - clampedOutDuration);
  const withOut = renderEffect(
    outType,
    outLocalFrame,
    clampedOutDuration,
    "out",
    outWhipAxis,
    outWhipSign,
    withIn,
  );

  return <AbsoluteFill>{withOut}</AbsoluteFill>;
};
