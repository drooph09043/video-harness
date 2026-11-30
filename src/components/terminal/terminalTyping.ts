/**
 * Pure layout + timing for the `terminal` visual mode. Everything here is a function of
 * (frame, authored data) only — no state, no cursor timer — so a terminal scene scrubs in the
 * Studio and renders identically on every parallel worker. See docs/specs/phase3-grammar-pack.md
 * §6.3.
 */

export type TerminalLineKind = "prompt" | "output" | "comment" | "error";

export type TerminalLineSpec = {
  id: string;
  text: string;
  kind: TerminalLineKind;
};

/** Beat of silence between one line finishing and the next starting, when the next line has no
 *  `reveal line:<id>` beat of its own. */
export const LINE_GAP_FRAMES = 8;

/**
 * Advance width of one glyph in the brand's mono face, as a fraction of the font size. 0.6em is
 * the de-facto width of the common programming monofaces (JetBrains Mono, DejaVu Sans Mono,
 * Menlo); the chip and highlight rectangles are positioned analytically from it because there is
 * no way to measure text before layout inside a Remotion render.
 */
export const MONO_ADVANCE_EM = 0.6;

/** How many characters of `text` are on screen at `frame`. Floor, so a character appears whole. */
export const typedLength = (
  frame: number,
  startFrame: number,
  cps: number,
  length: number,
  fps: number,
): number => {
  const elapsed = frame - startFrame;
  if (elapsed <= 0) return 0;
  return Math.min(length, Math.floor((elapsed * cps) / fps));
};

/** Frames needed to type `length` characters at `cps` characters per second. */
export const typeDurationFrames = (length: number, cps: number, fps: number): number =>
  length === 0 ? 0 : Math.ceil((length * fps) / cps);

export type ScheduledLine = TerminalLineSpec & {
  startFrame: number;
  /** The frame the last character lands on. */
  endFrame: number;
};

/**
 * When each line starts typing.
 *
 * Zero-beat idle state (the §2.8 pattern, restated for terminal): with no `reveal line:<id>`
 * beats at all, the card types itself straight through from frame 0, one line after another.
 * A terminal scene is therefore never a blank card waiting for a beat that may not resolve.
 *
 * An authored frame wins for its own line, and every later unaddressed line chains off it — but
 * an authored frame can never pull a line in front of the line above it, because a card that
 * types its body before its request line reads as a bug rather than as an edit.
 */
export const lineSchedule = (
  lines: TerminalLineSpec[],
  revealFrames: Record<string, number>,
  cps: number,
  fps: number,
): ScheduledLine[] => {
  const out: ScheduledLine[] = [];
  let cursor = 0;
  for (const line of lines) {
    const authored = revealFrames[line.id];
    const previousStart = out.length ? out[out.length - 1].startFrame : 0;
    const startFrame = authored === undefined ? cursor : Math.max(authored, previousStart);
    const endFrame = startFrame + typeDurationFrames(line.text.length, cps, fps);
    out.push({ ...line, startFrame, endFrame });
    cursor = endFrame + LINE_GAP_FRAMES;
  }
  return out;
};

/** Pixel span of characters [from, to) on a monospace line rendered at `fontSize`. */
export const charSpan = (
  from: number,
  to: number,
  fontSize: number,
): { left: number; width: number } => {
  const advance = fontSize * MONO_ADVANCE_EM;
  return { left: from * advance, width: Math.max(0, to - from) * advance };
};

/**
 * Where a `prompt` line's method chip ends: the first whitespace, or the whole line. "POST
 * /orders" chips "POST" and leaves "/orders" as the path — the reference prototype's grammar,
 * derived from the line text rather than from an extra schema field.
 */
export const chipEnd = (text: string): number => {
  const space = text.indexOf(" ");
  return space === -1 ? text.length : space;
};

/**
 * A highlight's character range clipped to what has actually been typed, so an `emphasize
 * highlight:<id>` that fires mid-type boxes only the visible characters instead of hanging in
 * empty space. Null when there is nothing to box yet.
 */
export const highlightSpan = (
  range: { from: number; to: number },
  typed: number,
): { from: number; to: number } | null => {
  const to = Math.min(range.to, typed);
  if (to <= range.from) return null;
  return { from: range.from, to };
};
