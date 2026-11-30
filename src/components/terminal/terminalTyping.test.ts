import { describe, expect, it } from "vitest";
import {
  LINE_GAP_FRAMES,
  MONO_ADVANCE_EM,
  charSpan,
  chipEnd,
  highlightSpan,
  lineSchedule,
  typeDurationFrames,
  typedLength,
} from "./terminalTyping";

const fps = 30;

const lines = [
  { id: "req", text: "POST /orders", kind: "prompt" as const },
  { id: "hdr", text: "Content-Type: application/json", kind: "comment" as const },
  { id: "body", text: '{ "item": "pad-thai" }', kind: "output" as const },
];

describe("typedLength", () => {
  it("is zero before the line starts typing", () => {
    expect(typedLength(0, 30, 28, 12, fps)).toBe(0);
    expect(typedLength(29, 30, 28, 12, fps)).toBe(0);
  });

  it("is zero on the exact start frame — the first glyph lands a frame later", () => {
    expect(typedLength(30, 30, 28, 12, fps)).toBe(0);
  });

  it("types typeSpeedCps characters per second of frames", () => {
    // 28 cps at 30fps -> 28 chars after exactly one second.
    expect(typedLength(30 + fps, 30, 28, 72, fps)).toBe(28);
  });

  it("never exceeds the line length", () => {
    expect(typedLength(10_000, 30, 28, 12, fps)).toBe(12);
  });

  it("is monotonic", () => {
    let previous = -1;
    for (let f = 20; f < 140; f++) {
      const n = typedLength(f, 30, 28, 72, fps);
      expect(n).toBeGreaterThanOrEqual(previous);
      previous = n;
    }
  });
});

describe("typeDurationFrames", () => {
  it("is the frames needed to type every character", () => {
    expect(typeDurationFrames(28, 28, fps)).toBe(30);
  });

  it("rounds up so the last character is always reached", () => {
    expect(typeDurationFrames(29, 28, fps)).toBeGreaterThan(30);
  });

  it("is zero for an empty line", () => {
    expect(typeDurationFrames(0, 28, fps)).toBe(0);
  });
});

describe("lineSchedule", () => {
  it("with no beats, types lines one after another from frame zero", () => {
    const schedule = lineSchedule(lines, {}, 28, fps);
    expect(schedule[0].startFrame).toBe(0);
    expect(schedule[1].startFrame).toBe(
      schedule[0].startFrame + typeDurationFrames(lines[0].text.length, 28, fps) + LINE_GAP_FRAMES,
    );
    expect(schedule[2].startFrame).toBeGreaterThan(schedule[1].startFrame);
  });

  it("uses an authored reveal frame when the beat addresses that line", () => {
    const schedule = lineSchedule(lines, { hdr: 200 }, 28, fps);
    expect(schedule[1].startFrame).toBe(200);
  });

  it("chains unaddressed lines off the previous line's end, not off frame zero", () => {
    const schedule = lineSchedule(lines, { hdr: 200 }, 28, fps);
    expect(schedule[2].startFrame).toBe(
      200 + typeDurationFrames(lines[1].text.length, 28, fps) + LINE_GAP_FRAMES,
    );
  });

  it("never lets an authored frame pull a line earlier than its own predecessor's start", () => {
    // An author anchoring line 3 before line 2 would otherwise type them out of order.
    const schedule = lineSchedule(lines, { body: 5 }, 28, fps);
    expect(schedule[2].startFrame).toBeGreaterThanOrEqual(schedule[1].startFrame);
  });

  it("reports each line's end frame, which is what the caret follows", () => {
    const schedule = lineSchedule(lines, {}, 28, fps);
    expect(schedule[0].endFrame).toBe(
      schedule[0].startFrame + typeDurationFrames(lines[0].text.length, 28, fps),
    );
  });
});

describe("charSpan", () => {
  it("maps a character index to a monospace x offset", () => {
    expect(charSpan(0, 4, 40).left).toBeCloseTo(0, 6);
    expect(charSpan(0, 4, 40).width).toBeCloseTo(4 * 40 * MONO_ADVANCE_EM, 6);
  });

  it("offsets by the number of characters before the span", () => {
    expect(charSpan(5, 9, 40).left).toBeCloseTo(5 * 40 * MONO_ADVANCE_EM, 6);
  });

  it("returns zero width for an empty span", () => {
    expect(charSpan(3, 3, 40).width).toBe(0);
  });
});

describe("chipEnd", () => {
  it("ends the method chip at the first space", () => {
    expect(chipEnd("POST /orders")).toBe(4);
  });

  it("covers the whole line when there is no space", () => {
    expect(chipEnd("GET")).toBe(3);
  });

  it("is zero for an empty line, so nothing is drawn", () => {
    expect(chipEnd("")).toBe(0);
  });
});

describe("highlightSpan", () => {
  it("clamps to what has actually been typed, so a box never leads the text", () => {
    expect(highlightSpan({ from: 0, to: 12 }, 4)).toEqual({ from: 0, to: 4 });
  });

  it("is null when nothing in range has been typed yet", () => {
    expect(highlightSpan({ from: 5, to: 12 }, 3)).toBeNull();
  });

  it("passes a fully typed range through untouched", () => {
    expect(highlightSpan({ from: 5, to: 12 }, 30)).toEqual({ from: 5, to: 12 });
  });

  it("is null for an inverted range", () => {
    expect(highlightSpan({ from: 9, to: 4 }, 30)).toBeNull();
  });
});
