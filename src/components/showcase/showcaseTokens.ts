import type { BrandTokens } from "../../../brands/default/tokens";

/**
 * Colour derivations shared by the showcase components.
 *
 * The reference prototype (`demo_pkg/src/demo/DemoReel.tsx`) hardcodes four extra colours on
 * top of the brand kit — `success`, `danger`, `panel` and `edge`. This module reconstructs
 * them from the tokens that actually exist, so a brand swap moves every showcase surface.
 * See `toneColor` for the one derivation the kit cannot express honestly.
 */

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** `#rgb` / `#rrggbb` (with or without `#`) -> 0-255 triple. Unparseable input reads as black. */
const parseHex = (hex: string): [number, number, number] => {
  const raw = hex.replace("#", "");
  const full =
    raw.length === 3
      ? `${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`
      : raw.slice(0, 6).padEnd(6, "0");
  const channel = (i: number) => {
    const v = parseInt(full.slice(i, i + 2), 16);
    return Number.isNaN(v) ? 0 : v;
  };
  return [channel(0), channel(2), channel(4)];
};

const toPair = (v: number): string =>
  Math.round(clamp01(v / 255) * 255)
    .toString(16)
    .padStart(2, "0");

/** Appends an 8-bit alpha suffix — the same `#rrggbbaa` trick ParallaxField uses. */
export const withAlpha = (hex: string, alpha01: number): string => {
  const [r, g, b] = parseHex(hex);
  const a = Math.round(clamp01(alpha01) * 255)
    .toString(16)
    .padStart(2, "0");
  return `#${toPair(r)}${toPair(g)}${toPair(b)}${a}`;
};

/** Linear channel blend. `t=0` is `a`, `t=1` is `b`; out-of-range `t` clamps. */
export const mixHex = (a: string, b: string, t: number): string => {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  const k = clamp01(t);
  return `#${toPair(ar + (br - ar) * k)}${toPair(ag + (bg - ag) * k)}${toPair(
    ab + (bb - ab) * k,
  )}`;
};

/** The prototype's `panel` fill: the page background lifted just off true background so a card
 *  reads as a surface rather than a hole, even at score.py's 32x18 thumbnail. */
export const panelFill = (brand: BrandTokens): string =>
  mixHex(brand.colors.background, brand.colors.foreground, 0.07);

/** The prototype's `edge` stroke: background carried a third of the way to `muted`. */
export const panelBorder = (brand: BrandTokens): string =>
  mixHex(brand.colors.background, brand.colors.muted, 0.32);

/** A fill that sits *below* the panel — the phone's screen against its bezel. */
export const insetFill = (brand: BrandTokens): string =>
  mixHex(brand.colors.background, brand.colors.foreground, 0.02);

/**
 * The brand's family with a generic fallback behind it.
 *
 * `brands/default/fonts/` is empty and nothing in the harness loads a face, so a bare
 * `fontFamily: brand.fonts.heading` resolves to the renderer's serif default. The token still
 * wins wherever the face is actually installed; this only decides what happens when it is not.
 */
export const fontStack = (family: string): string => `${family}, sans-serif`;

export type ShowcaseTone = "success" | "danger";

/**
 * Semantic tone -> brand token.
 *
 * The kit has exactly two chromatic tokens, `primary` (blue) and `accent` (amber), and no
 * green or red. `success` takes `accent` because the harness already treats accent as the
 * "response came back" colour (see FlowStage's `edge.kind === "response"`), which is the same
 * beat the reference paints green. `danger` falls back to `primary` — it is the only other
 * chromatic token, and inventing or hardcoding a red here would break the brand rule. A real
 * brand kit should add `success`/`danger` tokens; this mapping is the honest stand-in until
 * one does.
 */
export const toneColor = (brand: BrandTokens, tone: ShowcaseTone): string =>
  tone === "success" ? brand.colors.accent : brand.colors.primary;

/**
 * Colour for segment `i` of `count` on a segmented bar.
 *
 * The reference gives each segment an unrelated hue, which a two-chromatic-token kit cannot
 * do. Blending between them is not the answer either: `primary` (blue) and `accent` (amber)
 * are near-complementary, so their midpoint is grey — a blend ramp makes the middle segments
 * duller than the ends, which is exactly backwards when the middle segment is usually the
 * largest. Instead the ends take the two chromatic tokens and the middle run steps through
 * `primary` by lightness, which stays distinguishable and monotonic.
 */
export const rampColor = (
  brand: BrandTokens,
  i: number,
  count: number,
): string => {
  if (count <= 1 || i >= count - 1) return brand.colors.accent;
  if (i === 0) return brand.colors.muted;
  const middles = count - 2;
  const k = middles <= 1 ? 1 : (i - 1) / (middles - 1);
  return mixHex(
    mixHex(brand.colors.primary, brand.colors.background, 0.4),
    brand.colors.primary,
    clamp01(k),
  );
};
