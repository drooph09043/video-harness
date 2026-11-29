import { spring } from "remotion";

/**
 * 0 at rest, rises to ~1 and settles back. Pure function of (frame, beatFrame): the same frame
 * always yields the same value. Two offset springs, no state, no retrigger hack — Remotion's
 * spring() is already per-call, so "retriggering" is just calling it at a different local frame.
 */
export const beatPulse = (frame: number, beatFrame: number, fps: number): number => {
  const local = frame - beatFrame;
  if (local < 0 || local > fps) return 0;
  const rise = spring({ frame: local, fps, config: { damping: 12, mass: 0.4 } });
  const fall = spring({
    frame: local - Math.round(fps * 0.3),
    fps,
    config: { damping: 12, mass: 0.4 },
  });
  return Math.max(0, rise - fall);
};

/** Strongest pulse among several beat frames. */
export const maxPulse = (frame: number, beatFrames: number[], fps: number): number =>
  beatFrames.reduce((max, beatFrame) => Math.max(max, beatPulse(frame, beatFrame, fps)), 0);
