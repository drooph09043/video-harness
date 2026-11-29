# Phase 1 spec — Beat engine (word-timed sub-scene events)

Status: spec. Branch: `feat/beat-engine`. Phase 1 of 5.
Measured against `docs/benchmarks/baseline.md` using `scripts/qc/score.py`.

## 1. Problem statement

The harness renders one template per scene and never changes it again, so a 6-second scene is one
picture. `docs/research/AUDIT.md` traces this to three root causes; Phase 1 owns 1, 2 and the
sound half of 7.

**Root cause 2 — no sub-scene events.** Word timings already exist and are already converted to
scene-local frames (`scripts/lib/renderProps.ts:40-61`, `loadCaptionWords`), but only
`src/components/captions/Caption.tsx:27-29` consumes them. Nothing else in the render tree knows
when a word is spoken. `src/Episode.tsx:74-79` places one `Sequence` per scene with a single
`durationInFrames`, and inside it `src/components/motion/KineticTitle.tsx:56-60` and
`src/components/motion/LowerThird.tsx:17-19` each call `spring({ frame, ... })` exactly once —
an entrance, then a hold for the rest of the scene. `scene.sfx[].startFrame`
(`src/schema/scene.ts:27-35`) is a hand-typed integer, which is why the three benchmark episodes
carry 0-2 cues across ~31s each.

**Root cause 1 — the visual is the narration, typeset.** `src/scenes/SceneVisual.tsx:45` builds
`const text = scene.onScreenText ?? scene.narration ?? ""` and hands the whole sentence to
`LowerThird name={text}` / `TitleCard title={text}` / `KineticTitle words={text.split(...)}`
(`src/scenes/SceneVisual.tsx:66-85`). Phase 1 does not rewrite this fallback, but a scene that
declares beats gets its on-screen text *from the beats* instead — the first real dent in this
root cause.

**Root cause 7 — reviewers can't see motion.** Phase 4 owns it (`score.py` metrics inside
`scripts/commands/render.ts`). Phase 1's only obligation is to be *measurable by* `score.py`,
which is why the wiring in §5 is mandatory, not optional.

What `score.py` can see constrains the design. `visual_novelty_pct` compares 32x18 grayscale
thumbnails one second apart against `NOVELTY_THR = 6.0` (`scripts/qc/score.py:60-67`), so a glow
on one word will not register — only large-area layout changes will. `static_pct` /
`dead_hold_count` / `longest_static_s` use a 144x256 mean-abs-diff against `STATIC_THR = 0.6`
over a 1.5s window (`scripts/qc/score.py:17-19,47-56`), which a word-sized pulse *can* break. So
Phase 1 targets dead holds directly and novelty partially, and the density floor in §7 falls
straight out of `STATIC_RUN_S = 1.5`: a beat at least every 45 frames.

## 2. `scene.beats[]` schema

New file `src/schema/beats.ts` holds the zod shapes *and* the pure resolver (§3), so
`src/schema/rules.ts` and `scripts/lib/renderProps.ts` share one matching implementation and
nothing under `src/` imports from `scripts/`. `src/schema/scene.ts` imports from it;
`src/schema/index.ts` adds `export * from "./beats"`.

```ts
export const beatActionSchema = z.enum(["reveal", "swap", "emphasize", "camera"]);
export type BeatAction = z.infer<typeof beatActionSchema>;

export const sceneBeatSchema = z
  .object({
    /** Anchor: "word:<text>", "word:<text>#<n>" (1-based nth occurrence), or "frame:<n>". */
    at: z.string().regex(/^(word:[^#\s]+(#[1-9]\d*)?|frame:\d+)$/),
    action: beatActionSchema,
    /** reveal/swap: the fragment to put on screen. emphasize: defaults to the anchor word. */
    text: z.string().optional(),
    /** Added to the resolved frame; negative lands the beat just before the word. */
    offsetFrames: z.number().int().default(0),
    /** false suppresses this action's default auto-SFX (see §4). */
    sfx: z.boolean().default(true),
    /** Overrides the default brief, and gives sound to an action that has no default. */
    sfxBrief: z.string().optional(),
  })
  .superRefine((beat, ctx) => {
    if ((beat.action === "reveal" || beat.action === "swap") && !beat.text) {
      ctx.addIssue({ code: "custom", path: ["text"], message: `beat action "${beat.action}" needs \`text\`` });
    }
    if (beat.action === "emphasize" && !beat.at.startsWith("word:")) {
      ctx.addIssue({ code: "custom", path: ["at"], message: "emphasize beats need a word: anchor (there is no word to emphasize at a bare frame)" });
    }
  });
export type SceneBeat = z.infer<typeof sceneBeatSchema>;
```

`src/schema/scene.ts` gains one field on `sceneSchema` (alongside `sfx`, line 61):

```ts
beats: z.array(sceneBeatSchema).default([]),
```

`sceneSfxCueSchema` gains one field, so generated cues are distinguishable from hand-written ones
and regenerating is idempotent:

```ts
/** Set by `scripts/commands/beats.ts` to "<beatIndex>"; absent means hand-authored. */
fromBeat: z.string().optional(),
```

**Anchor syntax.** `word:` matches on *normalized* word text (§3), defaulting to the **first**
occurrence in the scene's narration; `word:the#3` selects the third. `frame:` is the escape hatch
for scenes with no narration (`ctaEndCard`, ad hook variants) and resolves without `words.json`.

**Unmatched anchors.** The renderer must never crash or regress: the resolver drops the beat and
the component falls back to today's behaviour. The author hears about it at `validate` time
instead — error, in `src/schema/rules.ts` (§6). Same split the harness already uses for
`captions/words.json`: tolerated by the renderer, reported by rules.

**Action vocabulary, as wired in Phase 1** (not hypothetical future templates):

| action | operational meaning in Phase 1 |
|---|---|
| `reveal` | at the beat's frame, `text` is **appended** to the on-screen fragment, which springs in. In `KineticTitle` it instead pins that word's existing entrance spring to the beat frame. |
| `swap` | at the beat's frame, `text` **replaces** the on-screen fragment; the host component replays its entrance spring at the beat's local frame. |
| `emphasize` | the already-visible word matching the anchor pulses (scale + an accent-coloured duplicate crossfading in). No layout change. |
| `camera` | **reserved for Phase 2.** It parses and resolves to a frame but has no renderer; `validate` warns. One enum member now is cheaper than an enum migration later; do not build a camera. |

The audit's `move` and `highlight` actions are deliberately absent: Phase 1 has no positioned
objects to move, and `highlight` is `emphasize` with different styling, not a different event.

## 3. Anchor resolution

In `src/schema/beats.ts`, pure and dependency-free (no `fs`, no React):

```ts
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

/** Lowercases and strips leading/trailing whitespace and punctuation. Keeps internal apostrophes
 *  and hyphens, so "  model's." -> "model's" and "end-to-end," -> "end-to-end". */
export const normalizeWord = (raw: string): string;

export const parseAnchor = (at: string):
  | { kind: "word"; word: string; occurrence: number }
  | { kind: "frame"; frame: number };

/** `reason` is "no-words" | "no-match" | "occurrence-out-of-range"; `detail` is the message
 *  src/schema/rules.ts surfaces to the author. */
export const resolveBeat = (beat: SceneBeat, index: number, words: TimedWord[]):
  | { ok: true; beat: ResolvedBeat }
  | { ok: false; reason: string; detail: string };

/** Resolves every beat it can, drops the rest, returns ascending by frame. */
export const resolveBeats = (beats: SceneBeat[], words: TimedWord[]): ResolvedBeat[];
```

A `word:` anchor resolves by finding the `occurrence`-th entry of `words` whose
`normalizeWord(w.text)` equals the normalized anchor word, then
`frame = Math.max(0, w.startFrame + beat.offsetFrames)`. Two beats on the same word resolving to
the same frame is allowed (a `swap` plus a `camera` on one word is a normal pairing).

Then in `scripts/lib/renderProps.ts`, directly after `loadCaptionWords`, following the same
"derive render props, never mutate storyboard.json" contract as `sfxPathsFor`
(`scripts/lib/renderProps.ts:121-134`):

```ts
/** Per-scene beats resolved against captions/words.json. Empty for any scene whose words
 *  aren't available yet, so pre-`tts` stills render exactly as they do today. */
export const resolvedBeatsFor = (
  episode: Episode,
  captionWords: Record<string, CaptionWord[]>,
): Record<string, ResolvedBeat[]>;
```

It takes the already-loaded `captionWords` map rather than re-reading the file, so
`buildEpisodeProps` (`scripts/lib/remotionCli.ts:21-44`) computes `loadCaptionWords` once and
passes it in. Scenes resolving to zero beats are omitted from the record.

**Edge cases.**
- *No `words.json`* — `loadCaptionWords` returns `{}`, `resolvedBeatsFor` returns `{}`, every
  component takes its existing `beats === undefined` path. `still` on a freshly `new`'d episode
  keeps working.
- *Beats but no narration* — only `frame:` anchors resolve; `word:` anchors are dropped and
  flagged (§6).
- *Punctuation and leading spaces* — Whisper emits `" model's"` and `" ends."`
  (`episodes/how-rag-works/captions/words.json`); `normalizeWord` is applied to both sides of
  every comparison, so authors write `word:ends`.
- *Same word twice* — first occurrence by default, `#n` otherwise; rules warn on an un-indexed
  anchor that matched more than once.
- *Present in the written narration, absent from the transcript* — Whisper may respell (`APIs` vs
  `API's`). Rules check both strings; the `words.json` check is authoritative, which is why §7
  tells the author to read `words.json`, not `script.md`.
- *Resolved frame beyond the scene* — kept as-is; the beat never fires inside the `Sequence`.
  Rules warn.

## 4. Auto-SFX per event

New pipeline step `scripts/commands/beats.ts`, exporting `beats(slug: string): boolean`.
Synchronous, no network I/O — it only computes frames and rewrites `scene.sfx[]`. Freesound
sourcing stays entirely in `scripts/commands/sfx.ts`, so there is no parallel SFX system.

Behaviour per scene:
1. Drop every existing cue with `fromBeat` set; keep hand-authored cues untouched.
2. For each resolved beat whose action has a brief (below) and whose `sfx !== false`, append
   `{ brief, startFrame: beat.frame, volume, fromBeat: String(beat.index) }`.
   `beat.sfxBrief` overrides the default brief and also gives sound to an action with no default.
3. Skip a generated cue if a hand-authored cue with the same `brief` already fires within
   ±3 frames, so an author's own cue wins.
4. Sort `scene.sfx` by `startFrame`; `writeStoryboard` only if something changed.
5. If `captions/words.json` is missing, log `beats <slug>: SKIPPED — no captions/words.json yet`
   and return `true` (non-fatal, consistent with the optional-step convention in `all.ts`).

Default action → brief map, deliberately small:

| action | brief | volume |
|---|---|---|
| `swap` | `"soft whoosh transition"` | 0.6 |
| `emphasize` | `"soft ui tick"` | 0.4 |
| `reveal` | *(none)* | — |
| `camera` | *(none)* | — |

`reveal` is silent by default because a scene with five reveals would machine-gun; an author who
wants one sets `sfxBrief`.

**Pipeline placement.** In `scripts/commands/all.ts:29-36`, insert between `captions` and
`lipsync`, with `check: () => ({ ok: true, message: "" })` since it needs no external tool:

```
validate -> tts -> captions -> beats -> lipsync -> sfx -> music -> manim -> validate -> render
```

After `captions` because it needs `words.json`; before `sfx` so generated cues get sourced in the
same run. Also register in `scripts/cli.ts` (`USAGE`, `SLUG_COMMANDS`, the `switch`).

**Persisted vs. render-time.** Persisted: hand-authored `scene.beats[]`, plus generated
`scene.sfx[]` cues (concrete `startFrame` + `fromBeat`, later `src`) — Freesound sourcing is a
pipeline-time step, so its input has to be on disk. Render-time only: the resolved beat frames
driving visuals, recomputed on every render so they can never disagree with `words.json`.

## 5. Real visual wiring

All three templates used by the benchmarks are wired: `lower-third` (11 of 18 scenes),
`kinetic-title` (3, the hooks) and `title-card` (3, the takeaways — 120-173 frames of dead hold
each). `IconStack` and the non-`motion` modes are untouched in Phase 1.

**New shared helper** `src/components/motion/beatPulse.ts`:

```ts
/** 0 at rest, rises to ~1 and settles back. Pure function of (frame, beatFrame): the same frame
 *  always yields the same value. Two offset springs, no state, no retrigger hack — Remotion's
 *  spring() is already per-call, so "retriggering" is just calling it at a different local frame. */
export const beatPulse = (frame: number, beatFrame: number, fps: number): number => {
  const local = frame - beatFrame;
  if (local < 0 || local > fps) return 0;
  const rise = spring({ frame: local, fps, config: { damping: 12, mass: 0.4 } });
  const fall = spring({ frame: local - Math.round(fps * 0.3), fps, config: { damping: 12, mass: 0.4 } });
  return Math.max(0, rise - fall);
};

/** Strongest pulse among several beat frames. */
export const maxPulse = (frame: number, beatFrames: number[], fps: number): number;
```

**Emphasis rendering** (identical in all three templates). Split the displayed string on `/\s+/`,
render each token in its own `<span style={{ position: "relative", display: "inline-block" }}>`,
and for token `i` compute `pulse = maxPulse(frame, emphasisFrames[i] ?? [], fps)`. Then:
- `scale: 1 + 0.22 * pulse` as a standalone CSS property, not a `transform` string — the existing
  convention, per the comment at `src/components/motion/KineticTitle.tsx:65-67`.
- an absolutely-positioned duplicate of the token in `brand.colors.primary` with
  `opacity: pulse`, stacked over the base token — crossfades the colour with no colour-mixing
  dependency and no hard switch.
- `translate: 0 ${-6 * pulse}px` for a small lift.

No colours, sizes or fonts hardcoded; everything from `useBrand()`.

**`LowerThird.tsx` and `TitleCard.tsx`** — two new optional props each, both default-off:

```ts
/** Ordered text states; the active one is the last entry with fromFrame <= frame. When
 *  present, overrides `name` / `title`. */
segments?: { text: string; fromFrame: number }[];
/** Per-token emphasis frames, index-aligned with the active text's whitespace split. */
emphasisFrames?: number[][];
```

Each component's existing entrance spring (`LowerThird.tsx:17`, `TitleCard.tsx:27`) changes only
its `frame` argument to `frame - active.fromFrame`, keeping its own `config` untouched, so the
card re-springs on every swap. With `segments` absent that is `frame - 0` — byte-identical output
to today. `TitleCard`'s `subtitle` is unaffected.

**`KineticTitle.tsx`** — new optional props:

```ts
/** Per-word entrance frame, index-aligned with `words`. undefined entries keep i * stagger. */
wordFrames?: (number | undefined)[];
emphasisFrames?: number[][];
```

The entrance at `KineticTitle.tsx:56-60` takes `frame: frame - (wordFrames?.[i] ?? i * stagger)`.
This also fixes the audit's note about the hook's second word being stuck mid-spring: words now
land when they are spoken. Emphasis composes on top of the entrance opacity/translate.

**`src/scenes/SceneVisual.tsx`** — new prop `beats?: ResolvedBeat[]` (default `[]`). All beat
interpretation lives here; the three templates stay dumb and index-aligned. Add to the `motion`
and `text` branches:

```ts
const textBeats = beats.filter((b) => b.action === "reveal" || b.action === "swap");
const emphasisBeats = beats.filter((b) => b.action === "emphasize");
```

- **Segments** (`lower-third` / `title-card`): fold `textBeats` in frame order, starting from
  `scene.onScreenText ?? ""`. `swap` replaces the accumulator, `reveal` appends `" " + b.text`;
  push `{ text: accumulator, fromFrame: b.frame }` after each. If the starting accumulator is
  non-empty, prepend `{ text: start, fromFrame: 0 }`. If `textBeats` is empty, pass `undefined`
  so the component uses today's `text` expression — Phase 1 does not change the
  `onScreenText ?? narration` fallback for beat-less scenes.
- **Word frames / emphasis indices**: one helper,
  `indexBeatsByWord(tokens: string[], beats: ResolvedBeat[]): number[][]`, walking the beats in
  order and assigning each to the first not-yet-claimed token index whose `normalizeWord` matches
  the beat's normalized `text`; unmatched beats are ignored. Applied to `emphasisBeats` for
  `emphasisFrames` (over the active segment's tokens, or `words` for `kinetic-title`), and to
  `textBeats` for `kinetic-title`'s `wordFrames`.

**`src/Episode.tsx`** — `EpisodeProps` gains `resolvedBeats?: Record<string, ResolvedBeat[]>`
(documented like `captionWords` at `src/Episode.tsx:32-33`), defaulted to `{}`, and the
`SceneVisual` call at `src/Episode.tsx:100-105` gains `beats={resolvedBeats[scene.id] ?? []}`.
`scripts/lib/remotionCli.ts:30-43` adds the prop to `buildEpisodeProps`. No frame arithmetic is
needed: `loadCaptionWords` already yields scene-local frames and `SceneVisual` renders inside the
scene's `Sequence`, so a resolved beat frame is directly comparable to `useCurrentFrame()`.

Everything above is a pure function of `useCurrentFrame()` plus props — no `setTimeout`, no
`useFrame`, no `Math.random()`. Nothing in Phase 1 needs randomness, so no seeding scheme is
introduced; a later phase wanting jitter must seed from scene id + beat index + frame.
**No new npm dependencies**: `spring`, `interpolate`, `useCurrentFrame`, `useVideoConfig` and
`Sequence` are all already imported in this repo.

## 6. Validation

Two new functions in `src/schema/rules.ts`, called from `validateEpisodeRules`
(`src/schema/rules.ts:300-318`), reusing `normalizeWord` / `parseAnchor` from
`src/schema/beats.ts`. `words.json` is read from the existing `ctx.captionsDir`, guarded like
`checkCaptionsExist` (`src/schema/rules.ts:150-156`) so a pre-`tts` episode isn't penalised.

`checkBeatAnchors` → **errors**:
- a `word:` anchor whose normalized word does not appear in `scene.narration` (catches typos
  before `tts` has ever run);
- a `word:` anchor that does not match any entry in this scene's `words.json`, when that file
  exists — message names the three nearest-matching transcript words;
- `#n` greater than the number of occurrences found;
- a `word:` anchor on a scene with no `narration`.

`checkBeatCoverage` → **warnings**:
- `action: "camera"` — "has no renderer until Phase 2; it will resolve but draw nothing";
- beats on a scene whose visual is not `motion`/`text`, or whose `motion` template is `icon-stack`
  — "no beat renderer for this template in Phase 1";
- a beat resolving to a frame outside `[0, durationInFrames)` — "beat never fires";
- an un-indexed `word:` anchor matching a word that occurs more than once — "add #n to be explicit";
- `beat.text` longer than 5 words (the audit's step-2 lint, as a warning only in Phase 1);
- a `motion`/`text` scene longer than 45 frames carrying zero beats — "holds for Ns with no
  beats"; this is the dead-hold floor from `STATIC_RUN_S = 1.5` made visible at authoring time;
- a cue with `fromBeat` whose `startFrame` disagrees with the current resolution — "stale, re-run
  `beats`" (happens if `tts` is re-run without `beats`).

Everything that can change the rendered picture is an error; everything advisory is a warning, so
`npm run reel -- all` is never blocked by density advice.

## 7. Authoring the three benchmark episodes

Beats are **hand-authored** by the implementer directly into each
`episodes/<slug>/storyboard.json`. There is no generator in Phase 1 (per-beat planning is Phase
5's Creative Director). For each of `how-apis-work`, `how-rag-works`, `what-is-mcp`:

1. Read the scene's entry in `episodes/<slug>/captions/words.json` (not `script.md` — the anchor
   must match the transcript token) plus its `durationInFrames`.
2. Pick content words: nouns and verbs that carry the idea, never articles or prepositions.
3. **Density floor: ≥1 beat per 45 frames** of scene duration, so no 1.5s window can be static.
   On the existing durations that is roughly hook 1-2, each `beat-*` 3-5, takeaway 3-4 — about
   20-25 beats per episode.
4. **Mix per scene: at least one `swap` or `reveal`, the rest `emphasize`.** Not taste —
   `visual_novelty_pct` only counts changes big enough to move a 32x18 thumbnail by 6.0, which a
   word-sized pulse won't do but a text replacement in a lower third or title card will. An
   emphasis-only scene improves `static_pct` and leaves novelty flat.
5. Keep each `swap`/`reveal` `text` ≤5 words.
6. Then `npm run reel -- beats <slug>` → `sfx` → `render`, and re-score all three against
   `docs/benchmarks/baseline`.

**What Phase 1 alone should plausibly move** (baseline: `visual_novelty_pct` 18.8 / 3.2 / 0.0 %;
`longest_static_s` 4.5 / 6.3 / 6.7s; `dead_hold_count` 1 / 5 / 5):

- `dead_hold_count` → 0-1, `longest_static_s` → ~1.5-2s. The honest Phase 1 wins: a beat every
  ≤45 frames mechanically prevents a 1.5s static run.
- `static_pct` well down from 87.6 / 89.2% on the two all-still episodes.
- `motion_energy_cv` up — beats create rhythm rather than uniform drift.
- `visual_novelty_pct` to roughly 25-40%, driven by `swap`/`reveal`, not by the pulses.
- `cuts_per_min` only modestly up; ffmpeg's `scene>0.20` detector
  (`scripts/qc/score.py:79-82`) wants bigger frame changes than a lower-third text swap.

The audit's full targets (novelty ≥60%, hold ≤1.5s, ≥15 events/min) are a Phase 1+2 total. Phase
1 should reach the hold target and about half the novelty target; the rest needs Phase 2's camera
and parallax, which move most of the frame at once. Per `scripts/qc/README.md` §5, keep Phase 1
if it clears ≥2 flags on at least two of the three episodes, or lifts the blind rubric by ≥0.5.

## 8. Out of scope

- **Phase 2** — camera, parallax, layer depth, eased Ken Burns, idle secondary motion. The
  `camera` beat action is reserved in the enum and nothing more; building any camera is Phase 2.
- **Phase 3** — the technical-explainer grammar pack (`flow`, `stack`, `terminal`, `isometric`,
  `vector-space`). No new visual modes, no changes to `src/schema/visual.ts`.
- **Phase 4** — `score.py` metrics inside `scripts/commands/render.ts`, contact sheets for
  `reel-reviewer`, and the `true_peak_dbtp` mastering overshoot the baseline flagged.
- **Phase 5** — any automatic derivation of beats from narration (Creative Director / research
  step). Phase 1 beats are hand-written.
- **Not this phase at all** — implementing `transitionOut`, motivated transitions, the `move`
  action, `IconStack` / `chart` / `3d` / `diagram` / `product` / `broll` / `character` /
  `dialogue` beat support, turning the `onScreenText ≤ 5 words` warning into an error, replacing
  the `onScreenText ?? narration` fallback, and anything Blender or MCP.

## 9. Open questions and risks

1. **Will `visual_novelty_pct` actually move?** The metric's 32x18 / 6.0 threshold is coarse. If a
   lower-third `swap` turns out invisible to it, the fix is to make swaps occupy more of the frame
   (larger type, full-width card), not to loosen the metric. Verify on `what-is-mcp` (baseline
   0.0%) before authoring all three.
2. **Transcript vs. written narration.** Whisper respellings (`APIs` → `API's`, numbers → digits)
   will make some obvious anchors fail, and re-running `tts` can invalidate hand-authored anchors.
   §6 catches it loudly, but confirm the user accepts "anchors are coupled to one transcript"
   rather than wanting fuzzy matching now.
3. **`normalizeWord` scope.** Strips leading/trailing non-letter/digit, keeps internal apostrophes
   and hyphens, Unicode-aware (`\p{L}`) so Devanagari and accented text survive. Not handled: a
   transcript that splits a hyphenated word into two tokens — that anchor just fails loudly.
4. **Pulse window.** Fixed at 1s with the fall offset at 0.3s. Words arriving faster overlap;
   `maxPulse` handles it but it may read as a wobble. A per-beat duration override was
   deliberately left out — add it only if the benchmarks demand it.
5. **Auto-SFX cadence.** 20-25 beats per episode with `emphasize` ticking is ~15-20 ticks per 31s
   — probably too busy at volume 0.4 and it will fight the -14 LUFS mix. Consider defaulting
   `emphasize` to silent and keeping only `swap` audible. The §4 map is the thing in this spec
   most likely to need adjusting after the first render.
6. **Emphasis duplicate span.** Each emphasized token renders twice. Negligible at this scale, but
   if the duplicate reads badly over an `EnvironmentBackdrop` scrim, drop the colour layer and
   lean on `scale`.
7. **No new dependencies.** Verified against existing imports — nothing pending a compatibility
   check. If the implementer reaches for a colour-interpolation or easing library, that is a
   design deviation and must be flagged first.
