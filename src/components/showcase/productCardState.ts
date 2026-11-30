/** The CTA's three states, in the order the reference reel steps through them. */
export type ProductCardState = "idle" | "pressed" | "ordered";

/** Frames at which the card enters each non-idle state. Omitted keys never fire. */
export type ProductCardStateFrames = {
  pressed?: number;
  ordered?: number;
};

export type ResolvedCardState = {
  state: ProductCardState;
  /** Frame the current state began — the origin for the press spring and the ripple. */
  sinceFrame: number;
};

/**
 * Picks the state for one frame.
 *
 * Frame-driven is the primary mode (`stateFrames`), matching how FlowStage takes
 * `nodeFrames`/`packetFrames` off resolved beats. An explicit `state` pins the card instead —
 * useful for stills and for callers that drive the progression themselves — and is treated as
 * having begun at frame 0 so its entrance animation still plays.
 *
 * `ordered` wins over `pressed` whenever both are due, so a caller cannot author a card that
 * un-orders itself.
 */
export const resolveCardState = (
  frame: number,
  opts: { state?: ProductCardState; stateFrames?: ProductCardStateFrames } = {},
): ResolvedCardState => {
  if (opts.state) return { state: opts.state, sinceFrame: 0 };

  const { pressed, ordered } = opts.stateFrames ?? {};
  if (ordered !== undefined && frame >= ordered) {
    return { state: "ordered", sinceFrame: ordered };
  }
  if (pressed !== undefined && frame >= pressed) {
    return { state: "pressed", sinceFrame: pressed };
  }
  return { state: "idle", sinceFrame: 0 };
};

/** Frame the button was last tapped, or undefined if it has not been. Drives the ripple, which
 *  must keep expanding across the pressed -> ordered boundary rather than restarting. */
export const tapFrame = (
  frame: number,
  opts: { state?: ProductCardState; stateFrames?: ProductCardStateFrames } = {},
): number | undefined => {
  if (opts.state) return opts.state === "idle" ? undefined : 0;
  const { pressed, ordered } = opts.stateFrames ?? {};
  const tap = pressed ?? ordered;
  if (tap === undefined || frame < tap) return undefined;
  return tap;
};
