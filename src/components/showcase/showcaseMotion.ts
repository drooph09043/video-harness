/**
 * The spring -> transform mappings used by the showcase components, kept pure so their
 * boundaries (rest pose, landed pose, overshoot direction) are unit-testable without a
 * Remotion render context. The springs themselves stay in the components.
 */

/** Oversized, 4deg off its resting angle, before the stamp lands. */
export const STAMP_START_SCALE = 2.2;
export const STAMP_START_ROTATION_OFFSET = 4;

/** `land` is a spring value: 0 at launch, 1 at rest, briefly >1 while it overshoots. */
export const stampTransform = (
  land: number,
  rotation: number,
): { scale: number; rotation: number } => ({
  scale: STAMP_START_SCALE + (1 - STAMP_START_SCALE) * land,
  rotation: rotation + STAMP_START_ROTATION_OFFSET * (1 - land),
});

/** How far the CTA squashes at the instant of the tap. */
export const PRESS_MIN_SCALE = 0.9;

/** `press` is a spring value. 0 -> fully squashed, 1 -> resting, >1 -> sprung back proud. */
export const pressScale = (press: number): number =>
  PRESS_MIN_SCALE + (1 - PRESS_MIN_SCALE) * press;
