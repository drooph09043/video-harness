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

describe("checkBeatAnchors", () => {
  const sceneWithBeats = (beats: unknown[], narration = "send the request now") => ({
    id: "s1",
    narration,
    visual: { mode: "text", background: "solid" },
    characters: [],
    sfx: [],
    beats,
    transitionIn: "cut",
    transitionOut: "cut",
    ctaEndCard: false,
  }) as unknown as Episode["scenes"][number];

  it("errors when a word anchor does not appear in the scene's narration", () => {
    const episode = baseEpisode({
      scenes: [sceneWithBeats([{ at: "word:banana", action: "emphasize", offsetFrames: 0, sfx: true }])],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("banana") && e.includes("does not appear"))).toBe(true);
  });

  it("errors when a word anchor has no narration to match against", () => {
    const episode = baseEpisode({
      scenes: [sceneWithBeats([{ at: "word:request", action: "emphasize", offsetFrames: 0, sfx: true }], "")],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("needs narration"))).toBe(true);
  });

  it("errors when #n exceeds the occurrences in the narration", () => {
    const episode = baseEpisode({
      scenes: [
        sceneWithBeats([{ at: "word:the#5", action: "emphasize", offsetFrames: 0, sfx: true }], "the cat and the dog"),
      ],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("occurrence 5"))).toBe(true);
  });

  it("passes a word anchor that matches the narration, when no transcript exists yet", () => {
    const episode = baseEpisode({
      scenes: [sceneWithBeats([{ at: "word:request", action: "emphasize", offsetFrames: 0, sfx: true }])],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors).toEqual([]);
  });

  it("errors with nearest-word suggestions when the real transcript doesn't match", () => {
    const captionsTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rules-test-beats-captions-"));
    fs.writeFileSync(
      path.join(captionsTmpDir, "words.json"),
      JSON.stringify({
        s1: [
          { text: "send", start: 0, end: 0.3 },
          { text: "the", start: 0.3, end: 0.4 },
          { text: "request", start: 0.4, end: 0.8 },
          { text: "soon.", start: 0.8, end: 1.1 },
        ],
      }),
    );
    const episode = baseEpisode({
      scenes: [sceneWithBeats([{ at: "word:now", action: "emphasize", offsetFrames: 0, sfx: true }], "send the request now")],
    });
    const ctx: RuleContext = { ...baseCtx, captionsDir: captionsTmpDir };
    const { errors } = validateEpisodeRules(episode, ctx);
    expect(errors.some((e) => e.includes("does not match the real transcript"))).toBe(true);
  });
});

describe("checkBeatCoverage", () => {
  const sceneWithBeats = (beats: unknown[], extra: Record<string, unknown> = {}) => ({
    id: "s1",
    narration: "send the request now",
    visual: { mode: "text", background: "solid" },
    characters: [],
    sfx: [],
    beats,
    transitionIn: "cut",
    transitionOut: "cut",
    ctaEndCard: false,
    ...extra,
  }) as unknown as Episode["scenes"][number];

  it("does not warn on a camera action on a renderable template (Phase 2 gave it a real renderer)", () => {
    const episode = baseEpisode({
      scenes: [sceneWithBeats([{ at: "word:request", action: "camera", offsetFrames: 0, sfx: true }])],
    });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("Phase 2"))).toBe(false);
  });

  it("warns when beats are declared on a template with no beat renderer", () => {
    const episode = baseEpisode({
      scenes: [
        {
          id: "s1",
          narration: "send the request now",
          visual: { mode: "chart", chartType: "bar", data: [{ label: "a", value: 1 }] },
          characters: [],
          sfx: [],
          beats: [{ at: "word:request", action: "emphasize", offsetFrames: 0, sfx: true }],
          transitionIn: "cut",
          transitionOut: "cut",
          ctaEndCard: false,
        } as unknown as Episode["scenes"][number],
      ],
    });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("no beat renderer"))).toBe(true);
  });

  it("warns when a reveal/swap beat's text is longer than 5 words", () => {
    const episode = baseEpisode({
      scenes: [
        sceneWithBeats([
          { at: "word:request", action: "swap", text: "this is way too many words here", offsetFrames: 0, sfx: true },
        ]),
      ],
    });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("longer than 5 words"))).toBe(true);
  });

  it("warns on an un-indexed anchor that matches more than one word", () => {
    const episode = baseEpisode({
      scenes: [
        sceneWithBeats([{ at: "word:the", action: "emphasize", offsetFrames: 0, sfx: true }], {
          narration: "the cat and the dog",
        }),
      ],
    });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("add #n to be explicit"))).toBe(true);
  });

  it("warns when a beat-renderable scene over 45 frames has zero beats", () => {
    const episode = baseEpisode({
      scenes: [sceneWithBeats([], { durationInFrames: 90 })],
    });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("holds for") && w.includes("no beats"))).toBe(true);
  });

  it("does not warn about a short beat-less scene", () => {
    const episode = baseEpisode({
      scenes: [sceneWithBeats([], { durationInFrames: 30 })],
    });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("holds for"))).toBe(false);
  });

  it("warns when a generated sfx cue's startFrame is stale relative to the current resolution", () => {
    const captionsTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rules-test-beats-stale-"));
    fs.writeFileSync(
      path.join(captionsTmpDir, "words.json"),
      JSON.stringify({
        s1: [
          { text: "send", start: 0, end: 0.3 },
          { text: "the", start: 0.3, end: 0.4 },
          { text: "request", start: 0.4, end: 0.8 },
          { text: "now.", start: 0.8, end: 1.1 },
        ],
      }),
    );
    const episode = baseEpisode({
      scenes: [
        sceneWithBeats(
          [{ at: "word:request", action: "swap", text: "API", offsetFrames: 0, sfx: true }],
          {
            durationInFrames: 90,
            sfx: [{ brief: "soft whoosh transition", startFrame: 999, volume: 0.6, fromBeat: "0" }],
          },
        ),
      ],
    });
    const ctx: RuleContext = { ...baseCtx, captionsDir: captionsTmpDir };
    const { warnings } = validateEpisodeRules(episode, ctx);
    expect(warnings.some((w) => w.includes("stale") && w.includes("re-run"))).toBe(true);
  });
});

describe("checkCameraBeats", () => {
  const camScene = (beats: unknown[], extra: Record<string, unknown> = {}) => ({
    id: "s1",
    narration: "send the request now and wait",
    visual: { mode: "text", background: "solid" },
    characters: [],
    sfx: [],
    beats,
    transitionIn: "cut",
    transitionOut: "cut",
    ctaEndCard: false,
    ...extra,
  }) as unknown as Episode["scenes"][number];

  it("errors when a camera beat is on a mode with no CameraStage", () => {
    const episode = baseEpisode({
      scenes: [
        {
          id: "s1",
          narration: "send the request now",
          visual: { mode: "product", assetPath: "a.png" },
          characters: [],
          sfx: [],
          beats: [{ at: "word:request", action: "camera", offsetFrames: 0, sfx: false }],
          transitionIn: "cut",
          transitionOut: "cut",
          ctaEndCard: false,
        } as unknown as Episode["scenes"][number],
      ],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("no camera renderer"))).toBe(true);
  });

  it("warns when more than 4 camera beats fire in one scene", () => {
    const beats = ["request", "now", "wait"].map((w) => ({
      at: `word:${w}`,
      action: "camera",
      offsetFrames: 0,
      sfx: false,
    }));
    const episode = baseEpisode({
      scenes: [camScene([...beats, ...beats])],
    });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("handheld wobble"))).toBe(true);
  });

  it("warns when two camera beats resolve less than MOVE_FRAMES apart", () => {
    const captionsTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rules-test-camera-"));
    fs.writeFileSync(
      path.join(captionsTmpDir, "words.json"),
      JSON.stringify({
        s1: [
          { text: "send", start: 0, end: 0.3 },
          { text: "the", start: 0.3, end: 0.4 },
          { text: "request", start: 0.4, end: 0.8 },
          { text: "now", start: 0.5, end: 0.9 },
        ],
      }),
    );
    const episode = baseEpisode({
      scenes: [
        camScene([
          { at: "word:request", action: "camera", offsetFrames: 0, sfx: false },
          { at: "word:now", action: "camera", offsetFrames: 0, sfx: false },
        ]),
      ],
    });
    const ctx: RuleContext = { ...baseCtx, captionsDir: captionsTmpDir };
    const { warnings } = validateEpisodeRules(episode, ctx);
    expect(warnings.some((w) => w.includes("interrupts the first"))).toBe(true);
  });

  it("warns when a camera beat resolves within MOVE_FRAMES of the scene end", () => {
    const captionsTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rules-test-camera-end-"));
    fs.writeFileSync(
      path.join(captionsTmpDir, "words.json"),
      JSON.stringify({
        s1: [{ text: "now", start: 2.9, end: 3.0 }],
      }),
    );
    const episode = baseEpisode({
      scenes: [camScene([{ at: "word:now", action: "camera", offsetFrames: 0, sfx: false }], { durationInFrames: 95 })],
    });
    const ctx: RuleContext = { ...baseCtx, captionsDir: captionsTmpDir };
    const { warnings } = validateEpisodeRules(episode, ctx);
    expect(warnings.some((w) => w.includes("never completes"))).toBe(true);
  });
});

describe("checkDepthCoverage", () => {
  it("warns when depthField is off with no background and a long duration", () => {
    const episode = baseEpisode({
      scenes: [
        {
          id: "s1",
          narration: "hello there",
          visual: { mode: "text", background: "solid", depthField: "off" },
          characters: [],
          sfx: [],
          beats: [],
          transitionIn: "cut",
          transitionOut: "cut",
          ctaEndCard: false,
          durationInFrames: 90,
        } as unknown as Episode["scenes"][number],
      ],
    });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("will score as static"))).toBe(true);
  });

  it("does not warn when depthField is auto", () => {
    const episode = baseEpisode({
      scenes: [
        {
          id: "s1",
          narration: "hello there",
          visual: { mode: "text", background: "solid", depthField: "auto" },
          characters: [],
          sfx: [],
          beats: [],
          transitionIn: "cut",
          transitionOut: "cut",
          ctaEndCard: false,
          durationInFrames: 90,
        } as unknown as Episode["scenes"][number],
      ],
    });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("will score as static"))).toBe(false);
  });
});

describe("checkTransitions", () => {
  const scene = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    narration: "hello there",
    visual: { mode: "text", background: "solid" },
    characters: [],
    sfx: [],
    beats: [],
    transitionIn: "cut",
    transitionOut: "cut",
    ctaEndCard: false,
    durationInFrames: 90,
    ...extra,
  }) as unknown as Episode["scenes"][number];

  it("warns when the last scene's transitionOut is whip", () => {
    const episode = baseEpisode({ scenes: [scene("s1", { transitionOut: "whip" })] });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("nothing follows to catch the whip"))).toBe(true);
  });

  it("warns on a half-whip boundary", () => {
    const episode = baseEpisode({
      scenes: [scene("s1", { transitionOut: "whip" }), scene("s2", { transitionIn: "fade" })],
    });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("unmotivated half-whip"))).toBe(true);
  });

  it("does not warn on a matched whip boundary", () => {
    const episode = baseEpisode({
      scenes: [
        scene("s1", { transitionOut: "whip" }),
        scene("s2", { transitionIn: "whip", transitionOut: "cut" }),
      ],
    });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("half-whip"))).toBe(false);
  });

  it("warns when a non-cut transitionOut is used on a very short scene", () => {
    const episode = baseEpisode({
      scenes: [scene("s1", { transitionOut: "fade", durationInFrames: 20 })],
    });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("eats a third of the scene"))).toBe(true);
  });
});

describe("checkFlowScenes", () => {
  const flowScene = (overrides: Record<string, unknown> = {}) => ({
    id: "s1",
    narration: "send the request now",
    visual: {
      mode: "flow",
      nodes: [
        { id: "app", label: "APP", x: 0.5, y: 0.1, shape: "rounded", tone: "primary" },
        { id: "door", label: "DOOR", x: 0.5, y: 0.8, shape: "cloud", tone: "neutral" },
      ],
      edges: [{ id: "get", from: "app", to: "door", curve: 0.2, kind: "request" }],
      depthField: "auto",
      backgroundTreatment: "still",
      ...overrides,
    },
    characters: [],
    sfx: [],
    beats: [],
    transitionIn: "cut",
    transitionOut: "cut",
    ctaEndCard: false,
    durationInFrames: 90,
  }) as unknown as Episode["scenes"][number];

  it("errors on an edge referencing an unknown node", () => {
    const episode = baseEpisode({
      scenes: [
        flowScene({
          edges: [{ id: "get", from: "app", to: "missing", curve: 0.2, kind: "request" }],
        }),
      ],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("unknown node") && e.includes("missing"))).toBe(true);
  });

  it("errors on duplicate node ids", () => {
    const episode = baseEpisode({
      scenes: [
        flowScene({
          nodes: [
            { id: "app", label: "A", x: 0.1, y: 0.1, shape: "rounded", tone: "neutral" },
            { id: "app", label: "B", x: 0.9, y: 0.9, shape: "rounded", tone: "neutral" },
          ],
        }),
      ],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("duplicate node id"))).toBe(true);
  });

  it("errors on an edge with from === to", () => {
    const episode = baseEpisode({
      scenes: [flowScene({ edges: [{ id: "get", from: "app", to: "app", curve: 0, kind: "request" }] })],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("from === to"))).toBe(true);
  });

  it("errors on a move beat targeting a node instead of an edge", () => {
    const episode = baseEpisode({
      scenes: [flowScene({})].map((s) => ({
        ...s,
        beats: [{ at: "word:request", action: "move", text: "node:app", offsetFrames: 0, sfx: false }],
      })),
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("must target an edge"))).toBe(true);
  });

  it("errors on a swap beat targeting an address", () => {
    const episode = baseEpisode({
      scenes: [flowScene({})].map((s) => ({
        ...s,
        beats: [{ at: "word:request", action: "swap", text: "edge:get", offsetFrames: 0, sfx: false }],
      })),
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("did you mean move or reveal"))).toBe(true);
  });

  it("warns on a node with no edge", () => {
    const episode = baseEpisode({
      scenes: [
        flowScene({
          nodes: [
            { id: "app", label: "A", x: 0.1, y: 0.1, shape: "rounded", tone: "neutral" },
            { id: "door", label: "D", x: 0.9, y: 0.9, shape: "rounded", tone: "neutral" },
            { id: "orphan", label: "O", x: 0.5, y: 0.5, shape: "rounded", tone: "neutral" },
          ],
          edges: [{ id: "get", from: "app", to: "door", curve: 0.2, kind: "request" }],
        }),
      ],
    });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes('"orphan"') && w.includes("no edge"))).toBe(true);
  });

  it("warns when there are no move beats at all", () => {
    const episode = baseEpisode({ scenes: [flowScene({})] });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("only ambient traffic"))).toBe(true);
  });
});

describe("checkVectorSpaceScenes", () => {
  const vsScene = (overrides: Record<string, unknown> = {}) => ({
    id: "s1",
    narration: "the relevant document gets pulled",
    visual: {
      mode: "vector-space",
      points: [{ id: "relevant", label: "DOC", cluster: "near" }],
      cloudCount: 260,
      k: 1,
      query: {},
      depthField: "auto",
      ...overrides,
    },
    characters: [],
    sfx: [],
    beats: [],
    transitionIn: "cut",
    transitionOut: "cut",
    ctaEndCard: false,
    durationInFrames: 200,
  }) as unknown as Episode["scenes"][number];

  it("errors when k exceeds the number of named points", () => {
    const episode = baseEpisode({ scenes: [vsScene({ k: 5 })] });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("glow can never reach k"))).toBe(true);
  });

  it("errors on a move beat targeting an unknown point", () => {
    const episode = baseEpisode({
      scenes: [vsScene({})].map((s) => ({
        ...s,
        beats: [{ at: "word:pulled", action: "move", text: "point:missing", offsetFrames: 0, sfx: false }],
      })),
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("unknown point"))).toBe(true);
  });

  it("accepts a move beat targeting origin", () => {
    const episode = baseEpisode({
      scenes: [vsScene({})].map((s) => ({
        ...s,
        beats: [{ at: "word:pulled", action: "move", text: "origin", offsetFrames: 0, sfx: false }],
      })),
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("must target a point"))).toBe(false);
  });

  it("warns when cloudCount is too sparse for a long scene", () => {
    const episode = baseEpisode({ scenes: [vsScene({ cloudCount: 80 })] });
    const { warnings } = validateEpisodeRules(episode, baseCtx);
    expect(warnings.some((w) => w.includes("too sparse"))).toBe(true);
  });
});

describe("checkMoveBeats", () => {
  it("errors when a move beat is on a mode with no move renderer", () => {
    const episode = baseEpisode({
      scenes: [
        {
          id: "s1",
          narration: "hi there",
          visual: { mode: "text", background: "solid", depthField: "auto" },
          characters: [],
          sfx: [],
          beats: [{ at: "word:hi", action: "move", text: "node:x", offsetFrames: 0, sfx: false }],
          transitionIn: "cut",
          transitionOut: "cut",
          ctaEndCard: false,
        } as unknown as Episode["scenes"][number],
      ],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("no move renderer"))).toBe(true);
  });
});

describe("checkCountBeats", () => {
  const countScene = (mode: string, visual: Record<string, unknown>) =>
    baseEpisode({
      scenes: [
        {
          id: "s1",
          narration: "about two hundred milliseconds",
          visual: { mode, ...visual },
          characters: [],
          sfx: [],
          beats: [
            { at: "word:hundred", action: "count", text: "200 ms", offsetFrames: 0, sfx: true },
          ],
          transitionIn: "cut",
          transitionOut: "cut",
          ctaEndCard: false,
        } as unknown as Episode["scenes"][number],
      ],
    });

  it("accepts a count beat on a camera-wrapped mode", () => {
    const { errors } = validateEpisodeRules(
      countScene("chart", { chartType: "bar", data: [], annotations: [], depthField: "auto" }),
      baseCtx,
    );
    expect(errors.some((e) => e.includes("no count renderer"))).toBe(false);
  });

  it("errors on a count beat on a mode with no camera rig to hang the plate on", () => {
    const { errors } = validateEpisodeRules(
      countScene("broll", { assetPath: "a.mp4", treatment: "cut" }),
      baseCtx,
    );
    expect(errors.some((e) => e.includes("no count renderer"))).toBe(true);
  });

  it("does not warn about a missing beat renderer for a count beat", () => {
    const { warnings } = validateEpisodeRules(
      countScene("chart", { chartType: "bar", data: [], annotations: [], depthField: "auto" }),
      baseCtx,
    );
    expect(warnings.some((w) => w.includes("no beat renderer"))).toBe(false);
  });
});

describe("checkTerminalScenes", () => {
  const terminalEpisode = (
    visual: Record<string, unknown>,
    beats: Record<string, unknown>[] = [],
  ) =>
    baseEpisode({
      scenes: [
        {
          id: "s1",
          narration: "it sends a request in the same shape",
          visual: {
            mode: "terminal",
            typeSpeedCps: 28,
            title: "request",
            highlights: [],
            backgroundTreatment: "still",
            depthField: "auto",
            ...visual,
          },
          characters: [],
          sfx: [],
          beats,
          transitionIn: "cut",
          transitionOut: "cut",
          ctaEndCard: false,
        } as unknown as Episode["scenes"][number],
      ],
    });

  const lines = [
    { id: "req", text: "POST /orders", kind: "prompt" },
    { id: "body", text: '{ "qty": 1 }', kind: "output" },
  ];

  it("no longer errors that terminal has no renderer", () => {
    const { errors } = validateEpisodeRules(terminalEpisode({ lines }), baseCtx);
    expect(errors.some((e) => e.includes("no renderer yet"))).toBe(false);
  });

  it("errors on a duplicate line id", () => {
    const { errors } = validateEpisodeRules(
      terminalEpisode({
        lines: [
          { id: "req", text: "GET /a", kind: "prompt" },
          { id: "req", text: "GET /b", kind: "prompt" },
        ],
      }),
      baseCtx,
    );
    expect(errors.some((e) => e.includes('duplicate line id "req"'))).toBe(true);
  });

  it("errors on a line too long to stay legible at 9:16", () => {
    const { errors } = validateEpisodeRules(
      terminalEpisode({ lines: [{ id: "req", text: "x".repeat(70), kind: "output" }] }),
      baseCtx,
    );
    expect(errors.some((e) => e.includes("stops being readable"))).toBe(true);
  });

  it("warns, rather than errors, on a line that is merely uncomfortable", () => {
    const { errors, warnings } = validateEpisodeRules(
      terminalEpisode({ lines: [{ id: "req", text: "x".repeat(50), kind: "output" }] }),
      baseCtx,
    );
    expect(errors.some((e) => e.includes("stops being readable"))).toBe(false);
    expect(warnings.some((w) => w.includes("reads comfortably on a phone"))).toBe(true);
  });

  it("errors when a highlight names a line that does not exist", () => {
    const { errors } = validateEpisodeRules(
      terminalEpisode({
        lines,
        highlights: [{ id: "h1", line: "nope", from: 0, to: 4 }],
      }),
      baseCtx,
    );
    expect(errors.some((e) => e.includes('unknown line "nope"'))).toBe(true);
  });

  it("errors when a highlight range runs past the end of its line", () => {
    const { errors } = validateEpisodeRules(
      terminalEpisode({
        lines,
        highlights: [{ id: "h1", line: "req", from: 0, to: 99 }],
      }),
      baseCtx,
    );
    expect(errors.some((e) => e.includes("only 12 characters long"))).toBe(true);
  });

  it("errors when a highlight range is inverted", () => {
    const { errors } = validateEpisodeRules(
      terminalEpisode({
        lines,
        highlights: [{ id: "h1", line: "req", from: 8, to: 4 }],
      }),
      baseCtx,
    );
    expect(errors.some((e) => e.includes("must cover at least one character"))).toBe(true);
  });

  it("errors when a beat targets an unknown line", () => {
    const { errors } = validateEpisodeRules(
      terminalEpisode({ lines }, [
        { at: "frame:10", action: "reveal", text: "line:nope", offsetFrames: 0, sfx: true },
      ]),
      baseCtx,
    );
    expect(errors.some((e) => e.includes('unknown line "nope"'))).toBe(true);
  });

  it("errors when a beat uses flow vocabulary on a terminal scene", () => {
    const { errors } = validateEpisodeRules(
      terminalEpisode({ lines }, [
        { at: "frame:10", action: "reveal", text: "node:api", offsetFrames: 0, sfx: true },
      ]),
      baseCtx,
    );
    expect(errors.some((e) => e.includes("not terminal"))).toBe(true);
  });

  it("errors when emphasize addresses a line instead of a highlight", () => {
    const { errors } = validateEpisodeRules(
      terminalEpisode({ lines }, [
        { at: "word:request", action: "emphasize", text: "line:req", offsetFrames: 0, sfx: true },
      ]),
      baseCtx,
    );
    expect(errors.some((e) => e.includes("address a highlight:<id> instead"))).toBe(true);
  });

  it("errors when reveal addresses a highlight instead of a line", () => {
    const { errors } = validateEpisodeRules(
      terminalEpisode(
        { lines, highlights: [{ id: "h1", line: "req", from: 0, to: 4 }] },
        [{ at: "frame:10", action: "reveal", text: "highlight:h1", offsetFrames: 0, sfx: true }],
      ),
      baseCtx,
    );
    expect(errors.some((e) => e.includes("a highlight appears on emphasize"))).toBe(true);
  });

  it("warns about a highlight that no beat ever emphasizes", () => {
    const { warnings } = validateEpisodeRules(
      terminalEpisode({ lines, highlights: [{ id: "h1", line: "req", from: 0, to: 4 }] }),
      baseCtx,
    );
    expect(warnings.some((w) => w.includes("it will never be drawn"))).toBe(true);
  });

  it("warns when no reveal beat lands a line on a word", () => {
    const { warnings } = validateEpisodeRules(terminalEpisode({ lines }), baseCtx);
    expect(warnings.some((w) => w.includes("types itself straight through"))).toBe(true);
  });

  it("does not warn that terminal has no beat renderer — it has a kicker line", () => {
    const { warnings } = validateEpisodeRules(
      terminalEpisode({ lines }, [
        { at: "word:request", action: "emphasize", offsetFrames: 0, sfx: true },
      ]),
      baseCtx,
    );
    expect(warnings.some((w) => w.includes("no beat renderer"))).toBe(false);
  });
});
