import { describe, expect, it } from "vitest";
import { defaultBrand, type BrandTokens } from "../../../brands/default/tokens";
import {
  insetFill,
  mixHex,
  panelBorder,
  panelFill,
  rampColor,
  toneColor,
  withAlpha,
} from "./showcaseTokens";

/** A brand with nothing in common with the default, for proving a value is derived not baked. */
const otherBrand: BrandTokens = {
  ...defaultBrand,
  name: "other",
  colors: {
    background: "#FFFFFF",
    foreground: "#000000",
    primary: "#FF0000",
    accent: "#00FF00",
    muted: "#808080",
    captionHighlight: "#00FF00",
  },
};

describe("mixHex", () => {
  it("returns each endpoint at t=0 and t=1", () => {
    expect(mixHex("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mixHex("#000000", "#ffffff", 1)).toBe("#ffffff");
  });

  it("blends halfway", () => {
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
  });

  it("clamps t outside [0, 1] rather than overshooting into garbage", () => {
    expect(mixHex("#000000", "#ffffff", -5)).toBe("#000000");
    expect(mixHex("#000000", "#ffffff", 5)).toBe("#ffffff");
  });

  it("accepts shorthand hex and input without a leading #", () => {
    expect(mixHex("#f00", "#00f", 0)).toBe("#ff0000");
    expect(mixHex("ff0000", "#0000ff", 1)).toBe("#0000ff");
  });
});

describe("withAlpha", () => {
  it("appends an 8-bit alpha suffix", () => {
    expect(withAlpha("#4F8CFF", 1)).toBe("#4f8cffff");
    expect(withAlpha("#4F8CFF", 0)).toBe("#4f8cff00");
  });

  it("clamps alpha into [0, 1]", () => {
    expect(withAlpha("#000000", 4)).toBe("#000000ff");
    expect(withAlpha("#000000", -4)).toBe("#00000000");
  });

  it("always produces a parseable 9-character value", () => {
    expect(withAlpha("#abc", 0.5)).toHaveLength(9);
    expect(withAlpha("#abc", 0.5)).toMatch(/^#[0-9a-f]{8}$/);
  });
});

describe("derived surfaces", () => {
  it("lifts the panel off the page background without reaching the foreground", () => {
    expect(panelFill(defaultBrand)).not.toBe(defaultBrand.colors.background);
    expect(panelFill(defaultBrand)).not.toBe(defaultBrand.colors.foreground);
  });

  it("puts the inset below the panel and the border above both, in lightness order", () => {
    const lum = (hex: string) =>
      parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
    expect(lum(insetFill(defaultBrand))).toBeGreaterThan(lum(defaultBrand.colors.background));
    expect(lum(panelFill(defaultBrand))).toBeGreaterThan(lum(insetFill(defaultBrand)));
    expect(lum(panelBorder(defaultBrand))).toBeGreaterThan(lum(panelFill(defaultBrand)));
  });

  it("moves every derived surface when the brand changes — nothing is baked in", () => {
    expect(panelFill(otherBrand)).not.toBe(panelFill(defaultBrand));
    expect(panelBorder(otherBrand)).not.toBe(panelBorder(defaultBrand));
    expect(insetFill(otherBrand)).not.toBe(insetFill(defaultBrand));
  });
});

describe("toneColor", () => {
  it("maps both tones onto real brand tokens, never a literal", () => {
    expect(toneColor(defaultBrand, "success")).toBe(defaultBrand.colors.accent);
    expect(toneColor(defaultBrand, "danger")).toBe(defaultBrand.colors.primary);
    expect(toneColor(otherBrand, "success")).toBe(otherBrand.colors.accent);
  });

  it("keeps the two tones distinguishable", () => {
    expect(toneColor(defaultBrand, "success")).not.toBe(toneColor(defaultBrand, "danger"));
  });
});

describe("rampColor", () => {
  it("anchors the ends of the ramp on muted and accent", () => {
    expect(rampColor(defaultBrand, 0, 4).toLowerCase()).toBe(
      defaultBrand.colors.muted.toLowerCase(),
    );
    expect(rampColor(defaultBrand, 3, 4).toLowerCase()).toBe(
      defaultBrand.colors.accent.toLowerCase(),
    );
  });

  it("passes through primary at the ramp's midpoint", () => {
    expect(rampColor(defaultBrand, 1, 3).toLowerCase()).toBe(
      defaultBrand.colors.primary.toLowerCase(),
    );
  });

  it("gives a distinct colour to every segment of a four-segment bar", () => {
    const colors = [0, 1, 2, 3].map((i) => rampColor(defaultBrand, i, 4));
    expect(new Set(colors).size).toBe(4);
  });

  it("keeps the middle segments chromatic rather than blending through grey", () => {
    // primary and accent are near-complementary, so a naive blend between them greys out the
    // middle of the ramp — exactly where the largest segment usually sits. Chroma (the spread
    // between a colour's channels) is what that mistake destroys, so assert on it: every
    // middle segment keeps at least half of primary's chroma. A primary->accent blend ramp
    // drops to roughly a third and fails here.
    const chroma = (hex: string) => {
      const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      return Math.max(...ch) - Math.min(...ch);
    };
    const primaryChroma = chroma(defaultBrand.colors.primary);
    for (const i of [1, 2]) {
      expect(chroma(rampColor(defaultBrand, i, 4))).toBeGreaterThan(primaryChroma / 2);
    }
  });

  it("brightens the middle run so adjacent segments stay separable", () => {
    const lum = (hex: string) =>
      [1, 3, 5].reduce((sum, i) => sum + parseInt(hex.slice(i, i + 2), 16), 0);
    expect(lum(rampColor(defaultBrand, 2, 4))).toBeGreaterThan(
      lum(rampColor(defaultBrand, 1, 4)),
    );
  });

  it("does not divide by zero for a one-segment bar", () => {
    expect(rampColor(defaultBrand, 0, 1).toLowerCase()).toBe(
      defaultBrand.colors.accent.toLowerCase(),
    );
  });
});
