---
name: product-shots
description: Use when building a product-mode scene — lighting/turntable presets, feature callouts, and pacing for a product reveal.
---

# Product shots

Drives the `product` visual mode (`shotType: hero | turntable | feature-callout`, `src/components/ads/ProductHero.tsx`).

## shotType

- **hero** — a static (parallax) product image, `imageSrc`. Use for the main reveal beat — the first clean look at the product.
- **turntable** — a GLB/mesh spun via `ThreeDStage` (pass the model as `children`); see `3d-scenes` for camera/lighting presets. Use when shape/build quality is the selling point.
- **feature-callout** — hero shot plus an annotated detail (paired with `FeatureCallout` component). Use for a specific spec or benefit, one callout per scene — don't stack multiple callouts on one shot, split into separate scenes instead.

## Pacing a reveal

Typical product beat sequence: hero (establish) → turntable or feature-callout ×1–2 (sell the specifics) → hero again or a `broll` lifestyle shot (context of use) → CTA end card. Don't open on a turntable before the viewer has seen a clean static hero — the spin reads better once the shape is already familiar.

## Lighting

Reuse `3d-scenes`' `lightingPreset` (`studio | dramatic | flat`) for turntable shots. For `hero`/`feature-callout` images, that lighting choice should already be baked into the source asset — don't try to relight a flat product photo in Remotion.
