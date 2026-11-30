import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";
import { getFormatByDimensions, getSafeContentBox } from "../../formats";
import { maxPulse } from "../motion/beatPulse";
import type { TerminalHighlight, TerminalLine } from "../../schema/visual";
import {
  MONO_ADVANCE_EM,
  charSpan,
  chipEnd,
  highlightSpan,
  lineSchedule,
  typedLength,
} from "./terminalTyping";

const CARD_PADDING_X = 40;
const CARD_PADDING_Y = 34;
const CARD_RADIUS = 32;
const HEADER_HEIGHT = 58;
/** Below this the monospace column stops being legible on a phone; above it a short card
 *  starts to look like a title rather than a terminal. */
const MIN_FONT = 20;
const MAX_FONT = 56;

type Props = {
  lines: TerminalLine[];
  highlights: TerminalHighlight[];
  typeSpeedCps: number;
  title: string;
  /** line id -> frame it starts typing, from `reveal line:<id>` beats. Unaddressed lines chain
   *  off the previous line's end (see lineSchedule). */
  lineFrames?: Record<string, number>;
  /** highlight id -> frames from `emphasize highlight:<id>`. A highlight with no beat is never
   *  drawn — the box is the emphasis, not decoration. */
  highlightPulseFrames?: Record<string, number[]>;
};

/**
 * A monospace request/response card that reveals itself line by line — Phase 3 §6.3.
 *
 * Every visual is a pure function of the frame: `typedLength` decides how much of each line is
 * on screen, so there is no cursor timer and no state to desynchronise across Remotion's
 * parallel render workers. The chip and highlight rectangles are positioned analytically from
 * `MONO_ADVANCE_EM` because text cannot be measured before layout inside a render — which is
 * also why `lines` renders as one flat monospace string per row with its decorations painted
 * *behind* it, rather than as padded inline spans that would shift the character grid.
 *
 * The card alone does not satisfy score.py; see TerminalBackdrop for the companion large-area
 * device and why it exists.
 */
export const TerminalStage: React.FC<Props> = ({
  lines,
  highlights,
  typeSpeedCps,
  title,
  lineFrames = {},
  highlightPulseFrames = {},
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const brand = useBrand();
  const format = getFormatByDimensions(width, height);
  const box = getSafeContentBox(format.id);
  const { safeArea } = format;

  const schedule = lineSchedule(lines, lineFrames, typeSpeedCps, fps);

  // One font size for the whole card, chosen so the longest line fits the column. A terminal
  // where one line wraps and the rest do not stops reading as code.
  const innerWidth = box.width - CARD_PADDING_X * 2;
  const longest = Math.max(1, ...lines.map((l) => l.text.length));
  const fontSize = Math.max(
    MIN_FONT,
    Math.min(MAX_FONT, Math.floor(innerWidth / (longest * MONO_ADVANCE_EM))),
  );
  const rowHeight = Math.round(fontSize * 1.95);

  const cardEntrance = spring({ frame, fps, config: { damping: 15, mass: 0.7 } });

  const lineColor = (kind: TerminalLine["kind"]) =>
    kind === "comment"
      ? brand.colors.muted
      : kind === "error"
        ? brand.colors.accent
        : brand.colors.foreground;

  // The brand kit has no danger/success roles, so an `error` line is distinguished by an accent
  // rail down its left edge rather than by a red that would have to be hardcoded.
  const dotColors = [brand.colors.muted, brand.colors.accent, brand.colors.primary];

  return (
    <AbsoluteFill
      style={{
        alignItems: "center",
        justifyContent: "center",
        // Clear of the kicker strip at the top of the safe box, and of a CountPlate when the
        // scene has one; the extra bottom padding lifts the card out of the caption band.
        paddingTop: safeArea.top + 170,
        paddingBottom: safeArea.bottom + 130,
        paddingLeft: safeArea.left,
        paddingRight: safeArea.right,
      }}
    >
      <div
        style={{
          width: box.width,
          boxSizing: "border-box",
          padding: `${CARD_PADDING_Y}px ${CARD_PADDING_X}px ${CARD_PADDING_Y + 6}px`,
          borderRadius: CARD_RADIUS,
          backgroundColor: `${brand.colors.background}F2`,
          border: `3px solid ${brand.colors.muted}59`,
          boxShadow: `0 40px 120px ${brand.colors.background}B3, 0 0 90px ${brand.colors.primary}2E`,
          opacity: interpolate(cardEntrance, [0, 1], [0, 1]),
          translate: `0 ${interpolate(cardEntrance, [0, 1], [90, 0])}px`,
          scale: String(interpolate(cardEntrance, [0, 1], [0.94, 1])),
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, height: HEADER_HEIGHT }}>
          {dotColors.map((c) => (
            <div key={c} style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: c }} />
          ))}
          <span
            style={{
              marginLeft: 14,
              fontFamily: brand.fonts.body,
              fontSize: 24,
              color: brand.colors.muted,
              letterSpacing: 1,
            }}
          >
            {title}
          </span>
        </div>

        {schedule.map((line) => {
          const typed = typedLength(frame, line.startFrame, typeSpeedCps, line.text.length, fps);
          const visible = line.text.slice(0, typed);
          const isTyping = frame >= line.startFrame && frame < line.endFrame;
          const chip = line.kind === "prompt" ? Math.min(chipEnd(line.text), typed) : 0;
          const caret = charSpan(typed, typed + 1, fontSize);

          return (
            <div
              key={line.id}
              style={{
                position: "relative",
                height: rowHeight,
                display: "flex",
                alignItems: "center",
              }}
            >
              {/* Rows are reserved at full height from frame 0 so the card never reflows as it
                  fills. A faint rail marks the ones still to come, which reads as a form being
                  filled in rather than as dead space under the text. */}
              {typed === 0 && (
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    width: charSpan(0, Math.min(line.text.length, 14), fontSize).width,
                    top: rowHeight / 2 - 2,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: `${brand.colors.muted}24`,
                  }}
                />
              )}

              {line.kind === "error" && typed > 0 && (
                <div
                  style={{
                    position: "absolute",
                    left: -CARD_PADDING_X + 14,
                    top: 6,
                    bottom: 6,
                    width: 5,
                    borderRadius: 3,
                    backgroundColor: brand.colors.accent,
                  }}
                />
              )}

              {chip > 0 && (
                <div
                  style={{
                    position: "absolute",
                    left: charSpan(0, chip, fontSize).left - 8,
                    width: charSpan(0, chip, fontSize).width + 16,
                    top: (rowHeight - fontSize * 1.3) / 2,
                    height: fontSize * 1.3,
                    borderRadius: 10,
                    backgroundColor: `${brand.colors.accent}26`,
                    border: `2px solid ${brand.colors.accent}`,
                  }}
                />
              )}

              {highlights
                .filter((h) => h.line === line.id)
                .map((h) => {
                  const pulse = maxPulse(frame, highlightPulseFrames[h.id] ?? [], fps);
                  const firstBeat = highlightPulseFrames[h.id]?.[0];
                  if (firstBeat === undefined || frame < firstBeat) return null;
                  const span = highlightSpan(h, typed);
                  if (!span) return null;
                  const { left, width: w } = charSpan(span.from, span.to, fontSize);
                  const grow = interpolate(
                    frame,
                    [firstBeat, firstBeat + 8],
                    [0.86, 1],
                    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
                  );
                  return (
                    <div
                      key={h.id}
                      style={{
                        position: "absolute",
                        left: left - 8,
                        width: w + 16,
                        top: (rowHeight - fontSize * 1.42) / 2,
                        height: fontSize * 1.42,
                        borderRadius: 10,
                        border: `3px solid ${brand.colors.primary}`,
                        backgroundColor: `${brand.colors.primary}2E`,
                        boxShadow: `0 0 ${18 + 46 * pulse}px ${brand.colors.primary}${pulse > 0.2 ? "AA" : "55"}`,
                        scale: String(grow + 0.05 * pulse),
                      }}
                    />
                  );
                })}

              <span
                style={{
                  position: "relative",
                  fontFamily: `${brand.fonts.mono}, monospace`,
                  fontSize,
                  lineHeight: 1,
                  letterSpacing: 0,
                  whiteSpace: "pre",
                  color: lineColor(line.kind),
                }}
              >
                {line.kind === "prompt" ? (
                  <>
                    <span style={{ color: brand.colors.accent, fontWeight: 700 }}>
                      {visible.slice(0, chip)}
                    </span>
                    <span style={{ color: brand.colors.primary }}>{visible.slice(chip)}</span>
                  </>
                ) : (
                  visible
                )}
              </span>

              {isTyping && (
                <div
                  style={{
                    position: "absolute",
                    left: caret.left,
                    width: caret.width,
                    top: (rowHeight - fontSize * 1.2) / 2,
                    height: fontSize * 1.2,
                    backgroundColor: brand.colors.accent,
                    opacity: Math.floor(frame / 7) % 2 === 0 ? 0.95 : 0.4,
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
