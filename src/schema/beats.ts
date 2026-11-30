import { z } from "zod";
import { cameraTargetSchema, CAMERA_TARGETS_LIST } from "./camera";

export const beatActionSchema = z.enum(["reveal", "swap", "emphasize", "camera", "move"]);
export type BeatAction = z.infer<typeof beatActionSchema>;

export type BeatTarget =
  | { kind: "node"; id: string }
  | { kind: "edge"; id: string }
  | { kind: "point"; id: string }
  | { kind: "reserved"; word: "origin" | "status" }
  | { kind: "text"; text: string };

const ADDRESS_RE = /^(node|edge|point):([a-z0-9][a-z0-9-]*)$/;

/** "node:api" -> { kind: "node", id: "api" }. Anything that doesn't match the prefix form (or
 *  one of the two reserved bare words) is returned as { kind: "text" } verbatim, so every
 *  Phase 1/2 beat's `text` parses unchanged — no existing beat contains a colon. */
export const parseBeatTarget = (text: string): BeatTarget => {
  const match = ADDRESS_RE.exec(text);
  if (match) {
    const kind = match[1] as "node" | "edge" | "point";
    return { kind, id: match[2] };
  }
  if (text === "origin" || text === "status") {
    return { kind: "reserved", word: text };
  }
  return { kind: "text", text };
};

export const sceneBeatSchema = z
  .object({
    /** Anchor: "word:<text>", "word:<text>#<n>" (1-based nth occurrence), or "frame:<n>". */
    at: z.string().regex(/^(word:[^#\s]+(#[1-9]\d*)?|frame:\d+)$/),
    action: beatActionSchema,
    /** reveal/swap: the fragment to put on screen. emphasize: defaults to the anchor word. */
    text: z.string().optional(),
    /** Added to the resolved frame; negative lands the beat just before the word. */
    offsetFrames: z.number().int().default(0),
    /** false suppresses this action's default auto-SFX (see scripts/commands/beats.ts). */
    sfx: z.boolean().default(true),
    /** Overrides the default brief, and gives sound to an action that has no default. */
    sfxBrief: z.string().optional(),
  })
  .superRefine((beat, ctx) => {
    if ((beat.action === "reveal" || beat.action === "swap") && !beat.text) {
      ctx.addIssue({
        code: "custom",
        path: ["text"],
        message: `beat action "${beat.action}" needs \`text\``,
      });
    }
    if (beat.action === "emphasize" && !beat.at.startsWith("word:")) {
      ctx.addIssue({
        code: "custom",
        path: ["at"],
        message:
          "emphasize beats need a word: anchor (there is no word to emphasize at a bare frame)",
      });
    }
    if (
      beat.action === "camera" &&
      beat.text &&
      !cameraTargetSchema.safeParse(beat.text).success
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["text"],
        message: `camera beat target "${beat.text}" is not one of: ${CAMERA_TARGETS_LIST}`,
      });
    }
    if (beat.action === "move" && !beat.text) {
      ctx.addIssue({
        code: "custom",
        path: ["text"],
        message:
          'beat action "move" needs `text` naming what moves (e.g. "edge:req", "point:relevant")',
      });
    }
    if (beat.action === "move" && beat.text && parseBeatTarget(beat.text).kind === "text") {
      ctx.addIssue({
        code: "custom",
        path: ["text"],
        message: `move target "${beat.text}" is not an address — use node:/edge:/point:<id> or "origin"`,
      });
    }
  });
export type SceneBeat = z.infer<typeof sceneBeatSchema>;

/** Structurally compatible with CaptionWord from src/components/captions/Caption.tsx. */
export type TimedWord = { text: string; startFrame: number; endFrame: number };

export type ResolvedBeat = {
  action: BeatAction;
  /** Scene-local frame, clamped to >= 0. */
  frame: number;
  /** reveal/swap: the fragment. emphasize: the anchor word (normalized form of `text` if given). */
  text: string;
  /** Index in scene.beats — stable React key, and the auto-SFX cue's `fromBeat` tag. */
  index: number;
};

/**
 * Lowercases and strips leading/trailing non-letter/digit characters. Keeps internal
 * apostrophes and hyphens, so "  model's." -> "model's" and "end-to-end," -> "end-to-end".
 * Unicode-aware so Devanagari and accented text survive.
 */
export const normalizeWord = (raw: string): string =>
  raw
    .trim()
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .replace(/[^\p{L}\p{N}]+$/u, "");

export type ParsedAnchor =
  | { kind: "word"; word: string; occurrence: number }
  | { kind: "frame"; frame: number };

export const parseAnchor = (at: string): ParsedAnchor => {
  if (at.startsWith("frame:")) {
    return { kind: "frame", frame: Number.parseInt(at.slice("frame:".length), 10) };
  }
  const body = at.slice("word:".length);
  const hashIndex = body.indexOf("#");
  if (hashIndex === -1) {
    return { kind: "word", word: normalizeWord(body), occurrence: 1 };
  }
  return {
    kind: "word",
    word: normalizeWord(body.slice(0, hashIndex)),
    occurrence: Number.parseInt(body.slice(hashIndex + 1), 10),
  };
};

export type ResolveFailureReason = "no-words" | "no-match" | "occurrence-out-of-range";

export type ResolveResult =
  | { ok: true; beat: ResolvedBeat }
  | { ok: false; reason: ResolveFailureReason; detail: string };

/** Resolves a single beat's anchor against a scene's timed words. Never throws. */
export const resolveBeat = (
  beat: SceneBeat,
  index: number,
  words: TimedWord[],
): ResolveResult => {
  const anchor = parseAnchor(beat.at);

  if (anchor.kind === "frame") {
    return {
      ok: true,
      beat: {
        action: beat.action,
        frame: Math.max(0, anchor.frame + beat.offsetFrames),
        text: beat.text ?? "",
        index,
      },
    };
  }

  if (words.length === 0) {
    return {
      ok: false,
      reason: "no-words",
      detail: `anchor "${beat.at}" needs captions/words.json, which isn't available for this scene yet`,
    };
  }

  const matches = words.filter((w) => normalizeWord(w.text) === anchor.word);
  if (matches.length === 0) {
    return {
      ok: false,
      reason: "no-match",
      detail: `anchor word "${anchor.word}" does not appear in this scene's transcript`,
    };
  }
  const match = matches[anchor.occurrence - 1];
  if (!match) {
    return {
      ok: false,
      reason: "occurrence-out-of-range",
      detail: `anchor "${beat.at}" asks for occurrence ${anchor.occurrence}, but "${anchor.word}" only appears ${matches.length} time(s)`,
    };
  }

  const resolvedText =
    beat.action === "emphasize" ? (beat.text ? normalizeWord(beat.text) : anchor.word) : (beat.text ?? "");

  return {
    ok: true,
    beat: {
      action: beat.action,
      frame: Math.max(0, match.startFrame + beat.offsetFrames),
      text: resolvedText,
      index,
    },
  };
};

/** Resolves every beat it can, drops the rest, returns ascending by frame. */
export const resolveBeats = (beats: SceneBeat[], words: TimedWord[]): ResolvedBeat[] => {
  const resolved: ResolvedBeat[] = [];
  beats.forEach((beat, index) => {
    const result = resolveBeat(beat, index, words);
    if (result.ok) resolved.push(result.beat);
  });
  return resolved.sort((a, b) => a.frame - b.frame);
};
