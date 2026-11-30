# Phase 5 spec — Creative director, research, approval gate

Closes the three layers `docs/research/AUDIT.md` still marks **Missing** or **Partial** after Phases 1-3: layer 3 (creative director, "Partial — chooses a mode per scene, not motion/camera/events per word"), layer 1 (research / fact-check, "Missing"), and layer 4 (storyboard + approval gate, "Partial — no explicit approval step or storyboard contact sheet").

Deferred to this phase by name in `phase1-beat-engine.md` §8 and `phase2-camera-engine.md` §10: *"any automatic derivation of beats from narration (Creative Director / research step)"*, and *"Creative Director, research/fact-check, approval gate, and any automatic derivation of `camera` beats from narration."* Phase 3 §2.2 named the seam: *"This is also the seam Phase 5 plugs into. The Creative Director will eventually emit addressed beats (`{ at: "word:sends", action: "move", text: "edge:req" }`) against a mode it picked."*

## 1. Problem statement

Every beat in every episode is hand-authored. `episodes/how-rag-works/storyboard.json` carries 47 beats across six scenes; a human wrote each `at`, each `offsetFrames`, each camera target. The beat engine, the camera engine and the grammar pack all work — and all wait on a person to type word anchors.

`visual-modes` is the nearest thing to a director, and it chooses **one mode per scene** from the beat's subject. That is too coarse for three reasons:

1. It never looks at the word timestamps, so it cannot say *when* anything happens.
2. It has no opinion about camera, which Phase 2 made a per-word decision.
3. It predates `flow` and `vector-space`, so it cannot address an element at all.

## 2. Why this phase ships prompts, not TypeScript

The derivation this phase automates is a judgement call — which word is the pivot of a sentence, which grammar a clause wants — made against a schema that is already fully built. Phases 1-3 shipped the mechanism; nothing is missing from `src/`. **This phase adds no TypeScript, no schema field and no npm dependency.** It is four skills, three slash commands, and two edits wiring them into the existing ones.

That choice has one hard consequence: **a skill that emits beats failing `npm run reel -- validate <slug>` is worse than useless**, because there is no type system between the prompt and the storyboard. The guidance has to be specific enough to validate, and it has to have been *run*. §6 is that run.

Two constraints follow from owning only `.claude/**` and `docs/specs/**`:

- The research step cannot add a field to `episodeSchema`, so its output is a file (§4.1).
- The approval gate cannot add a CLI subcommand, so the contact sheet is built from the existing `still` command plus ffmpeg, which the README already lists as installed (§5.1).

## 3. Layer 3 — the creative director

### 3.1 Two skills, not one

`creative-director` **decides**: the grammar per scene, the beat budget, whether the scene needs a backdrop plate. `beat-derivation` **authors**: anchors, occurrence disambiguation, camera arithmetic, the validate gate.

The split follows the existing chain convention (`visual-world` -> `visual-modes` -> the mode-specific skill) and keeps the part that must be mechanically exact separate from the part that is taste. Every failure mode in §6.2 lives in the second skill.

### 3.2 The renderer matrix is the hard constraint

`src/schema/rules.ts` decides which actions render on which mode, and the director's first job is to not choose outside it. Reconstructed from `BEAT_RENDERABLE_TEMPLATES`, `KICKER_MODES`, `NO_CAMERA_MODES`, `MOVE_RENDERABLE_MODES` and `DEFERRED_MODES`, verified by running each case (§6.2):

| Mode | `reveal`/`swap`/`emphasize` | `camera` | `move` |
|---|---|---|---|
| `motion` + `kinetic-title`/`title-card`/`lower-third` | renders | renders | — |
| `motion` + `icon-stack` | warns | renders | — |
| `text` | renders | renders | — |
| `flow` | renders (kicker) | renders | `edge:<id>` |
| `vector-space` | renders (kicker) | renders (full amplitude) | `point:<id>` / `origin` |
| `chart` | warns | renders | — |
| `3d` `diagram` `product` `broll` `character` `dialogue` | warns | **errors** | **errors** |
| `stack` `isometric` `terminal` | **episode fails** | — | — |

So the director's usable palette for a beated scene is exactly five entries. `chart` and `icon-stack` are camera-only; the asset modes take no beats at all; the three Phase 3 schema-only modes must never be chosen.

### 3.3 What the measured benchmark forces into the guidance

`docs/benchmarks/grammar-pack.md` records three cases where reasoning about visual amplitude produced a wrong prediction (Phase 1 novelty, Phase 2 parallax, Phase 3 plate removal). The director's novelty guidance is written from the measurements, not from the reasoning:

- `visual_novelty_pct` compares 32x18 thumbnails one second apart against a whole-frame-mean threshold of 6.0. A `flow` graph on a bare plane produces **1-3**; `what-is-mcp` converted to bare `flow` moved novelty 40.0 -> **40.0**. Styling the strokes was measured to be irrelevant.
- The same graph over a ken-burns plate under a 0.55 scrim produces 9.5-40. Removing `how-apis-work/beat-3`'s plate cost **84.4 -> 75.0**.
- `static_pct` is a lower bar and the grammar pack clears it without a plate (27.0 -> 21.6).
- Aggregates move only when several scenes change (`how-rag-works`, a third of runtime converted: `static_pct` 24.2 -> 13.4).

Therefore the director is instructed to treat "needs novelty" and "needs motion" as **different asks with different fixes**, to require a full-frame moving backdrop for the first, and to plan grammar across the whole episode rather than on one showpiece scene. This is the single piece of guidance most likely to be reinvented wrongly by anyone who skips the benchmark, which is why it is stated with its numbers attached.

### 3.4 The derivation contract

A derived beat is legal only if **all** of these hold. The first two are the ones a plausible-looking derivation gets wrong:

1. The anchor word appears in `scene.narration` after `normalizeWord`. (`checkBeatAnchors`, error)
2. The anchor word appears in `captions/words.json[scene.id]` after `normalizeWord`. These disagree more often than expected — `how-rag-works/takeaway` says "RAG" in narration and Whisper transcribed `r / ray / g`, so `word:rag` passes check 1 and fails check 2. `beat-derivation` §1 therefore dumps the **intersection** before anything is written.
3. `#n` is present whenever the narration count exceeds 1, and `n` is no greater than the smaller of the two counts.
4. The action has a renderer on that mode (§3.2), and any address is in that mode's vocabulary.
5. `swap` text is 5 words or fewer and is not an address.
6. The camera pair resolves at least `MOVE_FRAMES = 18` apart, and the `wide` beat resolves at or before `durationInFrames - 18`.

Rule 6 is arithmetic the hand-authored episodes already follow exactly: every `wide` beat in `how-rag-works` carries `offsetFrames: -20` precisely when its raw anchor frame exceeds `durationInFrames - 18` (beat-1: 160 > 159, yes; beat-2: 187 = 187, no; beat-3: 169 < 182, no; beat-4: 148 > 145, yes). The skill states it as a conditional rather than as a habit.

## 4. Layer 1 — research / fact-check

### 4.1 Why content reels cannot reuse `claims[]`

`claimSchema` lives inside `adSchema` (`src/schema/episode.ts`), and `episodeSchema`'s `superRefine` rejects an `ad` block on `kind: "content"`. Adding a content-side `claims[]` is a schema change, which this phase does not own and does not need: a markdown record is a better fit for mechanism claims, whose proof notes are prose.

The record is `episodes/<slug>/research.md`, sitting next to `script.md`, with a verdict table (`verified` / `soften` / `cut` / `illustrative`), a `## Narration changes made` section, and a `## Open` section that must be empty before the gate passes. The `illustrative` verdict is not a loophole — `how-apis-work` already uses an illustrative DNS/connect/server chart honestly, and the verdict exists to make that marking mandatory rather than optional.

### 4.2 Ordering: research before `tts`

This is the non-obvious constraint. Every beat anchors to a narration word, so softening a claim after `tts` invalidates that scene's anchors and forces `tts` -> `captions` -> `beats` to be re-run. The pipeline order is therefore fixed and stated in every command that touches it:

```
script.md -> research -> narration edits -> tts -> captions
          -> creative-director -> beat-derivation -> approve -> render
```

`/new-reel` gains the research step at position 5, before any voicing, and ends by handing the rest of the path to the user rather than deriving beats with no transcript to check them against.

## 5. Layer 4 — the approval gate

### 5.1 The contact sheet, with no new tooling

`score.py` produces contact sheets, but only from a rendered MP4 — after the expensive step. The gate needs one before it.

`still` takes an **episode-absolute** frame (`src/Episode.tsx` places each scene in `<Sequence from={…}>` at the running sum of prior durations), so one still per scene at ~66% of its span, tiled with ffmpeg, is a storyboard contact sheet built entirely from what exists:

```bash
ffmpeg -y -i sb_%02d.png -vf "scale=320:-1,tile=3x2:padding=8:color=black" -frames:v 1 -update 1 contact.png
```

Verified working on this machine (ffmpeg 9.0). The `concat` demuxer was tried first and rejected: PowerShell 5.1's `Out-File -Encoding utf8` writes a BOM that the demuxer rejects as `unknown keyword '﻿file'`. The image2 sequence form has no such trap.

Two sample frames are overridden by hand: the hook samples frame 15 (`thumb`'s `COVER_FRAME`, because the hook must also work as a cover), and any `flow`/`vector-space` scene samples just after a `move` lands, because a resting graph on the sheet says nothing about whether the scene moves.

The gate blocks `render`: `/render` gains a step 0 that checks for an approval line in `script.md`, and refuses otherwise.

## 6. Verification — what was actually run

Two throwaway episodes were copied from the two passing hand-authored ones (`phase5-scratch-rag`, `phase5-scratch-apis`), with the real `captions/words.json` in place so the **transcript-level** anchor check was live, not just the narration-level one. Both validated `ok` with zero warnings before any change. Deleted afterwards.

### 6.1 Positive — derive from scratch, then validate

Three scenes had their `beats[]` deleted and re-derived by following `beat-derivation` step by step and nothing else:

| Scene | Mode | Derived | Exercises |
|---|---|---|---|
| `beat-4` | `motion` + `lower-third` | 6 emphasize, 2 swap, 2 camera | the `offsetFrames: -20` rule (anchor 148 > limit 145) |
| `takeaway` | `motion` + `title-card` | 4 emphasize, 1 swap, 2 camera | the narration/transcript mismatch on "RAG" |
| `beat-3` | `flow` | 4 move, 3 emphasize, 1 swap, 2 camera | `edge:`/`node:` addressing, `#n`, the `-20` rule again |

```
validate phase5-scratch-rag: ok
validate phase5-scratch-apis: ok
```

Zero errors, zero warnings, after `npm run reel -- beats <slug>` regenerated the SFX cues (3 and 2 generated cues respectively, frames matching the resolved beats).

### 6.2 Negative — every documented message, reproduced

`beat-derivation` §5 tabulates fifteen validator messages. A deliberately broken storyboard reproduced each one it claims, verbatim, including the one that matters most:

```
error: scene "takeaway": beat anchor "word:rag" does not match the real transcript
  (captions/words.json) — anchor word "rag" does not appear in this scene's transcript.
  Nearest transcript words: ray, r, g
error: scene "beat-2": beat "word:searches" targets "edge:req" — node:/edge: is flow
  vocabulary, not vector-space
error: scene "takeaway": no move renderer for this visual mode ("motion")
warn:  scene "beat-2": beat anchor "word:the" matches 2 words — add #n to be explicit
warn:  scene "beat-4": camera beats "word:text" and "word:grounded" resolve 3 frame(s)
  apart — … they will read as a jitter, not two moves
```

A second pass confirmed the two renderer-matrix claims not covered by the first: `motion` + `icon-stack` and `chart` both produce `no beat renderer for this visual mode` for an `emphasize` beat, while a `camera` beat on `chart` produces nothing. The matrix in §3.2 is measured, not inferred.

### 6.3 Convergence against the hand-authored originals

Not a pass/fail criterion, but the most informative result. On `beat-4` and `takeaway` the derivation independently reproduced the human's swap text verbatim (`GROUNDED IN REAL TEXT`, `NOT A GUESS`, `RETRIEVAL FIRST`), the same camera anchors, and the same `-20` offsets; it differed only by adding emphasis beats (`writes`, `real`, `second`) still inside the budget. On `flow`/`beat-3` it diverged more: it added a `swap` the human had left to `onScreenText`, and anchored the camera pair on `orders`/`door` rather than `delete`/`kitchen`. Both validate; the divergence is taste, and the guidance does not currently pull toward the human's choice.

### 6.4 One claim the validator contradicted

The first draft of both skills asserted that a sub-60-frame hook "gets no camera beats at all — two 18-frame moves do not fit." Tested, that is false: `how-rag-works`'s 47-frame hook resolves `guess` at frame 28 against a limit of 29 and passes. The claim was rewritten to the true, weaker form — default to none, both reference hooks carry none, and the one that would fit clears by a single frame, which is luck rather than headroom.

This is the §5.1 procedure from Phase 3 applied to prompts: assert, run it, correct the assertion. It is also the fourth time in this upgrade that a plausible piece of amplitude reasoning was wrong when measured.

## 7. Out of scope

- **Any TypeScript, schema field, CLI subcommand or npm dependency.** The seam Phase 3 described is already in `src/`; this phase uses it.
- **A content-side `claims[]` in `src/schema/episode.ts`** — §4.1. A reasonable follow-up, not this phase's to add.
- **A `contact` subcommand.** The ffmpeg one-liner works; wrapping it is `scripts/`, which this phase does not own.
- **Scoring the result.** No benchmark round was run: the deliverable is guidance, and the metric that would move (`visual_novelty_pct`) moves with plates and converted scenes, not with who authored the beats. A fair measurement is a fresh topic directed end-to-end by the skills, rendered and scored against a hand-authored control — §8.1.
- **Automating the research step's sourcing.** `/research` reads the script and the operator's knowledge; it does not fetch.
- **Ads.** `ad-compliance` already covers claims for ads, and hook variants complicate the contact sheet. The gate works on an ad episode; it is specified against content reels.

## 8. Open questions and risks

1. **No rendered evidence.** §6 proves the derived beats *validate*; nothing here proves they *look* better than hand-authored ones, or as good. §6.3 suggests parity on `motion` scenes and genuine divergence on `flow`. The honest test is a blind rubric on a directed reel versus a hand-authored control, and it was not run.
2. **The budget numbers are fitted to two episodes.** "One non-camera beat per 2-3 narration words" and "exactly 2 camera beats" come from `how-rag-works` and `how-apis-work`, which share an author and a register. A denser or slower script may want different numbers, and the skill states them as budgets rather than deriving them from words-per-second — which it arguably should.
3. **Grammar choice is the weakest instruction.** §2's table maps a sentence's shape to a mode, but "two or more named parties with something passing between them" is a judgement, and the failure mode is cosmetic `flow` scenes on lines that name nothing. `checkFlowScenes`'s no-edge warning catches the worst version; nothing catches a graph that is merely unmotivated.
4. **The gate depends on a line in `script.md`.** `/render` step 0 checks for text, not a hash, so it cannot tell an approved storyboard from one edited afterwards. Recording the scene count makes a structural edit visible; a `swap` text change is not.
5. **`research.md` is unvalidated.** Nothing parses it, so a malformed table or a silently-dropped `## Open` row passes. A `readDisclaimers`-style parser in `rules.ts` would fix it and is a schema-adjacent follow-up.
6. **The anchor-dump snippet is a copy-paste shell command** with regex escaping that survives the Bash tool on this machine but is the most fragile artifact in the phase. A `reel anchors <slug> <scene>` subcommand would be strictly better and belongs to whoever next owns `scripts/`.
