import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolvedAssetPathsFor } from "./renderProps";
import type { Episode } from "../../src/schema";

const baseEpisode = (
  scene: Partial<Episode["scenes"][number]> & { id: string; visual: unknown },
): Episode =>
  ({
    slug: "x",
    title: "X",
    kind: "content",
    brand: "default",
    format: "faceless-motion",
    aspectRatios: ["9:16"],
    captions: false,
    cast: [],
    scenes: [
      {
        narration: "hi",
        characters: [],
        sfx: [],
        transitionIn: "cut",
        transitionOut: "cut",
        ctaEndCard: false,
        ...scene,
      },
    ],
  }) as unknown as Episode;

describe("resolvedAssetPathsFor", () => {
  it("resolves a 3d/prerendered scene's assetPath to a public-relative path (via staticFile/toPublicPath)", () => {
    const episode = baseEpisode({
      id: "beat-1",
      visual: {
        mode: "3d",
        source: "prerendered",
        assetPath: "assets/3d/restaurant-test-scene/scene.mp4",
        cameraPreset: "dolly",
        lightingPreset: "studio",
      },
    });
    const out = resolvedAssetPathsFor("x", episode);
    expect(out["beat-1"]).toBeDefined();
    expect(path.isAbsolute(out["beat-1"])).toBe(false);
    expect(out["beat-1"]).toBe("assets/3d/restaurant-test-scene/scene.mp4");
  });

  it("resolves a product scene's assetPath to a public-relative path (pre-existing, working case)", () => {
    const episode = baseEpisode({
      id: "product-1",
      visual: {
        mode: "product",
        assetPath: "assets/products/widget.png",
        shotType: "hero",
      },
    });
    const out = resolvedAssetPathsFor("x", episode);
    expect(out["product-1"]).toBeDefined();
    expect(path.isAbsolute(out["product-1"])).toBe(false);
    expect(out["product-1"]).toBe("assets/products/widget.png");
  });

  it("documents the known, unfixed bug: a broll scene's assetPath still resolves to an absolute path", () => {
    const episode = baseEpisode({
      id: "broll-1",
      visual: {
        mode: "broll",
        assetPath: "assets/broll/clip.mp4",
        treatment: "cut",
      },
    });
    const out = resolvedAssetPathsFor("x", episode);
    expect(out["broll-1"]).toBeDefined();
    // Known bug (see CLAUDE.md's "Local media in Remotion" note): broll/diagram were
    // deliberately NOT fixed in this branch. If this assertion ever starts failing because
    // broll now resolves to a relative path, update this test — it will mean the bug was
    // fixed, not that something broke.
    expect(path.isAbsolute(out["broll-1"])).toBe(true);
  });
});
