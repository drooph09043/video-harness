import React from "react";
import {
  Easing,
  Img,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { useBrand } from "../brand/BrandContext";
import { fontStack, insetFill, panelBorder, withAlpha } from "./showcaseTokens";
import {
  resolveCardState,
  tapFrame,
  type ProductCardState,
  type ProductCardStateFrames,
} from "./productCardState";
import { pressScale } from "./showcaseMotion";

/** Every internal measurement is authored against this bezel width and scaled from it, so the
 *  card keeps its proportions at any `width`. */
const BASE_WIDTH = 300;
const ASPECT = 1.8;
const RIPPLE_FRAMES = 18;

type Props = {
  name: string;
  /** Pre-formatted, including the currency symbol — formatting is the caller's locale problem. */
  price: string;
  /** Optional product shot. Falls back to a brand-gradient placeholder, as in the reference. */
  imageSrc?: string;
  /** Frame-driven progression, the primary mode: `{ pressed: 40, ordered: 58 }`. */
  stateFrames?: ProductCardStateFrames;
  /** Pins the card to one state and ignores `stateFrames` — for stills and caller-driven use. */
  state?: ProductCardState;
  /** Frame the card slides in on. */
  entranceFrame?: number;
  /** Bezel width in composition px; height follows at 1.8x. */
  width?: number;
  ctaLabel?: string;
  pendingLabel?: string;
  orderedLabel?: string;
};

/**
 * The phone mockup from the reference reel: a product, a price and a CTA that steps
 * `Buy` -> `…` -> `Ordered ✓`.
 *
 * The press is a spring (an underdamped one, so the button overshoots back past its resting
 * size the way a real tap feels) and the ripple is an eased interpolate — never linear.
 */
export const ProductCard: React.FC<Props> = ({
  name,
  price,
  imageSrc,
  stateFrames,
  state: pinnedState,
  entranceFrame = 0,
  width = 420,
  ctaLabel = "Buy",
  pendingLabel = "…",
  orderedLabel = "Ordered ✓",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();

  const s = width / BASE_WIDTH;
  const { state, sinceFrame } = resolveCardState(frame, {
    state: pinnedState,
    stateFrames,
  });
  const tap = tapFrame(frame, { state: pinnedState, stateFrames });

  const entrance = spring({
    frame: frame - entranceFrame,
    fps,
    config: { damping: 14, mass: 0.6 },
  });

  // Underdamped: `press` runs 0 -> past 1 -> 1, and the un-clamped interpolate carries the
  // overshoot through, so the button squashes on tap and springs back slightly proud.
  const press = spring({
    frame: tap === undefined ? -1 : frame - tap,
    fps,
    config: { damping: 10, stiffness: 300, mass: 0.5 },
  });
  const ctaScale = tap === undefined ? 1 : pressScale(press);

  const ripple =
    tap === undefined
      ? 1
      : interpolate(frame, [tap, tap + RIPPLE_FRAMES], [0, 1], {
          easing: Easing.out(Easing.cubic),
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });

  const orderedPop = spring({
    frame: frame - (state === "ordered" ? sinceFrame : frame + 1),
    fps,
    config: { damping: 10, mass: 0.6, stiffness: 180 },
  });

  const ctaFill =
    state === "ordered"
      ? brand.colors.accent
      : state === "pressed"
        ? withAlpha(brand.colors.primary, 0.65)
        : brand.colors.primary;
  const ctaText =
    state === "ordered"
      ? orderedLabel
      : state === "pressed"
        ? pendingLabel
        : ctaLabel;

  return (
    <div
      style={{
        position: "relative",
        width,
        height: width * ASPECT,
        opacity: interpolate(entrance, [0, 1], [0, 1]),
        transform: `translateY(${(1 - entrance) * 220 * s}px) rotate(${(1 - entrance) * 6}deg)`,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: 48 * s,
          background: insetFill(brand),
          border: `${6 * s}px solid ${panelBorder(brand)}`,
          boxShadow: `0 ${30 * s}px ${80 * s}px ${withAlpha(brand.colors.background, 0.85)}`,
          overflow: "hidden",
        }}
      >
        {/* Product shot. The placeholder is a brand gradient rather than a grey box so the
            card still reads as a designed surface when no asset is wired in. */}
        <div
          style={{
            position: "absolute",
            top: 40 * s,
            left: 28 * s,
            right: 28 * s,
            height: 220 * s,
            borderRadius: 24 * s,
            overflow: "hidden",
            background: `linear-gradient(135deg, ${withAlpha(brand.colors.primary, 0.33)}, ${withAlpha(brand.colors.accent, 0.27)})`,
          }}
        >
          {imageSrc ? (
            <Img
              src={imageSrc}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : null}
        </div>

        <div
          style={{
            position: "absolute",
            top: 290 * s,
            left: 28 * s,
            right: 28 * s,
            fontFamily: fontStack(brand.fonts.heading),
            fontWeight: 800,
            fontSize: 30 * s,
            color: brand.colors.foreground,
          }}
        >
          {name}
        </div>
        <div
          style={{
            position: "absolute",
            top: 332 * s,
            left: 28 * s,
            right: 28 * s,
            fontFamily: fontStack(brand.fonts.body),
            fontSize: 24 * s,
            color: brand.colors.muted,
          }}
        >
          {price}
        </div>

        <div
          style={{
            position: "absolute",
            bottom: 40 * s,
            left: 28 * s,
            right: 28 * s,
            height: 84 * s,
            borderRadius: 22 * s,
            background: ctaFill,
            transform: `scale(${ctaScale})`,
            boxShadow: `0 0 ${34 * s}px ${withAlpha(ctaFill, 0.45)}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
            fontFamily: fontStack(brand.fonts.heading),
            fontWeight: 800,
            fontSize: 34 * s,
            color: brand.colors.background,
          }}
        >
          <span
            style={{
              transform:
                state === "ordered" ? `scale(${orderedPop})` : undefined,
              whiteSpace: "nowrap",
            }}
          >
            {ctaText}
          </span>
          {tap !== undefined && ripple < 1 ? (
            <div
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: 40 * s,
                height: 40 * s,
                marginLeft: -20 * s,
                marginTop: -20 * s,
                borderRadius: 20 * s,
                border: `${3 * s}px solid ${brand.colors.foreground}`,
                transform: `scale(${1 + ripple * 6})`,
                // Squared, so the ring is gone by the time it reaches the button's edge
                // instead of sitting over the label as a thick stroke — `transform: scale`
                // magnifies the border width along with the ring.
                opacity: (1 - ripple) * (1 - ripple),
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};
