import { describe, expect, it } from "vitest";
import { episodeSchema } from "./episode";

const scene = {
  id: "s1",
  narration: "hello",
  visual: { mode: "text" as const, background: "solid" as const },
};

const baseEpisode = {
  slug: "test-ep",
  title: "Test",
  kind: "content" as const,
  format: "faceless-motion" as const,
  scenes: [scene],
};

describe("episode.music", () => {
  it("accepts a brief with no track yet", () => {
    const result = episodeSchema.safeParse({ ...baseEpisode, music: { brief: "upbeat lo-fi" } });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.music).toEqual({ brief: "upbeat lo-fi", volume: 0.3, track: undefined });
    }
  });

  it("accepts a brief with a resolved track", () => {
    const result = episodeSchema.safeParse({
      ...baseEpisode,
      music: { brief: "upbeat lo-fi", track: "upbeat-lo-fi", volume: 0.2 },
    });
    expect(result.success).toBe(true);
  });

  it("rejects music with no brief", () => {
    const result = episodeSchema.safeParse({ ...baseEpisode, music: { track: "x" } });
    expect(result.success).toBe(false);
  });

  it("allows an episode with no music block at all", () => {
    const result = episodeSchema.safeParse(baseEpisode);
    expect(result.success).toBe(true);
  });
});
