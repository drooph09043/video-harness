import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateEpisodeRules, type RuleContext } from "./rules";
import type { Episode } from "./episode";

const baseCtx: RuleContext = {
  projectRoot: "/project",
  cast: {},
  fps: 30,
  lipsyncDir: "/project/episodes/x/lipsync",
  captionsDir: "/project/episodes/x/captions",
  // Intentionally a nonexistent path, same as the other fake dirs above: most tests rely on
  // `fileExists` returning false for paths that aren't really on disk. Tests that need to
  // simulate "tts has already run" create a real temp dir and override this field.
  audioDir: "/project/episodes/x/audio",
  brandLegalDisclaimers: [],
  musicLicenses: {},
  sfxLicenses: {},
  attributionsText: "",
};

const baseEpisode = (overrides: Partial<Episode>): Episode =>
  ({
    slug: "x",
    title: "X",
    kind: "content",
    brand: "default",
    format: "faceless-motion",
    aspectRatios: ["9:16"],
    captions: false,
    cast: [],
    scenes: [],
    ...overrides,
  }) as Episode;

describe("checkCaptionsExist", () => {
  it("is skipped when episode.captions is false", () => {
    const episode = baseEpisode({ captions: false, scenes: [] });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors).toEqual([]);
  });

  const narrationScene = {
    id: "s1",
    narration: "hi",
    visual: { mode: "text", background: "solid" },
    characters: [],
    sfx: [],
    transitionIn: "cut",
    transitionOut: "cut",
    ctaEndCard: false,
  } as unknown as Episode["scenes"][number];

  it("is skipped when no narration audio exists yet (fresh episode, tts hasn't run)", () => {
    // baseCtx.audioDir doesn't exist on disk, same as a freshly `new`'d episode or a fresh
    // clone before `tts` has ever run. The rule must not fire in that case.
    const episode = baseEpisode({ captions: true, scenes: [narrationScene] });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors).toEqual([]);
  });

  it("errors when captions are enabled, narration audio exists, but words.json is missing", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rules-test-audio-"));
    fs.writeFileSync(path.join(tmpDir, "s1.wav"), "fake audio");
    const episode = baseEpisode({ captions: true, scenes: [narrationScene] });
    const ctx: RuleContext = { ...baseCtx, audioDir: tmpDir };
    const { errors } = validateEpisodeRules(episode, ctx);
    expect(errors.some((e) => e.includes("captions/words.json"))).toBe(true);
  });

  it("errors cleanly when captions/words.json exists but is corrupt", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rules-test-audio-"));
    fs.writeFileSync(path.join(tmpDir, "s1.wav"), "fake audio");
    const captionsTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rules-test-captions-"));
    fs.writeFileSync(path.join(captionsTmpDir, "words.json"), "{ not valid json");
    const episode = baseEpisode({ captions: true, scenes: [narrationScene] });
    const ctx: RuleContext = { ...baseCtx, audioDir: tmpDir, captionsDir: captionsTmpDir };
    expect(() => validateEpisodeRules(episode, ctx)).not.toThrow();
    const { errors } = validateEpisodeRules(episode, ctx);
    expect(
      errors.some((e) => e.includes("captions/words.json exists but could not be parsed")),
    ).toBe(true);
  });
});

describe("checkHook", () => {
  const stubScene = (id: string, durationInFrames: number) =>
    ({
      id,
      durationInFrames,
      narration: "hi",
      visual: { mode: "text", background: "solid" },
      characters: [],
      sfx: [],
      transitionIn: "cut",
      transitionOut: "cut",
      ctaEndCard: false,
    }) as unknown as Episode["scenes"][number];

  it("errors on an ad episode whose hook variant runs past frame 60, checking ad.hookVariants rather than scenes[0]", () => {
    const episode = baseEpisode({
      kind: "ad",
      scenes: [stubScene("body-6", 40)],
      ad: {
        product: "Widget",
        audience: "everyone",
        keyMessage: "buy it",
        ctaText: "Buy now",
        cutLengths: [],
        hookVariants: [stubScene("hook-a", 70), stubScene("hook-b", 50)],
        disclaimers: [],
        claims: [],
      } as unknown as Episode["ad"],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes('hook variant "hook-a" runs past frame 60'))).toBe(true);
    expect(errors.some((e) => e.includes("hook-b"))).toBe(false);
    // scenes[0] ("body-6", 40 frames) must not be checked as if it were the hook.
    expect(errors.some((e) => e.includes("body-6"))).toBe(false);
  });

  it("passes an ad episode when every hook variant is at or under 60 frames", () => {
    const episode = baseEpisode({
      kind: "ad",
      scenes: [stubScene("body-6", 200)],
      ad: {
        product: "Widget",
        audience: "everyone",
        keyMessage: "buy it",
        ctaText: "Buy now",
        cutLengths: [],
        hookVariants: [stubScene("hook-a", 60), stubScene("hook-b", 45)],
        disclaimers: [],
        claims: [],
      } as unknown as Episode["ad"],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("hook"))).toBe(false);
  });

  it("keeps the existing content-episode behavior: checks scenes[0], not any ad field", () => {
    const tooLong = baseEpisode({
      kind: "content",
      scenes: [stubScene("hook", 70), stubScene("beat-1", 100)],
    });
    const { errors: tooLongErrors } = validateEpisodeRules(tooLong, baseCtx);
    expect(tooLongErrors.some((e) => e.includes('hook scene "hook" runs past frame 60'))).toBe(true);

    const fine = baseEpisode({
      kind: "content",
      scenes: [stubScene("hook", 60), stubScene("beat-1", 100)],
    });
    const { errors: fineErrors } = validateEpisodeRules(fine, baseCtx);
    expect(fineErrors.some((e) => e.includes("hook"))).toBe(false);
  });
});

describe("checkSfxAssetsExist", () => {
  it("errors when a resolved sfx src does not exist on disk", () => {
    const episode = baseEpisode({
      scenes: [
        {
          id: "s1",
          narration: "hi",
          visual: { mode: "text", background: "solid" },
          characters: [],
          sfx: [{ brief: "x", startFrame: 0, volume: 1, src: "assets/sfx/missing/does-not-exist.mp3" }],
          transitionIn: "cut",
          transitionOut: "cut",
          ctaEndCard: false,
        } as unknown as Episode["scenes"][number],
      ],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("does-not-exist.mp3"))).toBe(true);
  });

  it("passes when a cue has no src yet (not sourced)", () => {
    const episode = baseEpisode({
      scenes: [
        {
          id: "s1",
          narration: "hi",
          visual: { mode: "text", background: "solid" },
          characters: [],
          sfx: [{ brief: "x", startFrame: 0, volume: 1 }],
          transitionIn: "cut",
          transitionOut: "cut",
          ctaEndCard: false,
        } as unknown as Episode["scenes"][number],
      ],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors).toEqual([]);
  });
});

describe("checkAttribution", () => {
  it("errors when a CC-BY music track is used but not credited", () => {
    const episode = baseEpisode({
      music: { brief: "lofi", volume: 0.3, track: "lofi-track" },
      scenes: [],
    });
    const ctx: RuleContext = {
      ...baseCtx,
      musicLicenses: { "lofi-track": { commercialUseAllowed: true, attributionRequired: true } },
      attributionsText: "",
    };
    const { errors } = validateEpisodeRules(episode, ctx);
    expect(errors.some((e) => e.includes("lofi-track"))).toBe(true);
  });

  it("passes when the CC-BY track is credited in ATTRIBUTIONS.md", () => {
    const episode = baseEpisode({
      music: { brief: "lofi", volume: 0.3, track: "lofi-track" },
      scenes: [],
    });
    const ctx: RuleContext = {
      ...baseCtx,
      musicLicenses: { "lofi-track": { commercialUseAllowed: true, attributionRequired: true } },
      attributionsText: '- "lofi-track" — "Lofi Beat" by someone (Freesound #1, CC-BY)\n',
    };
    const { errors } = validateEpisodeRules(episode, ctx);
    expect(errors).toEqual([]);
  });

  it("passes for CC0 tracks with no attribution needed", () => {
    const episode = baseEpisode({
      music: { brief: "lofi", volume: 0.3, track: "lofi-track" },
      scenes: [],
    });
    const ctx: RuleContext = {
      ...baseCtx,
      musicLicenses: { "lofi-track": { commercialUseAllowed: true, attributionRequired: false } },
    };
    const { errors } = validateEpisodeRules(episode, ctx);
    expect(errors).toEqual([]);
  });
});

describe("check3dAssets", () => {
  const threeDScene = (overrides: Partial<Episode["scenes"][number]> = {}) =>
    ({
      id: "beat-1",
      narration: "hi",
      visual: {
        mode: "3d",
        source: "prerendered",
        assetPath: "assets/3d/test-scene/scene.mp4",
        cameraPreset: "dolly",
        lightingPreset: "studio",
      },
      characters: [],
      sfx: [],
      transitionIn: "cut",
      transitionOut: "cut",
      ctaEndCard: false,
      ...overrides,
    }) as unknown as Episode["scenes"][number];

  const writeMeta = (
    projectRoot: string,
    meta: { resolution: [number, number]; fps: number; frameCount: number },
  ) => {
    const assetDir = path.join(projectRoot, "assets", "3d", "test-scene");
    fs.mkdirSync(assetDir, { recursive: true });
    fs.writeFileSync(path.join(assetDir, "meta.json"), JSON.stringify(meta));
  };

  it("errors when the scene's durationInFrames doesn't match the asset's meta.json frameCount", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "rules-test-3d-"));
    writeMeta(tmpRoot, { resolution: [1080, 1920], fps: 30, frameCount: 100 });
    const episode = baseEpisode({
      aspectRatios: ["9:16"],
      scenes: [threeDScene({ durationInFrames: 372 })],
    });
    const ctx: RuleContext = { ...baseCtx, projectRoot: tmpRoot };
    const { errors } = validateEpisodeRules(episode, ctx);
    expect(
      errors.some(
        (e) =>
          e.includes('scene "beat-1"') &&
          e.includes("durationInFrames (372)") &&
          e.includes("frameCount (100)"),
      ),
    ).toBe(true);
  });

  it("passes when the scene's durationInFrames matches the asset's meta.json frameCount", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "rules-test-3d-"));
    writeMeta(tmpRoot, { resolution: [1080, 1920], fps: 30, frameCount: 372 });
    const episode = baseEpisode({
      aspectRatios: ["9:16"],
      scenes: [threeDScene({ durationInFrames: 372 })],
    });
    const ctx: RuleContext = { ...baseCtx, projectRoot: tmpRoot };
    const { errors } = validateEpisodeRules(episode, ctx);
    expect(errors.some((e) => e.includes("durationInFrames"))).toBe(false);
  });

  it("does not check duration when the scene has no durationInFrames set yet", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "rules-test-3d-"));
    writeMeta(tmpRoot, { resolution: [1080, 1920], fps: 30, frameCount: 100 });
    const episode = baseEpisode({
      aspectRatios: ["9:16"],
      scenes: [threeDScene()],
    });
    const ctx: RuleContext = { ...baseCtx, projectRoot: tmpRoot };
    const { errors } = validateEpisodeRules(episode, ctx);
    expect(errors.some((e) => e.includes("durationInFrames"))).toBe(false);
  });
});

describe("checkAdRules", () => {
  const adStubScene = (id: string, overrides: Partial<Episode["scenes"][number]> = {}) =>
    ({
      id,
      narration: "hi",
      visual: { mode: "text", background: "solid" },
      characters: [],
      sfx: [],
      transitionIn: "cut",
      transitionOut: "cut",
      ctaEndCard: false,
      durationInFrames: 60,
      cuts: [6],
      ...overrides,
    }) as unknown as Episode["scenes"][number];

  const baseAd = {
    product: "Widget",
    audience: "everyone",
    keyMessage: "buy it",
    ctaText: "Buy now",
    cutLengths: [6],
    hookVariants: [adStubScene("hook-a"), adStubScene("hook-b")],
    disclaimers: [],
    claims: [],
  } as unknown as Episode["ad"];

  it("errors with a 'not sourced yet' message when an ad's music brief has no track", () => {
    const episode = baseEpisode({
      kind: "ad",
      music: { brief: "chill lofi", volume: 0.3 } as unknown as Episode["music"],
      scenes: [adStubScene("body-6", { ctaEndCard: true })],
      ad: baseAd,
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(
      errors.some(
        (e) => e.includes("chill lofi") && e.includes("has not been sourced yet"),
      ),
    ).toBe(true);
    expect(errors.some((e) => e.includes("is not licensed for commercial use"))).toBe(false);
  });

  it("errors with a licensing message once the track is sourced but not commercially licensed", () => {
    const episode = baseEpisode({
      kind: "ad",
      music: { brief: "chill lofi", volume: 0.3, track: "chill-lofi-beat" },
      scenes: [adStubScene("body-6", { ctaEndCard: true })],
      ad: baseAd,
    });
    const ctx: RuleContext = {
      ...baseCtx,
      musicLicenses: { "chill-lofi-beat": { commercialUseAllowed: false, attributionRequired: false } },
    };
    const { errors } = validateEpisodeRules(episode, ctx);
    expect(errors.some((e) => e.includes("chill-lofi-beat") && e.includes("not licensed"))).toBe(true);
    expect(errors.some((e) => e.includes("has not been sourced yet"))).toBe(false);
  });

  it("passes once the track is sourced and commercially licensed", () => {
    const episode = baseEpisode({
      kind: "ad",
      music: { brief: "chill lofi", volume: 0.3, track: "chill-lofi-beat" },
      scenes: [adStubScene("body-6", { ctaEndCard: true })],
      ad: baseAd,
    });
    const ctx: RuleContext = {
      ...baseCtx,
      musicLicenses: { "chill-lofi-beat": { commercialUseAllowed: true, attributionRequired: false } },
    };
    const { errors } = validateEpisodeRules(episode, ctx);
    expect(errors.some((e) => e.includes("licensed") || e.includes("sourced"))).toBe(false);
  });
});

describe("checkDuration", () => {
  const durationScene = (
    id: string,
    durationInFrames: number | undefined,
  ) =>
    ({
      id,
      narration: "hi",
      visual: { mode: "text", background: "solid" },
      characters: [],
      sfx: [],
      transitionIn: "cut",
      transitionOut: "cut",
      ctaEndCard: false,
      durationInFrames,
    }) as unknown as Episode["scenes"][number];

  it("warns (without erroring) when not every scene has a known durationInFrames yet", () => {
    const episode = baseEpisode({
      kind: "content",
      scenes: [durationScene("hook", 60), durationScene("beat-1", undefined)],
    });
    const { errors, warnings } = validateEpisodeRules(episode, baseCtx);
    expect(
      warnings.some((w) => w.includes("duration check skipped") && w.includes("run `tts`")),
    ).toBe(true);
    // A skipped check must not also fail validate.
    expect(errors.some((e) => e.includes("30-60s"))).toBe(false);
  });

  it("does not warn when every scene already has a known durationInFrames", () => {
    const episode = baseEpisode({
      kind: "content",
      scenes: [durationScene("hook", 60), durationScene("beat-1", 900)],
    });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("duration check skipped"))).toBe(false);
  });
});
