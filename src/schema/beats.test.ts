import { describe, expect, it } from "vitest";
import {
  normalizeWord,
  parseAnchor,
  parseBeatTarget,
  resolveBeat,
  resolveBeats,
  sceneBeatSchema,
  type TimedWord,
} from "./beats";

describe("normalizeWord", () => {
  it("lowercases and strips leading/trailing punctuation", () => {
    expect(normalizeWord("  model's.")).toBe("model's");
    expect(normalizeWord("end-to-end,")).toBe("end-to-end");
    expect(normalizeWord("APIs")).toBe("apis");
  });
});

describe("parseAnchor", () => {
  it("parses a bare word anchor as occurrence 1", () => {
    expect(parseAnchor("word:request")).toEqual({ kind: "word", word: "request", occurrence: 1 });
  });
  it("parses an indexed word anchor", () => {
    expect(parseAnchor("word:the#3")).toEqual({ kind: "word", word: "the", occurrence: 3 });
  });
  it("parses a frame anchor", () => {
    expect(parseAnchor("frame:42")).toEqual({ kind: "frame", frame: 42 });
  });
});

describe("sceneBeatSchema", () => {
  it("requires text for reveal/swap", () => {
    expect(
      sceneBeatSchema.safeParse({ at: "word:api", action: "reveal" }).success,
    ).toBe(false);
    expect(
      sceneBeatSchema.safeParse({ at: "word:api", action: "swap", text: "API" }).success,
    ).toBe(true);
  });
  it("rejects emphasize on a bare frame anchor", () => {
    expect(
      sceneBeatSchema.safeParse({ at: "frame:10", action: "emphasize" }).success,
    ).toBe(false);
  });
  it("accepts emphasize on a word anchor with no text", () => {
    expect(
      sceneBeatSchema.safeParse({ at: "word:api", action: "emphasize" }).success,
    ).toBe(true);
  });
  it("rejects a malformed anchor", () => {
    expect(
      sceneBeatSchema.safeParse({ at: "banana", action: "emphasize" }).success,
    ).toBe(false);
  });
});

const words = (...texts: string[]): TimedWord[] =>
  texts.map((text, i) => ({ text, startFrame: i * 10, endFrame: i * 10 + 8 }));

describe("resolveBeat", () => {
  it("resolves a word anchor to the matching word's startFrame", () => {
    const beat = sceneBeatSchema.parse({ at: "word:request", action: "emphasize" });
    const result = resolveBeat(beat, 0, words("send", "the", "request", "now."));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.beat.frame).toBe(20);
      expect(result.beat.text).toBe("request");
    }
  });

  it("applies offsetFrames and clamps to >= 0", () => {
    const beat = sceneBeatSchema.parse({
      at: "word:request",
      action: "emphasize",
      offsetFrames: -100,
    });
    const result = resolveBeat(beat, 0, words("send", "the", "request", "now."));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.beat.frame).toBe(0);
  });

  it("matches punctuation-attached transcript tokens", () => {
    const beat = sceneBeatSchema.parse({ at: "word:now", action: "emphasize" });
    const result = resolveBeat(beat, 0, words("send", "the", "request", "now."));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.beat.frame).toBe(30);
  });

  it("picks the nth occurrence with #n", () => {
    const beat = sceneBeatSchema.parse({ at: "word:the#2", action: "emphasize" });
    const result = resolveBeat(beat, 0, words("the", "cat", "and", "the", "dog"));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.beat.frame).toBe(30);
  });

  it("fails with no-words when the scene has no transcript yet", () => {
    const beat = sceneBeatSchema.parse({ at: "word:request", action: "emphasize" });
    const result = resolveBeat(beat, 0, []);
    expect(result).toMatchObject({ ok: false, reason: "no-words" });
  });

  it("fails with no-match when the word never appears", () => {
    const beat = sceneBeatSchema.parse({ at: "word:request", action: "emphasize" });
    const result = resolveBeat(beat, 0, words("send", "it", "now."));
    expect(result).toMatchObject({ ok: false, reason: "no-match" });
  });

  it("fails with occurrence-out-of-range when #n exceeds the matches", () => {
    const beat = sceneBeatSchema.parse({ at: "word:the#5", action: "emphasize" });
    const result = resolveBeat(beat, 0, words("the", "cat", "the", "dog"));
    expect(result).toMatchObject({ ok: false, reason: "occurrence-out-of-range" });
  });

  it("resolves a bare frame anchor without needing any words", () => {
    const beat = sceneBeatSchema.parse({ at: "frame:15", action: "swap", text: "GET" });
    const result = resolveBeat(beat, 0, []);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.beat.frame).toBe(15);
      expect(result.beat.text).toBe("GET");
    }
  });
});

describe("resolveBeats", () => {
  it("drops unresolved beats and sorts the rest by frame", () => {
    const beats = [
      sceneBeatSchema.parse({ at: "word:now", action: "emphasize" }),
      sceneBeatSchema.parse({ at: "word:missing", action: "emphasize" }),
      sceneBeatSchema.parse({ at: "word:request", action: "swap", text: "API" }),
    ];
    const resolved = resolveBeats(beats, words("send", "the", "request", "now."));
    expect(resolved.map((b) => b.frame)).toEqual([20, 30]);
  });
});

describe("parseBeatTarget", () => {
  it("parses every address prefix the grammar pack defines", () => {
    expect(parseBeatTarget("node:api")).toEqual({ kind: "node", id: "api" });
    expect(parseBeatTarget("edge:req")).toEqual({ kind: "edge", id: "req" });
    expect(parseBeatTarget("point:relevant")).toEqual({ kind: "point", id: "relevant" });
    expect(parseBeatTarget("line:req")).toEqual({ kind: "line", id: "req" });
    expect(parseBeatTarget("highlight:method")).toEqual({ kind: "highlight", id: "method" });
    expect(parseBeatTarget("layer:api")).toEqual({ kind: "layer", id: "api" });
    expect(parseBeatTarget("unit:db")).toEqual({ kind: "unit", id: "db" });
    expect(parseBeatTarget("link:a-b")).toEqual({ kind: "link", id: "a-b" });
  });

  it("still parses the two reserved bare words", () => {
    expect(parseBeatTarget("origin")).toEqual({ kind: "reserved", word: "origin" });
    expect(parseBeatTarget("status")).toEqual({ kind: "reserved", word: "status" });
  });

  it("returns plain prose verbatim, so Phase 1/2 beats are unaffected", () => {
    expect(parseBeatTarget("THE ROUND TRIP")).toEqual({ kind: "text", text: "THE ROUND TRIP" });
    expect(parseBeatTarget("lines:req")).toEqual({ kind: "text", text: "lines:req" });
  });
});

describe("sceneBeatSchema — count", () => {
  it("accepts a destination reading", () => {
    const beat = sceneBeatSchema.parse({ at: "word:hundred", action: "count", text: "200 ms" });
    expect(beat.action).toBe("count");
  });

  it("accepts a bare frame anchor", () => {
    expect(() =>
      sceneBeatSchema.parse({ at: "frame:30", action: "count", text: "1,000 req/s" }),
    ).not.toThrow();
  });

  it("rejects a count beat with no text", () => {
    const result = sceneBeatSchema.safeParse({ at: "frame:30", action: "count" });
    expect(result.success).toBe(false);
  });

  it("rejects a count target with no number in it", () => {
    const result = sceneBeatSchema.safeParse({
      at: "frame:30",
      action: "count",
      text: "very fast",
    });
    expect(result.success).toBe(false);
  });
});

describe("resolveBeat — count", () => {
  it("passes the destination reading through verbatim rather than normalizing it", () => {
    const beat = sceneBeatSchema.parse({ at: "frame:12", action: "count", text: "200 ms" });
    const result = resolveBeat(beat, 0, []);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.beat.text).toBe("200 ms");
  });
});
