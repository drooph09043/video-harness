import { describe, expect, it } from "vitest";
import {
  DELIVERED_CEILING_DBTP,
  PRE_ENCODE_CEILING_DB,
  TRIM_SAFETY_DB,
  dbToLinear,
  trimForCeiling,
} from "./master";

describe("dbToLinear", () => {
  it("converts the alimiter ceiling into the 0.0625..1 linear range the filter takes", () => {
    expect(dbToLinear(0)).toBe(1);
    expect(dbToLinear(PRE_ENCODE_CEILING_DB)).toBeCloseTo(0.7943, 4);
    expect(dbToLinear(-6)).toBeCloseTo(0.5012, 4);
  });

  it("keeps the ceiling inside alimiter's accepted range", () => {
    const linear = dbToLinear(PRE_ENCODE_CEILING_DB);
    expect(linear).toBeGreaterThanOrEqual(0.0625);
    expect(linear).toBeLessThanOrEqual(1);
  });
});

describe("trimForCeiling", () => {
  it("asks for no trim when the delivered file already clears the ceiling", () => {
    // Measured outputs of the Phase 4 chain on the three benchmark episodes.
    for (const peak of [-1.1, -1.4, -1.5]) {
      expect(trimForCeiling(peak)).toBe(0);
    }
    expect(trimForCeiling(DELIVERED_CEILING_DBTP)).toBe(0);
  });

  it("trims the measured excess plus a safety margin when it does not", () => {
    // docs/benchmarks/grammar-pack.md measured how-rag-works at +0.3 dBTP.
    expect(trimForCeiling(0.3)).toBeCloseTo(-(0.3 + 1.0 + TRIM_SAFETY_DB), 6);
    expect(trimForCeiling(-0.5)).toBeCloseTo(-(0.5 + TRIM_SAFETY_DB), 6);
  });

  it("always overshoots downward, so one trim pass lands strictly under the ceiling", () => {
    for (const peak of [0.3, -0.0, -0.5, 2.7]) {
      const trimmed = peak + trimForCeiling(peak);
      expect(trimmed).toBeLessThan(DELIVERED_CEILING_DBTP);
    }
  });

  it("honours an explicit ceiling and safety margin", () => {
    expect(trimForCeiling(0, -2, 0)).toBe(-2);
    expect(trimForCeiling(-3, -2, 0)).toBe(0);
  });
});

describe("mastering constants", () => {
  it("leaves codec headroom: the pre-encode ceiling sits below the delivery ceiling", () => {
    // The whole bug: loudnorm's TP=-1 left zero headroom for the AAC encode, which was measured
    // to overshoot by +0.1 to +2.7 dB. See docs/specs/phase4-qc-gate.md §2.
    expect(PRE_ENCODE_CEILING_DB).toBeLessThan(DELIVERED_CEILING_DBTP);
    expect(DELIVERED_CEILING_DBTP - PRE_ENCODE_CEILING_DB).toBeGreaterThanOrEqual(1.0);
  });
});
