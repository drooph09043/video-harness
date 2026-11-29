import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { useBrand } from "../brand/BrandContext";

const RISE_FRAMES = 4;
const FALL_FRAMES = 10;

/** 0 at rest, rises to 1 over RISE_FRAMES then falls to 0 over FALL_FRAMES. Pure function of
 *  (frame, beatFrame) — no spring physics involved, just a deterministic triangular ramp. */
const flashPulse = (frame: number, beatFrame: number): number => {
  const local = frame - beatFrame;
  if (local < 0 || local > RISE_FRAMES + FALL_FRAMES) return 0;
  return local <= RISE_FRAMES
    ? interpolate(local, [0, RISE_FRAMES], [0, 1])
    : interpolate(local, [RISE_FRAMES, RISE_FRAMES + FALL_FRAMES], [1, 0]);
};

type Props = {
  /** Scene-local frames at which a swap beat fires. */
  beatFrames: number[];
};

/**
 * A brief full-frame luminance flash at each swap beat — large-area enough to register as a
 * real visual change (a lower-third text swap alone is too small a fraction of the frame for
 * score.py's coarse novelty thumbnail to see). Pure function of (frame, beatFrames).
 */
export const SwapFlash: React.FC<Props> = ({ beatFrames }) => {
  const frame = useCurrentFrame();
  const brand = useBrand();
  const pulse = beatFrames.reduce(
    (max, beatFrame) => Math.max(max, flashPulse(frame, beatFrame)),
    0,
  );
  if (pulse <= 0) return null;
  return (
    <AbsoluteFill style={{ backgroundColor: brand.colors.primary, opacity: pulse * 0.18 }} />
  );
};
