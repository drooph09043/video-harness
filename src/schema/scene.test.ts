import { describe, expect, it } from "vitest";
import { sceneSchema } from "./scene";

const baseVisual = { mode: "text" as const, background: "solid" as const };

describe("sceneSchema narration requirement", () => {
  it("rejects a scene with only onScreenText and no ctaEndCard", () => {
    const result = sceneSchema.safeParse({
      id: "s1",
      onScreenText: "hello",
      visual: baseVisual,
    });
    expect(result.success).toBe(false);
  });

  it("accepts a ctaEndCard scene with only onScreenText", () => {
    const result = sceneSchema.safeParse({
      id: "cta",
      onScreenText: "Follow for more",
      ctaEndCard: true,
      visual: baseVisual,
    });
    expect(result.success).toBe(true);
  });

  it("still accepts a scene with narration", () => {
    const result = sceneSchema.safeParse({
      id: "s2",
      narration: "hello there",
      visual: baseVisual,
    });
    expect(result.success).toBe(true);
  });

  it("still accepts a scene with dialogue lines", () => {
    const result = sceneSchema.safeParse({
      id: "s3",
      lines: [{ speaker: "nova", text: "hi" }],
      visual: baseVisual,
    });
    expect(result.success).toBe(true);
  });
});

describe("scene.sfx", () => {
  it("defaults to an empty array", () => {
    const result = sceneSchema.parse({
      id: "s4",
      narration: "hello",
      visual: baseVisual,
    });
    expect(result.sfx).toEqual([]);
  });

  it("accepts a cue with a brief and startFrame", () => {
    const result = sceneSchema.parse({
      id: "s5",
      narration: "hello",
      visual: baseVisual,
      sfx: [{ brief: "kitchen sizzle", startFrame: 10 }],
    });
    expect(result.sfx).toEqual([{ brief: "kitchen sizzle", startFrame: 10, volume: 1 }]);
  });

  it("rejects a negative startFrame", () => {
    const result = sceneSchema.safeParse({
      id: "s6",
      narration: "hello",
      visual: baseVisual,
      sfx: [{ brief: "x", startFrame: -1 }],
    });
    expect(result.success).toBe(false);
  });
});
