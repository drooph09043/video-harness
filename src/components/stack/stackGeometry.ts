/**
 * Pure layout for the `stack` visual mode — Phase 3 §6.1: two to five labelled slabs stacked
 * along the vertical axis in a shallow oblique projection, read top-down as an architecture
 * diagram (client / API / service / store).
 *
 * The projection is a cabinet oblique: the front face is a true rectangle at true size, and the
 * depth axis is a single fixed screen-space vector. That is the cheapest projection that still
 * reads as a solid, and it keeps every label on an unrotated rectangle, which is what lets the
 * renderer set text in HTML rather than in SVG.
 */

export type Point = { x: number; y: number };
export type Box = { x: number; y: number; width: number; height: number };

/** Length of the depth axis in screen pixels. Shallow on purpose — a deep stack of five slabs
 *  spends its whole height on perspective rather than on labels. */
export const STACK_DEPTH = 46;
/** Direction of the depth axis: up and to the right at 36 degrees, exactly unit length. */
export const OBLIQUE_UNIT = { x: Math.cos(Math.PI / 5), y: -Math.sin(Math.PI / 5) };
export const SLAB_GAP = 34;
/** Below this a slab cannot hold a label and a sublabel; above it two slabs look like two
 *  title cards rather than like a stack. */
export const MIN_SLAB_HEIGHT = 120;
export const MAX_SLAB_HEIGHT = 230;
/** How far an emphasized slab pulls out of the stack, as a multiple of the depth axis. */
export const LIFT_DEPTH = 1.5;

export type StackProjection = "oblique" | "flat";

export type Slab = { x: number; y: number; index: number };

export type StackLayout = {
  /** Depth-axis components in screen pixels; both 0 in the flat projection. */
  dx: number;
  dy: number;
  /** Front-face width, shared by every slab. */
  width: number;
  slabHeight: number;
  slabs: Slab[];
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Where every slab sits inside the safe content box.
 *
 * `reserveTop` is the strip at the top of the box the stack must stay out of — the kicker line
 * always, and a CountPlate when the scene has a `count` beat. The oblique overshoot is paid for
 * out of the slab width and out of the vertical centring, never out of the box, so the whole
 * drawing including its lid stays inside the safe area at every layer count.
 */
export const stackLayout = (
  count: number,
  box: Box,
  projection: StackProjection,
  reserveTop: number,
): StackLayout => {
  const oblique = projection === "oblique";
  const dx = oblique ? STACK_DEPTH * OBLIQUE_UNIT.x : 0;
  const dy = oblique ? STACK_DEPTH * OBLIQUE_UNIT.y : 0;

  const width = box.width - Math.abs(dx);
  const available = box.height - reserveTop - Math.abs(dy);
  const slabHeight = clamp(
    Math.floor((available - (count - 1) * SLAB_GAP) / count),
    MIN_SLAB_HEIGHT,
    MAX_SLAB_HEIGHT,
  );

  const totalHeight = count * slabHeight + (count - 1) * SLAB_GAP;
  // |dy| of headroom at the top for the lid of the topmost slab, then whatever slack is left
  // split evenly above and below.
  const slack = Math.max(0, available - totalHeight);
  const firstY = box.y + reserveTop + Math.abs(dy) + slack / 2;

  return {
    dx,
    dy,
    width,
    slabHeight,
    slabs: Array.from({ length: count }, (_, index) => ({
      x: box.x,
      y: firstY + index * (slabHeight + SLAB_GAP),
      index,
    })),
  };
};

export type SlabFaces = {
  /** Lid parallelogram, in draw order: front-left, front-right, back-right, back-left. Empty
   *  in the flat projection, where there is nothing to draw. */
  top: Point[];
  /** Right-hand depth face, same convention. Empty in the flat projection. */
  side: Point[];
};

export const slabFaces = (slab: Slab, layout: StackLayout): SlabFaces => {
  const { dx, dy, width, slabHeight } = layout;
  if (dx === 0 && dy === 0) return { top: [], side: [] };

  const left = slab.x;
  const right = slab.x + width;
  const top = slab.y;
  const bottom = slab.y + slabHeight;

  return {
    top: [
      { x: left, y: top },
      { x: right, y: top },
      { x: right + dx, y: top + dy },
      { x: left + dx, y: top + dy },
    ],
    side: [
      { x: right, y: top },
      { x: right + dx, y: top + dy },
      { x: right + dx, y: bottom + dy },
      { x: right, y: bottom },
    ],
  };
};

/**
 * Screen offset of an emphasized slab, as a function of the 0..1 emphasis amount. It pulls out
 * along the depth axis rather than simply scaling up, so the slab reads as sliding *out of* the
 * stack — the gesture §6.1 describes — rather than as a card zooming toward the viewer.
 */
export const liftOffset = (amount: number): Point => ({
  x: amount * LIFT_DEPTH * STACK_DEPTH * OBLIQUE_UNIT.x,
  y: amount * LIFT_DEPTH * STACK_DEPTH * OBLIQUE_UNIT.y,
});
