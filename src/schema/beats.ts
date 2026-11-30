import { z } from "zod";
import { cameraTargetSchema, CAMERA_TARGETS_LIST } from "./camera";

export const beatActionSchema = z.enum([
  "reveal",
  "swap",
  "emphasize",
  "camera",
  "move",
  "count",
]);
export type BeatAction = z.infer<typeof beatActionSchema>;

/** Every address prefix the grammar pack understands. `node`/`edge` are flow's, `point` is
 *  vector-space's, `line`/`highlight` are terminal's, `layer` is stack's, `unit`/`link` are
 *  isometric's. Which ones are legal on a given scene is a rules.ts question, not a parse one. */
export const ADDRESS_KINDS = [
  "node",
  "edge",
  "point",
  "line",
  "highlight",
  "layer",
  "unit",
  "link",
] as const;
export type AddressKind = (typeof ADDRESS_KINDS)[number];

export type BeatTarget =
  | { kind: AddressKind; id: string }
  | { kind: "reserved"; word: "origin" | "status" }
  | { kind: "text"; text: string };

const ADDRESS_RE = new RegExp(`^(${ADDRESS_KINDS.join("|")}):([a-z0-9][a-z0-9-]*)$`);

/** "node:api" -> { kind: "node", id: "api" }. Anything that doesn't match the prefix form (or
 *  one of the two reserved bare words) is returned as { kind: "text" } verbatim, so every
 *  Phase 1/2 beat's `text` parses unchanged — no existing beat contains a colon. */
export const parseBeatTarget = (text: string): BeatTarget => {
  const match = ADDRESS_RE.exec(text);
  if (match) {
    return { kind: match[1] as AddressKind, id: match[2] };
  }
  if (text === "origin" || text === "status") {
    return { kind: "reserved", word: text };
  }
  return { kind: "text", text };
};

/**
 * A `count` beat's `text` is the *destination reading*, written exactly as it should appear on
 * screen at the end of the count — "200 ms", "1,000 req/s", "99.9%", "≈ 42". The number inside
 * it is what animates; everything around it is held verbatim, so the author controls the units
 * and never has to describe the format in a separate field.
 */
export type CountTarget = {
  prefix: string;
  value: number;
  suffix: string;
  /** Digits after the decimal point in the authored literal; the count renders at this precision. */
  decimals: number;
  /** The authored literal used thousands separators, so the animated value does too. */
  grouped: boolean;
};

const COUNT_RE = /^(.*?)(-?\d[\d,]*(?:\.\d+)?)(.*)$/s;

/** Splits "≈ 200 ms" into { prefix: "≈ ", value: 200, suffix: " ms" }. Null when there is no
 *  number to count to, which is the only way a `count` beat can be malformed. */
export const parseCountTarget = (text: string): CountTarget | null => {
  const match = COUNT_RE.exec(text);
  if (!match) return null;
  const [, prefix, literal, suffix] = match;
  const grouped = literal.includes(",");
  const bare = literal.replace(/,/g, "");
  const value = Number(bare);
  if (!Number.isFinite(value)) return null;
  const dot = bare.indexOf(".");
  return {
    prefix,
    value,
    suffix,
    decimals: dot === -1 ? 0 : bare.length - dot - 1,
    grouped,
  };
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
    if (beat.action === "count" && !beat.text) {
      ctx.addIssue({
        code: "custom",
        path: ["text"],
        message:
          'beat action "count" needs `text` — the destination reading, e.g. "200 ms" or "1,000 req/s"',
      });
    }
    if (beat.action === "count" && beat.text && !parseCountTarget(beat.text)) {
      ctx.addIssue({
        code: "custom",
        path: ["text"],
        message: `count target "${beat.text}" contains no number to count to`,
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
