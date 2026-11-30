import { describe, expect, it } from "vitest";
import { parseCountTarget, type CountTarget } from "../../schema/beats";
import { COUNT_RAMP_FRAMES, countStateAt, formatCount, type CountKey } from "./count";

const target = (text: string): CountTarget => {
  const parsed = parseCountTarget(text);
  if (!parsed) throw new Error(`unparseable count target in test fixture: "${text}"`);
  return parsed;
};

const keyAt = (frame: number, text: string): CountKey => ({ frame, target: target(text) });

describe("parseCountTarget", () => {
  it("splits a plain unit reading into prefix/value/suffix", () => {
    expect(parseCountTarget("200 ms")).toEqual({
      prefix: "",
      value: 200,
      suffix: " ms",
      decimals: 0,
      grouped: false,
    });
  });

  it("keeps a leading symbol as the prefix", () => {
    expect(parseCountTarget("≈ 42")).toMatchObject({ prefix: "≈ ", value: 42, suffix: "" });
  });

  it("remembers the authored precision", () => {
    expect(parseCountTarget("99.90%")).toMatchObject({ value: 99.9, decimals: 2, suffix: "%" });
  });

  it("remembers thousands grouping and parses through it", () => {
    expect(parseCountTarget("1,000 req/s")).toMatchObject({
      value: 1000,
      grouped: true,
      suffix: " req/s",
    });
  });

  it("parses a negative value", () => {
    expect(parseCountTarget("-40 ms")).toMatchObject({ value: -40 });
  });

  it("returns null when there is no number at all", () => {
    expect(parseCountTarget("fast")).toBeNull();
    expect(parseCountTarget("")).toBeNull();
  });
});

describe("formatCount", () => {
  it("renders prefix and suffix verbatim around the value", () => {
    expect(formatCount(200, target("200 ms"))).toBe("200 ms");
  });

  it("holds the authored precision mid-count", () => {
    expect(formatCount(12.345, target("99.90%"))).toBe("12.35%");
  });

  it("re-applies thousands grouping when the author used it", () => {
    expect(formatCount(1234, target("1,000 req/s"))).toBe("1,234 req/s");
  });

  it("does not group when the author did not", () => {
    expect(formatCount(1234, target("2000 ms"))).toBe("1234 ms");
  });
});

describe("countStateAt", () => {
  const keys = [keyAt(30, "200 ms")];

  it("is null before the first key — a count beat is what puts the number on screen", () => {
    expect(countStateAt(29, keys)).toBeNull();
  });

  it("starts from zero at its own key frame", () => {
    expect(countStateAt(30, keys)!.value).toBe(0);
  });

  it("reaches the authored value by the end of the ramp", () => {
    expect(countStateAt(30 + COUNT_RAMP_FRAMES, keys)!.value).toBeCloseTo(200, 6);
  });

  it("holds the authored value after the ramp", () => {
    expect(countStateAt(30 + COUNT_RAMP_FRAMES + 400, keys)!.value).toBeCloseTo(200, 6);
  });

  it("is monotonic across the ramp", () => {
    let previous = -Infinity;
    for (let f = 30; f <= 30 + COUNT_RAMP_FRAMES; f++) {
      const value = countStateAt(f, keys)!.value;
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });

  it("counts from the previous key's value, not from zero", () => {
    const two = [keyAt(30, "200 ms"), keyAt(120, "500 ms")];
    expect(countStateAt(120, two)!.value).toBeCloseTo(200, 6);
    expect(countStateAt(120 + COUNT_RAMP_FRAMES, two)!.value).toBeCloseTo(500, 6);
  });

  it("counts down when the next key is lower", () => {
    const two = [keyAt(30, "200 ms"), keyAt(120, "40 ms")];
    expect(countStateAt(120 + COUNT_RAMP_FRAMES, two)!.value).toBeCloseTo(40, 6);
    expect(countStateAt(140, two)!.value).toBeLessThan(200);
  });

  it("carries the active key's target so units can change mid-scene", () => {
    const two = [keyAt(30, "200 ms"), keyAt(120, "4 hops")];
    expect(countStateAt(200, two)!.target.suffix).toBe(" hops");
  });

  it("sorts keys by frame rather than trusting authoring order", () => {
    const two = [keyAt(120, "500 ms"), keyAt(30, "200 ms")];
    expect(countStateAt(30 + COUNT_RAMP_FRAMES, two)!.value).toBeCloseTo(200, 6);
  });

  it("fades in rather than popping", () => {
    expect(countStateAt(30, keys)!.opacity).toBe(0);
    expect(countStateAt(60, keys)!.opacity).toBe(1);
  });

  it("is null with no keys at all", () => {
    expect(countStateAt(100, [])).toBeNull();
  });
});
