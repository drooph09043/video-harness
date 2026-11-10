import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import type { Transition } from "../../schema/scene";
import { ShapeWipe } from "./ShapeWipe";

type Props = {
  type: Transition;
  /** How long the transition effect itself runs, in frames. */
  durationInFrames?: number;
  children: React.ReactNode;
};

/** Wraps a scene's content and applies its declared transitionIn/transitionOut effect. */
export const SceneTransition: React.FC<Props> = ({
  type,
  durationInFrames = 15,
  children,
}) => {
  const frame = useCurrentFrame();

  if (type === "cut") {
    return <AbsoluteFill>{children}</AbsoluteFill>;
  }

  if (type === "wipe") {
    const done = frame >= durationInFrames;
    return (
      <AbsoluteFill>
        {children}
        {done ? null : <ShapeWipe durationInFrames={durationInFrames} />}
      </AbsoluteFill>
    );
  }

  const progress = interpolate(frame, [0, durationInFrames], [0, 1], {
    easing: Easing.inOut(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  if (type === "fade") {
    return (
      <AbsoluteFill style={{ opacity: progress }}>{children}</AbsoluteFill>
    );
  }

  if (type === "slide") {
    const translateX = interpolate(progress, [0, 1], [100, 0]);
    return (
      <AbsoluteFill style={{ transform: `translateX(${translateX}%)` }}>
        {children}
      </AbsoluteFill>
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
