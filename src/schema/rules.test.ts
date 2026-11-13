import { describe, expect, it } from "vitest";
import { validateEpisodeRules, type RuleContext } from "./rules";
import type { Episode } from "./episode";

const baseCtx: RuleContext = {
  projectRoot: "/project",
  cast: {},
  fps: 30,
  lipsyncDir: "/project/episodes/x/lipsync",
  captionsDir: "/project/episodes/x/captions",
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

  it("errors when captions are enabled but words.json is missing", () => {
    const episode = baseEpisode({
      captions: true,
      scenes: [
        {
          id: "s1",
          narration: "hi",
          visual: { mode: "text", background: "solid" },
          characters: [],
          sfx: [],
          transitionIn: "cut",
          transitionOut: "cut",
          ctaEndCard: false,
        } as unknown as Episode["scenes"][number],
      ],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("captions/words.json"))).toBe(true);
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
