import { Easing, interpolate } from "remotion";
import type { CountTarget } from "../../schema/beats";

export type { CountTarget };

/** One `count` beat, resolved: at `frame`, start counting to `target`. */
export type CountKey = { frame: number; target: CountTarget };

/** How long one count takes. Long enough that the digits are legible as they roll, short
 *  enough that the number has settled well before the narration moves on. */
export const COUNT_RAMP_FRAMES = 40;
/** The plate fades up over this many frames from its first key, so it never pops. */
export const COUNT_FADE_FRAMES = 10;

export type CountState = {
  /** The value to show at this frame, somewhere between the previous key and the active one. */
  value: number;
  /** The active key's target — prefix/suffix/precision all come from it, so a later beat can
   *  change the unit as well as the number. */
  target: CountTarget;
  opacity: number;
};

/**
 * The counter's whole state at a frame — a pure function of (frame, keys), no refs and no
 * timers, which is what makes a count beat scrub correctly in the Studio and render
 * identically on every worker.
 *
 * Counting starts from the *previous* key's value rather than from zero, so "0 ms -> 200 ms
 * -> 500 ms" reads as one instrument rather than three resets.
 */
export const countStateAt = (frame: number, keys: CountKey[]): CountState | null => {
  if (keys.length === 0) return null;
  const sorted = [...keys].sort((a, b) => a.frame - b.frame);
  if (frame < sorted[0].frame) return null;

  let activeIndex = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].frame <= frame) activeIndex = i;
  }
  const active = sorted[activeIndex];
  const from = activeIndex === 0 ? 0 : sorted[activeIndex - 1].target.value;

  const value = interpolate(
    frame,
    [active.frame, active.frame + COUNT_RAMP_FRAMES],
    [from, active.target.value],
    {
      easing: Easing.out(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );

  const opacity = interpolate(
    frame,
    [sorted[0].frame, sorted[0].frame + COUNT_FADE_FRAMES],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  return { value, target: active.target, opacity };
};

/** Renders a mid-count value in the author's own notation — same precision, same grouping,
 *  same prefix and suffix as the authored destination reading. */
export const formatCount = (value: number, target: CountTarget): string => {
  const fixed = value.toFixed(target.decimals);
  const [whole, fraction] = fixed.split(".");
  const sign = whole.startsWith("-") ? "-" : "";
  const digits = sign ? whole.slice(1) : whole;
  const grouped = target.grouped ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : digits;
  const body = fraction ? `${sign}${grouped}.${fraction}` : `${sign}${grouped}`;
  return `${target.prefix}${body}${target.suffix}`;
};
