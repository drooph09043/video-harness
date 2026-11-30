---
name: reel-research
description: Use when fact-checking a content reel's script before it is voiced — every checkable assertion gets a verdict and a proof note in research.md, the content-reel equivalent of an ad's claims[].proofNote.
---

# Reel research

Ads already require this: every `claims[]` entry needs a `proofNote` (`src/schema/episode.ts`, `ad-compliance`). Content reels have had no equivalent — a tech or finance explainer can ship a confidently wrong mechanism with nothing in the pipeline to catch it. This skill closes that gap.

## Run it before `tts`, not after

Every beat anchors to a narration word (`beat-derivation`). Softening a claim rewrites narration, which invalidates that scene's anchors and forces a re-run of `tts` -> `captions` -> `beats`. So the order is fixed:

```
script.md  ->  reel-research  ->  storyboard narration  ->  tts  ->  captions
           ->  creative-director  ->  beat-derivation  ->  /approve  ->  render
```

A claim found late is a full re-voice of that scene. Catch it here.

## What counts as a claim

Pull every line of narration that a viewer could be wrong about:

- **A number, date, version or proportion** — "90% of startups", "since 2021", "three times faster".
- **A mechanism assertion** — "a model's knowledge freezes the moment training ends". This is the category content reels get wrong most, and the one no existing rule catches.
- **A causal claim** — "X happens *because* Y".
- **A superlative or absolute** — "the only", "always", "never", "the fastest".
- **Named-product behaviour** — what a specific tool, API or protocol actually does, at a stated version.
- **An implied comparison** — "unlike traditional X" commits you to a fact about X.

Not claims: definitions you are introducing, analogies clearly flagged as analogies ("it's a library that stopped buying new books"), and the reel's own framing.

## Verdicts

Exactly one per claim:

| Verdict | Means | What it forces |
|---|---|---|
| `verified` | a source a reader could check says this | nothing; record the source |
| `soften` | directionally true, overstated as written | rewrite the narration to the weaker true form, **before `tts`** |
| `cut` | unsupported, or true only under conditions the reel has no room to state | remove the line; if it was a whole scene, the script loses a beat and `explainer-script` re-balances |
| `illustrative` | a made-up number used as an example, not as a fact | only legal if the reel says so on screen — the narration or `onScreenText` must mark it as an example |

`illustrative` exists because `episodes/how-apis-work` already does this honestly with its DNS/connect/server chart. It is a real option, not a loophole: an unmarked illustrative number is a `cut`.

## Proof notes

Same bar as `ad-compliance`: a proof note names something checkable — a spec section, a docs page, a paper, a dated measurement you ran. "Widely known", "common knowledge" and "the model said so" are not proof notes. A claim you cannot source is `soften` or `cut`, never `verified` with a vague note.

For mechanism claims, prefer the primary source: the RFC, the protocol spec, the vendor's own docs at a named version. Behaviour changes between versions, so record the version you checked.

## Output — `episodes/<slug>/research.md`

A content episode cannot carry `claims[]`: the field lives inside the `ad` block, and `episodeSchema`'s `superRefine` rejects an `ad` block on `kind: "content"`. So the record is a file next to `script.md`, and it is what `/approve` reads.

```markdown
# Research — how-rag-works

Checked 2026-11-30. Sources below are what a reviewer should re-check, not a bibliography.

| # | Claim (scene) | Verdict | Proof note |
|---|---|---|---|
| 1 | "A model's knowledge freezes the moment training ends" (beat-1) | verified | Model cards state a training-data cutoff; no post-training weight update between releases. Checked: <source>. |
| 2 | "RAG means the question searches a live set of real documents first" (beat-2) | soften | True of the standard retrieve-then-generate pipeline, not of every system called RAG. Narration changed from "RAG means" to "In RAG, the question searches…". |
| 3 | "<n>% of hallucinations disappear" (beat-4) | cut | No source gives a figure that generalises. Line removed. |

## Narration changes made
- beat-2: "RAG means the question searches…" -> "In RAG, the question searches…" (claim 2)
- beat-4: sentence removed (claim 3); scene re-voiced.

## Open
- Nothing. (Any remaining row is a blocker — see below.)
```

## The gate

- Every claim row carries a verdict and, if `verified`, a proof note.
- Every `soften` and `cut` is reflected in `storyboard.json`'s narration, and that scene's `tts` + `captions` have been re-run.
- `## Open` is empty. A non-empty `## Open` blocks `/approve` — report it rather than rendering around it.

Also apply CLAUDE.md's originality rule here: a claim that only works by naming a copyrighted character, franchise or a real person's words is a `cut`, regardless of whether it is true.
