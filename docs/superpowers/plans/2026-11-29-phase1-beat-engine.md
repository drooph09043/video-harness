# Phase 1 plan — Beat engine

Spec: `docs/specs/phase1-beat-engine.md`. Branch: `feat/beat-engine`. Implementer: Sonnet.

## One deviation from the spec, made now rather than after the first render

Spec §4 flags (open question 5) that `emphasize`'s default audible SFX (20-25 beats/episode,
~15-20 ticks per 31s at volume 0.4) will likely be too busy and fight the -14 LUFS mix. Rather
than build it audible and walk it back after listening, `emphasize` ships **silent by default**
(no entry in the action→brief map), same policy as `reveal`. Only `swap` gets a default brief.
An author can still opt in per-beat via `sfxBrief`. This is a narrower §4 table, not a schema
change.

## Build order

1. `src/schema/beats.ts` — `beatActionSchema`, `sceneBeatSchema`, `normalizeWord`, `parseAnchor`,
   `resolveBeat`, `resolveBeats`, `TimedWord`, `ResolvedBeat`. Pure, no `fs`/React.
2. `src/schema/scene.ts` — add `beats` to `sceneSchema`, `fromBeat` to `sceneSfxCueSchema`.
3. `src/schema/index.ts` — `export * from "./beats"`.
4. Unit tests: `src/schema/beats.test.ts` (normalizeWord, anchor parsing, resolution incl. the
   edge cases in spec §3 — no words, no narration, punctuation, repeated word, out-of-range `#n`,
   frame beyond scene).
5. `scripts/lib/renderProps.ts` — `resolvedBeatsFor(episode, captionWords)`.
6. `scripts/lib/remotionCli.ts` — thread `resolvedBeats` into `buildEpisodeProps`.
7. `src/Episode.tsx` — `EpisodeProps.resolvedBeats`, pass `beats={resolvedBeats[scene.id] ?? []}`
   to `SceneVisual`.
8. `src/components/motion/beatPulse.ts` — `beatPulse`, `maxPulse`.
9. `src/components/motion/LowerThird.tsx`, `TitleCard.tsx` — `segments`/`emphasisFrames` props,
   re-spring on active segment change, emphasis rendering per spec §5.
10. `src/components/motion/KineticTitle.tsx` — `wordFrames`/`emphasisFrames` props.
11. `src/scenes/SceneVisual.tsx` — `beats` prop, `textBeats`/`emphasisBeats` split, segment
    folding, `indexBeatsByWord` helper, wiring into `motion`/`text` branches.
12. `scripts/commands/beats.ts` — the `beats(slug)` pipeline step per spec §4.
13. `scripts/cli.ts` — register `beats` in `USAGE`, `SLUG_COMMANDS`, the switch.
14. `scripts/commands/all.ts` — insert `beats` between `captions` and `lipsync`.
15. `src/schema/rules.ts` — `checkBeatAnchors` (errors), `checkBeatCoverage` (warnings), wired
    into `validateEpisodeRules`.
16. `src/schema/rules.test.ts` — cover the new checks.
17. `npm run build` / `tsc` sanity check, then `npx vitest run`.
18. Render a `still` for one benchmark scene before touching all three, to eyeball the emphasis
    pulse and segment swap visually (per CLAUDE.md's "render a still and check it" workflow).
19. Author beats into `how-apis-work`, `how-rag-works`, `what-is-mcp` per spec §7, reading each
    scene's real `captions/words.json`.
20. For each: `npm run reel -- beats <slug>` → `sfx` → `validate` → `render`; ffprobe-check the
    output.
21. `python scripts/qc/score.py` against the 3 new renders + the existing baseline renders in one
    comparison run (`--label baseline ... --label beat-engine ...`), output to
    `docs/benchmarks/beat-engine/`.
22. Write `docs/benchmarks/beat-engine.md`: numbers, delta vs. baseline, which spec §9 predictions
    held.
23. Commit everything on `feat/beat-engine`.
24. Report to the user and stop — no merge to `main`, no Phase 2, until they say so.

## Explicit non-goals (restating spec §8, so nothing drifts while implementing)

No camera renderer, no new visual modes, no `score.py`-in-render.ts, no automatic beat
derivation, no `transitionOut`, no touching `IconStack`/`chart`/`3d`/`diagram`/`product`/
`broll`/`character`/`dialogue`.
