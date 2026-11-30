---
name: creative-director
description: Use when choosing a visual grammar per beat and planning what beats a scene will carry — the step between a finished script and `beat-derivation`, replacing hand-authored beats.
---

# Creative director

`visual-modes` picks a mode from a beat's *subject*, one mode per scene. This skill picks it from the beat's **rhetorical shape** and then commits to which beat actions that scene will carry. Run it after `captions` (so word timestamps exist) and before `beat-derivation`, which does the mechanical authoring.

One scene at a time. Write the plan (§5) down before touching `storyboard.json`.

## 1. Only five grammars accept beats

`src/schema/rules.ts` decides which actions have a renderer. Choosing outside this table produces a warning or an error, not a visual.

| Mode | `reveal` / `swap` / `emphasize` | `camera` | `move` |
|---|---|---|---|
| `motion` + `kinetic-title` / `title-card` / `lower-third` | yes | yes | — |
| `motion` + `icon-stack` | **warns** | yes | — |
| `text` | yes | yes | — |
| `flow` | yes, on the kicker line | yes | yes — `edge:<id>` only |
| `vector-space` | yes, on the kicker line | yes, at full amplitude | yes — `point:<id>` or `origin` |
| `chart` | **warns** | yes | — |
| `3d` `diagram` `product` `broll` `character` `dialogue` | warns | **errors** | **errors** |
| `stack` `isometric` `terminal` | — | — | — |

- **Never pick `stack`, `isometric` or `terminal`.** They are schema-only in Phase 3; `checkDeferredModes` fails the episode outright.
- A scene on a mode in the second-to-last row gets **zero beats**. If the line needs word-timed events, that mode is the wrong choice — say so and pick again rather than authoring beats that warn.
- `move` outside `flow`/`vector-space` is a hard error, and an address in the wrong vocabulary (`point:` on a `flow` scene, `node:`/`edge:` on a `vector-space` scene) is also a hard error.

## 2. Pick the grammar from the sentence's shape

| The narration line is… | Grammar | Why this one |
|---|---|---|
| two or more named parties with something passing between them ("the app asks the server", "GET, POST, PUT, DELETE") | `flow` **+ plate** (§3) | a packet travelling the edge *is* the sentence's verb |
| about nearness, similarity, search, retrieval, embeddings ("the question searches real documents") | `vector-space` | the orb easing to a point *is* the retrieval; the k-nearest glow lands as a consequence, not as a second instruction |
| one assertion with one pivot word, opening the reel | `motion` + `kinetic-title` | hook scene; the stagger spring fires on frame 1 |
| the single sentence the viewer should remember | `motion` + `title-card` | |
| a claim plus a qualifier, or any two-clause sentence | `motion` + `lower-third` | the kicker line takes the `swap`, the body holds the claim |
| a number or a trend | `chart` | **camera beats only** — put the wording in `onScreenText`, not in beats |
| a list of parallel items | `motion` + `icon-stack` | **camera beats only** |
| a line that only works over footage or a real product you already have | `broll` / `product` / `3d` | **no beats at all**; keep it under 6s |

One idea per scene (CLAUDE.md). If a line wants two grammars, split it into two scenes rather than stacking both.

Vary the grammar across the episode the way a real edit cuts between graphics and footage — but do not convert a scene to `flow`/`vector-space` for variety alone when the line names no parties and no search. A graph with nothing to send down it reads worse than a clean card, and `checkFlowScenes` warns on every node with no edge.

## 3. Novelty is measured, not reasoned about

`docs/benchmarks/grammar-pack.md`. Three phases running, reasoning about visual amplitude instead of measuring it produced a wrong prediction. Encode what was measured, not what sounds good:

- `visual_novelty_pct` compares 32x18 thumbnails one second apart and needs the **whole-frame mean** to move. Threshold 6.0. It measures large-area change, not detail.
- A `flow` graph on a bare dark plane produces **1-3**. `what-is-mcp/beat-3` converted to bare `flow`: novelty 40.0 -> **40.0**, unchanged. Brighter dashes and bigger packets were measured to be irrelevant to this number before they were kept for other reasons.
- The same graph over a ken-burns plate under a 0.55 scrim produces 9.5-40. Dropping `how-apis-work/beat-3`'s plate cost **84.4 -> 75.0** and failed the phase's decision rule.
- **A scene that needs novelty needs a full-frame moving backdrop behind it** — `backgroundAssetPath` plus `backgroundTreatment: "ken-burns"`, under a scrim. Thin strokes never carry it. If no plate exists, write the Gemini prompt (`visual-world`, then `/gemini-asset`) instead of hoping the diagram carries the frame.
- `static_pct` is a far lower bar: marching dashes and travelling packets clear it with no plate at all (27.0 -> 21.6 on the bare graph). Converting a scene to `flow`/`vector-space` buys motion either way; only *novelty* needs the plate.
- Leave `depthField: "auto"` on every scene. `"off"` with no background asset on a scene over 45 frames is exactly what `checkDepthCoverage` flags as scoring static, and the auto field plus the camera's default push is what took `full_frame_motion_pct` from 15% to 55%.
- Aggregates only move when **several** scenes change. One converted scene moved novelty on none of three episodes; a third of the runtime moved `how-rag-works`'s `static_pct` 24.2 -> 13.4. Plan the whole episode's grammar, not one showpiece scene.

## 4. Beat budget per scene

Measured off the two passing hand-authored episodes (`episodes/how-rag-works`, `episodes/how-apis-work`):

| Scene | `emphasize` + `reveal` | `swap` | `camera` | `move` |
|---|---|---|---|---|
| hook (under 60 frames) | 2 | 0 | **0** by default — under 30 frames of usable window; see `beat-derivation` §3 | 0 |
| body scene, 120-210 frames | 4-8 | 1-3 | exactly 2 (`close`, then `wide`) | `flow`: one per edge the line names; `vector-space`: 1-3 |
| takeaway | 3-5 | 1 | 2 | 0 |

Roughly **one non-camera beat per 2-3 narration words**. Past 4 camera beats, `checkCameraBeats` warns that it reads as a handheld wobble; past 4 `move` beats on `vector-space`, the orb never settles. A `flow` or `vector-space` scene with **no** `move` beat warns — the move is what makes the packet or the orb read as the thing being described.

## 5. Output: a plan, then hand off

Write one block per scene before editing anything:

```
scene beat-2 | vector-space | plate: none (depthField auto + ortho truck carries it)
  points: relevant(THE RELEVANT DOC, near), n1, n2, f1, f2 | cloudCount 260 | k=3 | query QUERY
  move: "searches" -> point:n1, "documents" -> point:relevant
  swap: "documents" -> REAL DOCUMENTS
  emphasize: rag, question, searches, live, before, writes, word
  camera: close @ "documents"-4, wide @ "word"
  novelty: measured 41.9 -> 45.2 with two scenes of this episode converted
```

Then invoke **`beat-derivation`** to turn the plan into schema-valid `beats[]` and validate it. Do not write `beats[]` from this skill — the anchor syntax, occurrence disambiguation and camera-offset arithmetic all live there, and getting them wrong is the one failure mode that makes a plan worthless.

Report the grammar chosen per scene, which scenes need a plate that does not exist yet, and the beat counts. Then stop for `/approve` — never go straight to a render.
