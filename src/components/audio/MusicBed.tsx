import React from "react";
import { Audio, interpolate, staticFile } from "remotion";

type DuckRange = { startFrame: number; endFrame: number };

type Props = {
  /** Path relative to the project root (passed to staticFile()). */
  src: string;
  baseVolume?: number;
  duckedVolume?: number;
  /** Frame ranges where voice is active — music ducks under the voice during these. */
  duckRanges?: DuckRange[];
  /** Fade frames in/out of each duck. */
  duckTransition?: number;
};

/** Background music with automatic ducking under narration/dialogue. */
export const MusicBed: React.FC<Props> = ({
  src,
  baseVolume = 0.3,
  duckedVolume = 0.08,
  duckRanges = [],
  duckTransition = 10,
}) => {
  const volume = (frame: number) => {
    for (const range of duckRanges) {
      if (
        frame >= range.startFrame - duckTransition &&
        frame <= range.endFrame + duckTransition
      ) {
        return interpolate(
          frame,
          [
            range.startFrame - duckTransition,
            range.startFrame,
            range.endFrame,
            range.endFrame + duckTransition,
          ],
          [baseVolume, duckedVolume, duckedVolume, baseVolume],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
        );
      }
    }
    return baseVolume;
  };

  return <Audio src={staticFile(src)} volume={volume} />;
};
