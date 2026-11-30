/** One labelled slice of a round trip. `ms` is the slice's own duration, not a cumulative mark. */
export type LatencySegment = {
  label: string;
  ms: number;
};

export type LaidOutSegment = LatencySegment & {
  /** Left edge as a fraction of the bar, [0, 1]. */
  offset: number;
  /** Width as a fraction of the bar, [0, 1]. */
  width: number;
  /** Centre as a fraction of the bar — where the segment's label sits. */
  centre: number;
};

/** The readout is always the sum of the parts, so the bar and the number cannot disagree.
 *  Negative durations are floored at 0 rather than quietly shortening the trip. */
export const totalMs = (segments: LatencySegment[]): number =>
  segments.reduce((sum, s) => sum + Math.max(0, s.ms), 0);

/**
 * Converts durations to fractional positions along the bar.
 *
 * Widths always sum to 1 for a non-empty, non-zero bar; a bar whose segments are all 0 ms (or
 * which has none) lays out at zero width rather than dividing by zero.
 */
export const layoutSegments = (
  segments: LatencySegment[],
): LaidOutSegment[] => {
  const total = totalMs(segments);
  let acc = 0;
  return segments.map((s) => {
    const ms = Math.max(0, s.ms);
    const offset = total > 0 ? acc / total : 0;
    const width = total > 0 ? ms / total : 0;
    acc += ms;
    return { ...s, ms, offset, width, centre: offset + width / 2 };
  });
};
