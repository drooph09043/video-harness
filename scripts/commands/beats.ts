import fs from "node:fs";
import path from "node:path";
import { episodeSchema, resolveBeats, type Episode } from "../../src/schema";
import { captionsDir } from "../lib/paths";
import { readStoryboard, writeStoryboard } from "../lib/storyboard";

/** Default action -> SFX brief. `reveal` and `emphasize` are silent by default — an author
 *  opts in per-beat via `sfxBrief`. See docs/superpowers/plans/2026-11-29-phase1-beat-engine.md
 *  for why `emphasize` isn't audible by default (busyness at ~20-25 beats/episode). */
const DEFAULT_SFX: Partial<Record<string, { brief: string; volume: number }>> = {
  swap: { brief: "soft whoosh transition", volume: 0.6 },
};

type RawWords = Record<string, { text: string; start: number; end: number }[]>;

const loadWordsRaw = (slug: string): RawWords => {
  const wordsPath = path.join(captionsDir(slug), "words.json");
  if (!fs.existsSync(wordsPath)) return {};
  return JSON.parse(fs.readFileSync(wordsPath, "utf8")) as RawWords;
};

export const beats = (slug: string): boolean => {
  const wordsPath = path.join(captionsDir(slug), "words.json");
  if (!fs.existsSync(wordsPath)) {
    console.log(`beats ${slug}: SKIPPED — no captions/words.json yet, run \`captions\` first`);
    return true;
  }

  const parsed = episodeSchema.safeParse(readStoryboard(slug));
  if (!parsed.success) {
    console.log(`beats ${slug}: FAILED — storyboard does not validate, run \`validate\` first`);
    return false;
  }
  const episode: Episode = parsed.data;
  const rawWords = loadWordsRaw(slug);
  let changed = false;

  for (const scene of episode.scenes) {
    if (!scene.beats.length) continue;

    const sceneWords = (rawWords[scene.id] ?? []).map((w) => ({
      text: w.text,
      startFrame: Math.round(w.start * 30),
      endFrame: Math.round(w.end * 30),
    }));
    const resolved = resolveBeats(scene.beats, sceneWords);

    // Drop every existing generated cue; keep hand-authored cues (fromBeat unset) untouched.
    const handAuthored = scene.sfx.filter((cue) => !cue.fromBeat);
    const generated: typeof scene.sfx = [];

    for (const beat of resolved) {
      const original = scene.beats[beat.index];
      if (!original || original.sfx === false) continue;

      const brief = original.sfxBrief ?? DEFAULT_SFX[beat.action]?.brief;
      if (!brief) continue;

      const nearDuplicate = handAuthored.some(
        (cue) => cue.brief === brief && Math.abs(cue.startFrame - beat.frame) <= 3,
      );
      if (nearDuplicate) continue;

      generated.push({
        brief,
        startFrame: beat.frame,
        volume: original.sfxBrief ? 1 : DEFAULT_SFX[beat.action]?.volume ?? 1,
        fromBeat: String(beat.index),
      });
    }

    const nextSfx = [...handAuthored, ...generated].sort(
      (a, b) => a.startFrame - b.startFrame,
    );
    if (JSON.stringify(nextSfx) !== JSON.stringify(scene.sfx)) {
      scene.sfx = nextSfx;
      changed = true;
      console.log(`beats ${slug}: scene "${scene.id}" -> ${generated.length} generated sfx cue(s)`);
    }
  }

  if (changed) writeStoryboard(slug, episode);
  console.log(`beats ${slug}: done`);
  return true;
};
