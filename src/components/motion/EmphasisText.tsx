import React from "react";
import { maxPulse } from "./beatPulse";

type Props = {
  text: string;
  /** Per-token emphasis frames, index-aligned with `text`'s whitespace split. */
  emphasisFrames?: number[][];
  frame: number;
  fps: number;
  accentColor: string;
};

/**
 * Renders `text` as individually-emphasizable tokens. A token with a resolved beat scales up,
 * lifts slightly, and crossfades an accent-colored duplicate over itself — a pure function of
 * (frame, emphasisFrames), no layout change when no beat is active.
 */
export const EmphasisText: React.FC<Props> = ({
  text,
  emphasisFrames,
  frame,
  fps,
  accentColor,
}) => {
  const tokens = text.split(/\s+/).filter(Boolean);
  return (
    <>
      {tokens.map((token, i) => {
        const pulse = maxPulse(frame, emphasisFrames?.[i] ?? [], fps);
        return (
          <React.Fragment key={`${token}-${i}`}>
            <span
              style={{
                position: "relative",
                display: "inline-block",
                scale: 1 + 0.22 * pulse,
                translate: `0 ${-6 * pulse}px`,
              }}
            >
              {token}
              <span
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  color: accentColor,
                  opacity: pulse,
                }}
              >
                {token}
              </span>
            </span>
            {i < tokens.length - 1 ? " " : ""}
          </React.Fragment>
        );
      })}
    </>
  );
};
