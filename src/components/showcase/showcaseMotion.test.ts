import { describe, expect, it } from "vitest";
import { spring } from "remotion";
import {
  PRESS_MIN_SCALE,
  STAMP_START_SCALE,
  pressScale,
  stampTransform,
} from "./showcaseMotion";

const fps = 30;

describe("stampTransform", () => {
  it("starts oversized and 4deg off its resting angle", () => {
    const pose = stampTransform(0, -8);
    expect(pose.scale).toBe(STAMP_START_SCALE);
    expect(pose.rotation).toBe(-4);
  });

  it("lands at exactly 1x on the resting angle", () => {
    const pose = stampTransform(1, -8);
    expect(pose.scale).toBe(1);
    expect(pose.rotation).toBe(-8);
  });

  it("carries the spring's overshoot through to a sub-1 scale past the resting angle", () => {
    const pose = stampTransform(1.12, -8);
    expect(pose.scale).toBeLessThan(1);
    expect(pose.rotation).toBeLessThan(-8);
  });

  it("shrinks monotonically as the spring advances", () => {
    expect(stampTransform(0.25, 0).scale).toBeGreaterThan(stampTransform(0.75, 0).scale);
  });
});

describe("pressScale", () => {
  it("is fully squashed at the instant of the tap and rests at 1", () => {
    expect(pressScale(0)).toBe(PRESS_MIN_SCALE);
    expect(pressScale(1)).toBe(1);
  });

  it("springs back proud of its resting size on the overshoot", () => {
    expect(pressScale(1.15)).toBeGreaterThan(1);
  });
});

// The components read these springs every frame; these pin the timing the visual design
// depends on, so a config tweak that breaks the beat fails here rather than in a render.
describe("spring timing boundaries", () => {
  const stamp = (frame: number) =>
    spring({ frame, fps, config: { damping: 16, stiffness: 200, mass: 0.8 } });
  const press = (frame: number) =>
    spring({ frame, fps, config: { damping: 10, stiffness: 300, mass: 0.5 } });

  const peakOf = (f: (frame: number) => number) => {
    const vals = Array.from({ length: 60 }, (_, i) => f(i));
    const peak = Math.max(...vals);
    return { peak, at: vals.indexOf(peak) };
  };

  it("holds every spring at 0 before its own frame", () => {
    expect(stamp(0)).toBe(0);
    expect(stamp(-5)).toBe(0);
    expect(press(0)).toBe(0);
  });

  it("lands the stamp within half a second", () => {
    expect(Math.abs(stamp(fps / 2) - 1)).toBeLessThan(0.01);
  });

  it("overshoots the stamp past rest — but slightly, not into a wobble", () => {
    const { peak } = peakOf(stamp);
    expect(peak).toBeGreaterThan(1);
    // Mapped through the 2.2x start scale this is a ~9% dip under final size. The reference's
    // damping of 8 peaks at 1.335, which would dip ~40% and read as a bounce.
    expect(peak).toBeLessThan(1.1);
  });

  it("does not bounce a second time after the stamp settles", () => {
    const { at } = peakOf(stamp);
    const after = Array.from({ length: 40 }, (_, i) => stamp(at + i));
    expect(Math.min(...after)).toBeGreaterThan(0.99);
  });

  it("settles the stamp back onto rest", () => {
    expect(stamp(90)).toBeCloseTo(1, 2);
  });

  it("snaps the press back faster than the stamp lands", () => {
    expect(peakOf(press).at).toBeLessThan(peakOf(stamp).at);
  });
});
