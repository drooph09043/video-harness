import { describe, expect, it, vi } from "vitest";
import { classifyLicense, downloadSound, searchSound } from "./freesound";

describe("classifyLicense", () => {
  it("classifies CC0 URLs", () => {
    expect(classifyLicense("http://creativecommons.org/publicdomain/zero/1.0/")).toBe("CC0");
    expect(classifyLicense("https://creativecommons.org/publicdomain/zero/1.0/")).toBe("CC0");
  });

  it("classifies plain CC-BY URLs", () => {
    expect(classifyLicense("https://creativecommons.org/licenses/by/4.0/")).toBe("CC-BY");
    expect(classifyLicense("http://creativecommons.org/licenses/by/3.0/")).toBe("CC-BY");
  });

  it("rejects CC-BY-SA, CC-BY-NC, and CC-BY-ND", () => {
    expect(classifyLicense("https://creativecommons.org/licenses/by-sa/4.0/")).toBeNull();
    expect(classifyLicense("https://creativecommons.org/licenses/by-nc/4.0/")).toBeNull();
    expect(classifyLicense("https://creativecommons.org/licenses/by-nd/4.0/")).toBeNull();
  });

  it("rejects unrelated strings", () => {
    expect(classifyLicense("https://example.com/some-license")).toBeNull();
  });
});

describe("searchSound", () => {
  it("filters results to CC0/CC-BY only and maps fields", async () => {
    const fakeResponse = {
      results: [
        {
          id: 1,
          name: "kitchen sizzle",
          username: "alice",
          license: "https://creativecommons.org/publicdomain/zero/1.0/",
          previews: { "preview-hq-mp3": "https://example.com/1.mp3" },
          duration: 4.2,
        },
        {
          id: 2,
          name: "sizzle but NC",
          username: "bob",
          license: "https://creativecommons.org/licenses/by-nc/4.0/",
          previews: { "preview-hq-mp3": "https://example.com/2.mp3" },
          duration: 3.1,
        },
      ],
    };
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => fakeResponse,
    });

    const results = await searchSound("kitchen sizzle", { apiKey: "test-key", fetchFn: fetchFn as unknown as typeof fetch });

    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({
      id: 1,
      name: "kitchen sizzle",
      username: "alice",
      license: "CC0",
      previewUrl: "https://example.com/1.mp3",
      durationSeconds: 4.2,
    });
    const calledUrl = String(fetchFn.mock.calls[0][0]);
    expect(calledUrl).toContain("query=kitchen+sizzle");
    expect(calledUrl).toContain("token=test-key");
  });

  it("filters out results longer than maxDurationSec", async () => {
    const fakeResponse = {
      results: [
        {
          id: 3,
          name: "long ambience",
          username: "carol",
          license: "https://creativecommons.org/publicdomain/zero/1.0/",
          previews: { "preview-hq-mp3": "https://example.com/3.mp3" },
          duration: 120,
        },
      ],
    };
    const fetchFn = vi.fn().mockResolvedValue({ ok: true, json: async () => fakeResponse });

    const results = await searchSound("ambience", {
      apiKey: "test-key",
      maxDurationSec: 15,
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    expect(results).toHaveLength(0);
  });

  it("throws on a non-ok response", async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, status: 401, text: async () => "unauthorized" });
    await expect(
      searchSound("x", { apiKey: "bad", fetchFn: fetchFn as unknown as typeof fetch }),
    ).rejects.toThrow(/401/);
  });

  it("skips results missing the preview-hq-mp3 URL", async () => {
    const fakeResponse = {
      results: [
        {
          id: 1,
          name: "good sound",
          username: "alice",
          license: "https://creativecommons.org/publicdomain/zero/1.0/",
          previews: { "preview-hq-mp3": "https://example.com/1.mp3" },
          duration: 4.2,
        },
        {
          id: 2,
          name: "missing preview",
          username: "bob",
          license: "https://creativecommons.org/publicdomain/zero/1.0/",
          previews: { "preview-lq-mp3": "https://example.com/2-lq.mp3" },
          duration: 3.1,
        },
      ],
    };
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => fakeResponse,
    });

    const results = await searchSound("test", { apiKey: "test-key", fetchFn: fetchFn as unknown as typeof fetch });

    expect(results).toHaveLength(1);
    expect(results[0].id).toBe(1);
  });
});

describe("downloadSound", () => {
  it("rejects on a non-ok response", async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, status: 404, text: async () => "not found" });
    await expect(
      downloadSound(
        { id: 1, name: "x", username: "y", license: "CC0", previewUrl: "https://example.com/1.mp3", durationSeconds: 1 },
        "/tmp/does-not-matter.mp3",
        { fetchFn: fetchFn as unknown as typeof fetch },
      ),
    ).rejects.toThrow(/404/);
  });
});
