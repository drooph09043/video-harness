import { describe, expect, it } from "vitest";
import { resolveCardState, tapFrame } from "./productCardState";

const frames = { pressed: 40, ordered: 58 };

describe("resolveCardState", () => {
  it("is idle before the press frame", () => {
    expect(resolveCardState(39, { stateFrames: frames })).toEqual({
      state: "idle",
      sinceFrame: 0,
    });
  });

  it("enters pressed on the press frame itself, not the frame after", () => {
    expect(resolveCardState(40, { stateFrames: frames })).toEqual({
      state: "pressed",
      sinceFrame: 40,
    });
  });

  it("stays pressed right up to the frame before ordered", () => {
    expect(resolveCardState(57, { stateFrames: frames }).state).toBe("pressed");
  });

  it("enters ordered on the ordered frame itself", () => {
    expect(resolveCardState(58, { stateFrames: frames })).toEqual({
      state: "ordered",
      sinceFrame: 58,
    });
  });

  it("stays ordered forever after", () => {
    expect(resolveCardState(10_000, { stateFrames: frames }).state).toBe("ordered");
  });

  it("never un-orders when ordered lands at or before pressed", () => {
    const opts = { stateFrames: { pressed: 50, ordered: 50 } };
    expect(resolveCardState(50, opts).state).toBe("ordered");
    expect(resolveCardState(60, { stateFrames: { pressed: 60, ordered: 30 } }).state).toBe(
      "ordered",
    );
  });

  it("skips straight to ordered when no press frame is authored", () => {
    expect(resolveCardState(58, { stateFrames: { ordered: 58 } }).state).toBe("ordered");
    expect(resolveCardState(57, { stateFrames: { ordered: 58 } }).state).toBe("idle");
  });

  it("is idle with no options at all", () => {
    expect(resolveCardState(500).state).toBe("idle");
  });

  it("lets an explicit state pin the card and ignore the frames", () => {
    expect(resolveCardState(0, { state: "ordered", stateFrames: frames })).toEqual({
      state: "ordered",
      sinceFrame: 0,
    });
    expect(resolveCardState(999, { state: "idle", stateFrames: frames }).state).toBe("idle");
  });
});

describe("tapFrame", () => {
  it("is undefined until the tap happens", () => {
    expect(tapFrame(39, { stateFrames: frames })).toBeUndefined();
  });

  it("is the press frame, and keeps it across the ordered boundary so the ripple continues", () => {
    expect(tapFrame(40, { stateFrames: frames })).toBe(40);
    expect(tapFrame(58, { stateFrames: frames })).toBe(40);
    expect(tapFrame(300, { stateFrames: frames })).toBe(40);
  });

  it("falls back to the ordered frame when no press frame is authored", () => {
    expect(tapFrame(58, { stateFrames: { ordered: 58 } })).toBe(58);
  });

  it("reports no tap for a pinned idle card, and frame 0 for a pinned non-idle one", () => {
    expect(tapFrame(100, { state: "idle" })).toBeUndefined();
    expect(tapFrame(100, { state: "pressed" })).toBe(0);
    expect(tapFrame(100, { state: "ordered" })).toBe(0);
  });
});
