import { describe, expect, it } from "vitest";
import { layoutSegments, totalMs, type LatencySegment } from "./latencySegments";

const trip: LatencySegment[] = [
  { label: "DNS", ms: 20 },
  { label: "Connect", ms: 30 },
  { label: "Server", ms: 100 },
  { label: "Back", ms: 50 },
];

describe("totalMs", () => {
  it("sums the segments — the readout can never disagree with the bar", () => {
    expect(totalMs(trip)).toBe(200);
  });

  it("is 0 for no segments", () => {
    expect(totalMs([])).toBe(0);
  });

  it("floors negative durations at 0 rather than shortening the trip", () => {
    expect(totalMs([{ label: "a", ms: 100 }, { label: "b", ms: -40 }])).toBe(100);
  });
});

describe("layoutSegments", () => {
  it("gives widths that sum to exactly the whole bar", () => {
    const sum = layoutSegments(trip).reduce((acc, s) => acc + s.width, 0);
    expect(sum).toBeCloseTo(1, 10);
  });

  it("makes each width the segment's share of the total", () => {
    const laid = layoutSegments(trip);
    expect(laid[0].width).toBeCloseTo(20 / 200, 10);
    expect(laid[2].width).toBeCloseTo(100 / 200, 10);
  });

  it("starts at 0 and butts each segment against the previous one", () => {
    const laid = layoutSegments(trip);
    expect(laid[0].offset).toBe(0);
    for (let i = 1; i < laid.length; i++) {
      expect(laid[i].offset).toBeCloseTo(laid[i - 1].offset + laid[i - 1].width, 10);
    }
  });

  it("ends with the last segment flush against the right edge", () => {
    const laid = layoutSegments(trip);
    const last = laid[laid.length - 1];
    expect(last.offset + last.width).toBeCloseTo(1, 10);
  });

  it("centres each label in the middle of its own segment", () => {
    const laid = layoutSegments(trip);
    laid.forEach((s) => expect(s.centre).toBeCloseTo(s.offset + s.width / 2, 10));
  });

  it("gives a single segment the whole bar", () => {
    const [only] = layoutSegments([{ label: "all", ms: 7 }]);
    expect(only.offset).toBe(0);
    expect(only.width).toBe(1);
  });

  it("lays out an empty bar without dividing by zero", () => {
    expect(layoutSegments([])).toEqual([]);
    const zeroed = layoutSegments([{ label: "a", ms: 0 }, { label: "b", ms: 0 }]);
    zeroed.forEach((s) => {
      expect(s.width).toBe(0);
      expect(s.offset).toBe(0);
      expect(Number.isNaN(s.centre)).toBe(false);
    });
  });

  it("normalises a negative duration to 0 width and does not shift later offsets by it", () => {
    const laid = layoutSegments([
      { label: "a", ms: 50 },
      { label: "b", ms: -10 },
      { label: "c", ms: 50 },
    ]);
    expect(laid[1].width).toBe(0);
    expect(laid[1].ms).toBe(0);
    expect(laid[2].offset).toBeCloseTo(0.5, 10);
  });
});
