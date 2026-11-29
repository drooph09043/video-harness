# Phase 2 spec — Camera, depth and motivated transitions

Status: spec. Branch: `feat/camera-engine` (stacked on `feat/beat-engine`). Phase 2 of 5.
Measured against `docs/benchmarks/beat-engine.md` using `scripts/qc/score.py`, same 3 episodes.

## 1. Problem statement

Phase 1 made the *content* change mid-scene. The *frame* still doesn't. Between beats every
pixel is frozen, which is why `static_pct` is still 74% on two of the three benchmarks after
Phase 1. `docs/research/AUDIT.md` root causes 3, 6 and 8 are this phase's.

**Root cause 3 — entrance-only motion vocabulary.** Every component springs in once and holds:
`LowerThird.tsx:26`, `TitleCard.tsx:38-42`, `KineticTitle.tsx:63-67`. The only continuous motion
in the whole harness is `EnvironmentBackdrop`'s Ken Burns, and it is a linear, unparallaxed
`interpolate` on a flat plate (`EnvironmentBackdrop.tsx:32-39`). Nothing moves the camera, no
layer moves at a different rate from any other, and nothing moves at all when no beat fires.

**Bug 1 — the Ken Burns is measurably broken, not just unexciting.** `EnvironmentBackdrop.tsx:29-39`
reads `frame` from `useCurrentFrame()` (scene-local — the component renders inside the per-scene
`Sequence` at `Episode.tsx:96-101`) but `durationInFrames` from `useVideoConfig()`, which returns
the **whole composition's** duration (928-968 frames for the benchmarks). The output range is
therefore keyed to an endpoint the local frame counter never reaches. `how-apis-work`'s `beat-2`
is 239 frames against a 968-frame composition, so its advertised 1 → 1.08 zoom actually reaches
1.0198. The translate reaches -3.9px instead of -16px. The fix needs the scene's own duration
passed in as a prop (§5).

**Bug 2 — `ThreeDStage`'s `CameraRig` has the identical bug.** `ThreeDStage.tsx:18-21` computes
`t = frame / Math.max(durationInFrames - 1, 1)` with the same composition-wide duration, so an
"orbit" preset completes ~20% of one revolution in a 200-frame scene, and the audit's note that
the rig uses linear `t` (root cause 6) compounds it. **This is real but not benchmark-verifiable
in this phase**: none of `how-apis-work` / `how-rag-works` / `what-is-mcp` uses `mode: "3d"`. Fix
it because it is two lines once `sceneDurationInFrames` exists (§5), but it must not be used to
justify scope, and it must not appear in any claim about this phase's measured results.

**Root cause 8 — `transitionOut` is dead schema.** `src/schema/scene.ts:61` declares it and
defaults it to `"cut"`; `Episode.tsx:102` only ever passes `scene.transitionIn` to
`SceneTransition`. `SceneTransition.tsx:21-62` has no concept of an exit at all — its five types
are all entrance effects keyed off `frame` from scene start. There are no motivated transitions.

**Finding 3 — the benchmark-scoping trap (the most important constraint in this spec).**
Only `how-apis-work` has background art: `beat-1` / `beat-2` / `beat-3` / `takeaway` carry
`backgroundAssetPath` + `backgroundTreatment: "ken-burns"`. `how-rag-works` and `what-is-mcp` are
six `motion` scenes each with `backgroundTreatment: "still"` and **no `backgroundAssetPath`**, so
`backgroundAssetPathsFor` (`renderProps.ts:120-136`) emits nothing for them, so
`SceneVisual.tsx:101-115`'s `withBackground()` never renders an `EnvironmentBackdrop`. **Any work
confined to `EnvironmentBackdrop` moves zero pixels on 2 of the 3 measured episodes.** This is
exactly the shape of the failure Phase 1 nearly shipped, where lower-third text swaps scored 0%
novelty until `SwapFlash` put a change across the whole frame. Phase 2 therefore builds its depth
layers *procedurally from brand tokens*, so a scene with no art gets the same camera, the same
parallax and the same idle motion as a scene with art. No new asset-generation step, no paid API,
no new art: the three layers are the (optional) backdrop, a code-drawn brand field, and the
existing text content.

**What `score.py` can see**, since it constrains every amplitude in this spec:
- `full_frame_motion_pct` (`score.py:58-59,76`): a 4×4 grid over the 144×256 proxy; a cell is
  "moving" when its mean abs diff between 6fps samples exceeds `STATIC_THR = 0.6` (of 255), and
  the metric counts frames where >12 of the 16 cells move. One proxy pixel = 7.5 real pixels; one
  analysis step = 5 frames. A *translating textured layer* lights all 16 cells; a translating
  **flat fill lights none**, because a uniform colour moved is pixel-identical.
- `visual_novelty_pct` (`score.py:62-67`): 32×18 thumbnails (one block = 8 proxy px = 60 real px)
  compared 1s apart against `NOVELTY_THR = 6.0`. Features smaller than one block average away.
  Only *large, high-contrast, fast-moving* content registers.
- `static_pct` / `dead_hold_count` / `longest_static_s` (`score.py:46-56`): whole-frame mean abs
  diff vs. the same 0.6, runs longer than `STATIC_RUN_S = 1.5`. Any continuous motion anywhere in
  the frame kills these.

The calibration point that matters: `how-apis-work` scores `full_frame_motion_pct` **76.2%** on a
Ken Burns that is provably only moving 2%, because the moving thing is a *photograph* — texture
everywhere. The two art-less episodes score 15.1 / 15.7%, entirely from Phase 1's `SwapFlash`.
Give them a textured, continuously-moving layer and this metric should behave like
`how-apis-work`'s.

## 2. The camera primitive

New file `src/components/motion/camera.ts` — pure functions only, no React, no state, no
`useFrame`, no `Math.random()`. Imports `Easing` and `interpolate` from `remotion`, nothing else.
**No new npm dependency** anywhere in this phase (see §10 on `@remotion/transitions`).

```ts
/** Named camera positions a `camera` beat can ask for. Keep this list closed and small —
 *  src/schema/camera.ts re-exports it so validate can check a beat's target. */
export type CameraTarget = "wide" | "close" | "left" | "right" | "up" | "down" | "reset";

/** Normalised camera state. x/y are in real composition pixels at the far plane. */
export type CameraState = { scale: number; x: number; y: number };

export const CAMERA_TARGETS: Record<CameraTarget, CameraState> = {
  reset: { scale: 1.00, x:   0, y:   0 },
  wide:  { scale: 1.00, x:   0, y:   0 },
  close: { scale: 1.14, x:   0, y:   0 },
  left:  { scale: 1.06, x:  56, y:   0 },   // camera trucks left => content moves right
  right: { scale: 1.06, x: -56, y:   0 },
  up:    { scale: 1.06, x:   0, y:  48 },
  down:  { scale: 1.06, x:   0, y: -48 },
};

export type CameraKey = { frame: number; target: CameraTarget };

/** Frames a move takes to complete once its key fires. 0.6s at 30fps. */
export const MOVE_FRAMES = 18;

/**
 * The camera's far-plane state at a scene-local frame. Pure: (frame, keys, opts) -> state.
 * Between keys the camera holds; across a key it eases with Easing.inOut(Easing.cubic) over
 * MOVE_FRAMES. Idle secondary motion (§4) is added on top and is never zero.
 */
export const cameraStateAt = (
  frame: number,
  keys: CameraKey[],
  opts: {
    fps: number;
    sceneDurationInFrames: number;
    /** Deterministic seed — `${episodeSlug}:${sceneId}`. Drives idle phase only. */
    seed: string;
    /** Suppresses the default move when the scene's own backdrop already owns the drift (§5). */
    idleOnly?: boolean;
  },
): CameraState;
```

**Behaviour.**
1. *Base track.* If `keys` is non-empty, prepend an implicit `{ frame: 0, target: "wide" }` unless
   a key already lands at frame ≤ 0. For a frame between key *i* and key *i+1*, the state is
   `interpolate(frame, [k.frame, k.frame + MOVE_FRAMES], [prev, next], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" })` applied
   component-wise to `scale`/`x`/`y`.
2. *Default move* — what a scene with **no** `camera` beats gets, and the generalised replacement
   for the broken linear Ken Burns. A single eased push over the scene's own duration:
   `scale = interpolate(frame, [0, sceneDurationInFrames], [1.0, 1.07], { easing: Easing.out(Easing.quad), extrapolateRight: "clamp" })`,
   with `x = interpolate(frame, [0, sceneDurationInFrames], [0, dirX * 34], { easing: Easing.out(Easing.quad) })`
   where `dirX = hashSeed(seed) % 2 ? 1 : -1`. Suppressed when `idleOnly` is set.
3. *Idle.* Always added, keys or not (§4).

Keys are **sorted by frame and de-duplicated** (last key at a frame wins), so two `camera` beats
anchored to the same word cannot fight.

```ts
/** FNV-1a over the seed string. The only source of "randomness" in this phase; same seed
 *  always yields the same number, so renders are reproducible frame-for-frame. */
export const hashSeed = (seed: string): number;
```

### How it composes with existing per-frame rendering

The camera is applied as a **wrapping CSS transform on depth-layer containers**, never by
rewriting any existing component's own animation. `LowerThird`, `TitleCard`, `KineticTitle`,
`EmphasisText` and `SwapFlash` are untouched: their springs, pulses and segment logic keep
running exactly as Phase 1 shipped them, inside a container that is itself moving. Two nested
transforms multiply, which is the correct composition — a word pulsing while the camera pushes
reads as a word pulsing during a push.

**It must affect content, not only the background** — finding 3 makes that non-negotiable, since
two episodes have no background to move. But the content layer carries the only hard constraint
in the file: `CLAUDE.md`'s safe areas. So the camera is applied at **three different depths**, and
the near (content) depth is clamped:

```ts
export type DepthLayer = "far" | "mid" | "near";
export const DEPTH: Record<DepthLayer, number> = { far: 1, mid: 0.55, near: 0.12 };

/**
 * Turns a camera state into the CSS for one depth layer.
 * far/mid are decorative and may clip — they are rendered with BLEED so translation never
 * exposes the composition edge. near is clamped to stay inside CLAUDE.md's base safe margins.
 */
export const layerStyle = (
  state: CameraState,
  layer: DepthLayer,
  safeArea: SafeArea,
): React.CSSProperties;
```

- `far` / `mid`: `scale = BLEED * (1 + (state.scale - 1) * DEPTH[layer])`, `translate = state.{x,y} * DEPTH[layer]`.
  `BLEED = 1.14`, sized so the worst case (far translate 56px on a 1080px width = 5.2%, plus the
  1.14 push) never reveals the edge. The stage sets `overflow: hidden`.
- `near`: scale is clamped to `[0.985, 1.0]` — **scale-down only**, because scaling content up
  pushes every anchored edge outward past its safe margin. Translation passes through
  `clampNearOffset`:

```ts
/** CLAUDE.md's hard minimums for 9:16, independent of the format's own (larger) safeArea. */
const BASE_MARGIN = { top: 150, bottom: 150, left: 80, right: 80 };

/** Per-axis clamp so an anchored element keeps >= BASE_MARGIN clearance on every edge.
 *  For 9:16 (safeArea 150/220/80/160) this yields dx in [0, +80], dy in [-70, 0]. */
export const clampNearOffset = (
  offset: { x: number; y: number },
  safeArea: SafeArea,
): { x: number; y: number };
```

The clamp is asymmetric by construction (a 9:16 `LowerThird` sits exactly on the 80px left and
can only move right). So the near layer's idle (§4) uses a **one-sided oscillation** —
`A * (1 - cos θ) / 2`, range `[0, A]` rather than `[-A, +A]` — fed through `clampNearOffset`,
with `A = 12px`. The result: the world moves, the subject is nearly locked. That is both the safe
reading and the correct one for 2D parallax.

Captions are **deliberately outside the camera**: `Caption` is a sibling of `SceneVisual` in
`Episode.tsx:117-119`, so nothing in this phase moves a caption word. Same for `DisclaimerBar`,
`OfferBadge` and `CTAEndCard`. Legibility-critical overlays stay pinned.

### Stage component

New file `src/components/motion/CameraStage.tsx`:

```ts
type Props = {
  /** Scene-local camera keys resolved from `camera` beats (§6). */
  keys: CameraKey[];
  sceneDurationInFrames: number;
  seed: string;
  idleOnly?: boolean;
  /** Rendered at far depth, behind everything — the EnvironmentBackdrop, when the scene has one. */
  far?: React.ReactNode;
  /** Rendered at mid depth — the ParallaxField (§3). */
  mid?: React.ReactNode;
  /** The scene's own template output, at near depth. */
  children: React.ReactNode;
};
```

It calls `useCurrentFrame()`, `useVideoConfig()` (for `fps`/`width`/`height` only — never for
duration), `getFormatByDimensions` for the safe area, and emits three nested `AbsoluteFill`s with
`layerStyle(state, layer, safeArea)`. It is the **reusable camera primitive Phase 3 inherits**:
Phase 3's `isometric` mode is specified to drive an orthographic truck from `cameraStateAt`'s
`x`/`y`, which is why `CameraState` is expressed as scale+offset rather than as a CSS string.
Phase 2 builds the primitive and no Phase 3 visual mode.

## 3. Depth and parallax

### Layer construction — no new asset pipeline

| depth | scene **with** a backdrop | scene **without** one (2 of 3 benchmarks) |
|---|---|---|
| far | `EnvironmentBackdrop` (the Gemini plate) | brand-token gradient wash: `radial-gradient` from `brand.colors.background` to a 6%-lightened mix with `brand.colors.primary`, drawn by `ParallaxField` at `variant: "wash"` |
| mid | `ParallaxField` at `variant: "blobs"` | same |
| near | the existing `LowerThird` / `TitleCard` / `KineticTitle` / `IconStack` / `AnimatedChart` output | same |

### `src/components/motion/ParallaxField.tsx`

The whole answer to finding 3, and the only new drawn element in this phase.

```ts
type Props = {
  /** Deterministic — `${episodeSlug}:${sceneId}`. Same seed, same field, every render. */
  seed: string;
  variant: "wash" | "blobs";
  /** Scene-local frames of this scene's beats, so the field reacts rather than just drifting. */
  beatFrames?: number[];
};
```

- **Geometry.** A deterministic **3-column × 4-row jittered grid of 12 soft radial blobs** across
  the *full composition* (not the safe box). Grid placement is the point: it guarantees every one
  of `score.py`'s 16 analysis cells contains blob coverage, so a translation moves all of them.
  Per blob *i*, from `hashSeed(`${seed}:${i}`)`: jitter ±18% of a cell in x and y, diameter
  380–560px, and a colour picked round-robin from `brand.colors.primary` / `accent` / `muted`.
- **Drawing.** Each blob is an `AbsoluteFill`-positioned `div` with
  `background: radial-gradient(circle, <color><alphaHex> 0%, transparent 70%)` — **not**
  `filter: blur()`, which would cost a full-frame Chrome blur every frame of every scene.
  Opacity 0.10–0.22, so on `#0B0F17` the effective grey contrast is ~12–26 of 255 (see §4's budget).
- **`wash` variant** is one full-frame gradient, no blobs — the far-plane stand-in for a missing
  photographic plate. Low contrast on purpose; it is there so the far depth is not a flat fill
  (a translating flat fill is literally a no-op to the metrics and to the eye).
- **Beat reaction.** Each blob's opacity is multiplied by `1 + 0.35 * maxPulse(frame, beatFrames, fps)`,
  reusing `src/components/motion/beatPulse.ts` unchanged. This is how Phase 1's rhythm reaches
  the new layers without any new timing concept.
- No `useState`, no `useMemo` over frame-dependent values, no randomness that isn't `hashSeed`.

### Opt-out

`src/schema/visual.ts` gains one **additive, defaulted** field on `motionVisual`, `textVisual`
and the shared `generatedBackground` object:

```ts
depthField: z.enum(["auto", "off"]).default("auto"),
```

`"auto"` renders the field; `"off"` renders far/mid as nothing and leaves only the camera on the
near layer. Additive with a default, so every existing storyboard keeps validating untouched.
Flagged here because it touches a schema Phase 1 shipped against — it adds no required field and
no enum member to anything Phase 1 wrote.

## 4. Idle secondary motion

The default state of the frame is "moving slowly", not "frozen". Idle is **always added**, with
or without camera beats, and it is the single mechanism responsible for `static_pct` and
`dead_hold_count`.

```ts
/** Scene-local, layer-specific idle offset. Added to the camera state before layerStyle(). */
export const idleOffset = (
  frame: number,
  fps: number,
  seed: string,
  layer: DepthLayer,
): { x: number; y: number; scale: number };
```

**Exact definition.** Three sinusoidal components per axis, with deliberately non-commensurate
periods so their turnarounds never coincide and the aggregate velocity never reaches zero:

| component | period | far amplitude | phase |
|---|---|---|---|
| A | 6.0s (180 frames) | x: 40px, y: 14px | `2π · (hashSeed(seed+":a") mod 1000) / 1000` |
| B | 8.5s (255 frames) | x: 22px, y: 26px | `…+":b"…` |
| C | 11.0s (330 frames) | x: 12px, y: 10px, scale: ±0.012 | `…+":c"…` |

`x(frame) = Σ Aₖ · sin(2π · frame / Pₖ + φₖ)`, mid amplitudes × `DEPTH.mid`, near amplitudes
× `DEPTH.near` **and** rectified one-sided (`(1 - cos)/2`, see §2) then `clampNearOffset`ed.
Easing is intrinsic to the sinusoid; no `Easing.*` call is needed and none should be added.

**Amplitude budget — why these numbers and not smaller ones.** For a cell of the 4×4 grid to
read as moving, its mean abs diff per 1/6s step must exceed 0.6/255. Approximating a blob field
of grey contrast `C` covering fraction `a` of a cell with feature width `w` proxy-px, moving `d`
proxy-px per step: `diff ≈ C · a · (2d / w)`. With `C ≈ 26` (0.22 primary over `#0B0F17`),
`a ≈ 0.25`, `w ≈ 60 proxy-px` (a 450px blob), component A alone peaks at
`40px · 2π / 6s = 42 real px/s = 7 real px/step = 0.93 proxy px/step`, giving
`26 · 0.25 · (2·0.93/60) ≈ 0.20` — **below threshold on its own**, which is exactly the trap
Phase 1 fell into. It clears only because a blob's *edge gradient* is far steeper than its full
width (the effective `w` at the gradient shoulder is ~15 proxy-px, giving ≈0.8), and because
three components plus the camera's default push (1.0 → 1.07 over the scene, which at the frame
edge is ~38px of displacement) sum. **This arithmetic is approximate and is this spec's single
biggest measurement risk — see §9.1.** The implementer must render *one* episode and score it
before authoring all three; if `full_frame_motion_pct` has not cleared 20% on `how-rag-works`,
the lever is amplitude and blob contrast (raise component A to 64px and blob opacity to 0.30),
not a different design and not a looser threshold.

**Composition with Phase 1's beat motion — avoiding jitter.** Three rules, all enforced by
construction rather than by taste:
1. **Different spatial scope.** Idle moves *containers*; beats move *glyphs* (`EmphasisText`'s
   per-token `scale`/`translate`) and *full-frame opacity* (`SwapFlash`). They never animate the
   same CSS property on the same element, so they cannot fight numerically.
2. **Different frequency band.** Idle periods are 6–11s; `beatPulse` is a 1s window and
   `SwapFlash` a 14-frame ramp. An order of magnitude apart reads as "a moving world with
   punctuation", not as two competing motions.
3. **No beat-triggered camera unless asked.** A `camera` beat is explicit (§6). `reveal` /
   `swap` / `emphasize` beats never move the camera. The one exception is `ParallaxField`'s
   opacity lift, which is a brightness change, not a positional one.

## 5. The eased Ken Burns fix

**Bug 1, minimally and completely.** `src/components/assets/EnvironmentBackdrop.tsx` gains one
prop:

```ts
/** The *scene's* duration, not the composition's. useVideoConfig().durationInFrames is the whole
 *  composition (this renders inside a per-scene Sequence), which made the ken-burns range
 *  unreachable — a 239-frame scene in a 968-frame composition only reached scale 1.0198. */
sceneDurationInFrames?: number;
```

and `const span = sceneDurationInFrames ?? durationInFrames;` replaces both uses of
`durationInFrames` at lines 34 and 38. The fallback keeps the component standalone-usable; its
doc comment must say the fallback is wrong inside a `Sequence`. The two `interpolate` calls gain
`{ easing: Easing.inOut(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" }` —
the audit's "no easing" complaint, fixed in the same edit.

`SceneVisual` supplies it. `src/Episode.tsx:95` already has the per-scene `durationInFrames` in
its `placed` array; it passes `sceneDurationInFrames={durationInFrames}` to `SceneVisual`, which
gains the matching prop and forwards it to `EnvironmentBackdrop`, to `CameraStage`, and to
`ThreeDStage` (bug 2 — `ThreeDStage.tsx:17-21`'s `CameraRig` takes the same optional prop and
uses it for `t`; while there, `t` goes through `Easing.inOut(Easing.cubic)` for the `dolly` and
`push-in` presets, and stays linear for `orbit`, where constant angular velocity is correct).
**Bug 2 is unmeasurable by this phase's benchmarks — no benchmark episode uses `mode: "3d"` — and
must not be cited in any results claim.**

**"Layered cut-outs instead of linear zoom", without new art.** There are no cut-out assets and
this phase creates none. The audit's intent — depth, not a flat plate sliding — is delivered by
composition instead: the plate sits at far depth under `CameraStage`, `ParallaxField`'s blobs sit
at mid depth moving at 0.55×, and the text sits near and nearly locked. Three rates, one flat
plate, genuine parallax.

**Avoiding compounded drift.** When a scene has `backgroundTreatment: "ken-burns"`, the plate is
already drifting under its own interpolation. `SceneVisual` therefore passes `idleOnly: true` to
`CameraStage` for that scene, suppressing the camera's *default move* (§2.2) while keeping idle
and any explicit `camera` beats. One scene, one authority for the slow push.

**Optional, default-off, explicitly a stretch:** a `plateSplit` treatment that renders the same
backdrop image a second time at scale 1.25 with a `mask-image: linear-gradient(transparent 55%, black 80%)`
and runs it at mid depth — a pseudo cut-out foreground from existing art. It risks reading as a
double-exposure ghost, only 1 of 3 benchmarks could use it, and nothing in §8's verification
depends on it. Build it only if time remains after the benchmark re-score.

## 6. The `camera` beat action, made real

`beatActionSchema` already contains `"camera"` (`src/schema/beats.ts:3`) and `resolveBeat` already
passes a camera beat's `text` through verbatim (`beats.ts:135-136` only special-cases
`emphasize`). So a `camera` beat already resolves to `{ action: "camera", frame, text, index }`
today and draws nothing. Phase 2 gives it meaning:

**`text` is the camera target.** A `camera` beat's `text` must be one of `CameraTarget`'s seven
values; absent, it defaults to `"close"`. No new field, no new enum member, no change to any
shape Phase 1 persisted — a storyboard written for Phase 1 keeps parsing byte-for-byte.
`offsetFrames` keeps its Phase 1 meaning (negative lands the move slightly before the word, which
is usually what you want for a camera). `sfx` keeps its meaning but `camera` stays **absent from
`scripts/commands/beats.ts`'s default brief map**, so camera beats generate no audio, nothing in
`scene.sfx` changes, no `fromBeat` cue goes stale, and this phase cannot regress
`true_peak_dbtp` the way Phase 1's `emphasize` ticks nearly did. An author who wants a whoosh on
a push sets `sfxBrief` explicitly.

**The one schema change.** New file `src/schema/camera.ts` exporting
`cameraTargetSchema = z.enum([...])` and the `CameraTarget` type; `src/schema/beats.ts`'s
existing `superRefine` gains one clause:

```ts
if (beat.action === "camera" && beat.text && !cameraTargetSchema.safeParse(beat.text).success) {
  ctx.addIssue({ code: "custom", path: ["text"],
    message: `camera beat target "${beat.text}" is not one of: ${CAMERA_TARGETS_LIST}` });
}
```

Validation-only, additive, and unreachable for every storyboard written so far (none uses a
`camera` beat). `src/schema/index.ts` adds `export * from "./camera"`. `src/components/motion/camera.ts`
imports the type from the schema so there is exactly one vocabulary.

**Wiring.** `SceneVisual` adds, alongside Phase 1's existing `textBeats` / `emphasisBeats` splits
at `SceneVisual.tsx:88-89`:

```ts
const cameraKeys: CameraKey[] = beats
  .filter((b) => b.action === "camera")
  .map((b) => ({ frame: b.frame, target: (b.text || "close") as CameraTarget }));
```

and passes them to `CameraStage`. `SceneVisual`'s `withBackground()` (`SceneVisual.tsx:101-115`)
is **replaced** by a `withCamera()` that always wraps — background or not, which is the whole
point of finding 3 — composing far/mid/near as in §3. It applies to `motion`, `text` and `chart`
(`chart` is wrapper-only: `AnimatedChart` itself is untouched, but `how-apis-work`'s 192-frame
`beat-4` chart is that episode's single largest dead hold and the wrapper is the cheapest way to
break it). `character` / `dialogue` keep today's `withBackground` behaviour plus the fixed
`sceneDurationInFrames`; `3d` / `diagram` / `product` / `broll` are untouched.

## 7. Motivated transitions

### `transitionOut`, for real

**Mechanism: a tail-end effect inside the existing `Sequence` boundaries. No overlap.** This is a
decision, not a default:

- Overlapping consecutive scenes would require changing `Episode.tsx:76-82`'s `placed` cursor
  *and* `calculateEpisodeMetadata`'s duration sum (`Episode.tsx:148-154`). That shortens the
  rendered video by (n−1) × overlap, which breaks like-for-like comparison against
  `docs/benchmarks/beat-engine/` — `score.py`'s per-second metrics are duration-normalised but
  `cuts_per_min` and the contact sheets are not, and a phase whose headline is "we moved the
  numbers" must not also move the denominator.
- Overlap would also double-play narration at every boundary, since each scene's `<Audio>` lives
  inside its own `Sequence` (`Episode.tsx:111-113`).

So: `SceneTransition` gains `outType?: Transition`, `outDurationInFrames?: number` (default 12)
and `sceneDurationInFrames: number`, and applies the out effect over the scene's final
`outDurationInFrames` frames, computing `outProgress = interpolate(frame, [sceneDurationInFrames - outDurationInFrames, sceneDurationInFrames], [0, 1], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" })`.
In/out effects multiply into one style object; they never overlap in time for any scene longer
than 27 frames, and `SceneTransition` clamps `outDurationInFrames` to
`Math.min(outDurationInFrames, Math.floor(sceneDurationInFrames / 3))` for short hooks.
`Episode.tsx:102` becomes `<SceneTransition type={scene.transitionIn} outType={scene.transitionOut} sceneDurationInFrames={durationInFrames} …>`.

**Known limitation, stated rather than hidden:** without overlap, a `fade` out followed by a
`fade` in is a dip-to-background, not an A-over-B cross-dissolve. That is acceptable for `cut` /
`fade` / `slide` / `zoom` / `wipe`, and it is *why* the new type below is a whip.

### The new type: `whip`

`transitionSchema` (`src/schema/scene.ts:5-11`) gains `"whip"` — an additive enum member;
existing storyboards are unaffected.

**Why whip and not the audit's other two.** *Mask-from-element* needs the on-screen geometry of a
specific element to build the mask, which means measuring the DOM at render time — not a pure
function of `useCurrentFrame()`, and not safely deterministic across Remotion's parallel render
workers. *Match-cut* needs a shared element tracked across two scenes, i.e. a cross-scene element
registry that doesn't exist and that properly belongs with Phase 3's grammar pack. *Whip* needs
neither: it is a fast directional translate plus a short motion blur, it reuses the camera
primitive's own axis vocabulary, it needs no art, and — decisively for a non-overlapping
architecture — **its two halves read as one gesture precisely because they don't overlap**. The
outgoing scene's last ~8 frames accelerate out along axis *d*; the incoming scene's first ~8
frames decelerate in from the same axis *d*. The eye reads a single camera whip across the cut.

New file `src/components/motion/Whip.tsx` (sibling of `ShapeWipe.tsx`, same shape of component):
translate `0 → ±120%` along the axis with `Easing.in(Easing.cubic)` on the way out and
`Easing.out(Easing.cubic)` on the way in, plus `filter: blur(${18 * progress}px)` and
`opacity: 1 - 0.6 * progress`. The blur runs for ≤8 frames per boundary, so the per-frame Chrome
blur cost this spec refused in §3 is bounded at ~80 frames across a whole episode.

**Direction coordination.** `Episode.tsx` derives a per-boundary axis deterministically so the
two halves agree without any new storyboard field: `axis = hashSeed(`${episode.slug}:${sceneIndex}`) % 2 ? "x" : "y"`,
sign alternating with `sceneIndex`. Scene *k* receives `outAxis` for boundary *k*; scene *k+1*
receives the same boundary's axis as `inAxis`. If a scene's `transitionOut` is `whip` and the next
scene's `transitionIn` is not, validate warns (§8) — the whip would fly out and nothing would
catch it.

## 8. Validation

In `src/schema/rules.ts`, reusing `parseAnchor` / `resolveBeat` and the existing `loadSceneWords`
(`rules.ts:325-345`).

**Amend `checkBeatCoverage` (`rules.ts:399-470`):**
- **Delete** the `action === "camera"` → "has no renderer until Phase 2" warning (`rules.ts:412-417`).
  It is false from this phase on, and leaving it would train authors to ignore warnings.
- Make the `BEAT_RENDERABLE_TEMPLATES` check (`rules.ts:397,405-410`) action-aware: `camera` beats
  render on *any* `motion` template, on `text`, and on `chart`, so a camera beat on `icon-stack`
  must stop warning. `reveal` / `swap` / `emphasize` keep today's template restriction.
- The "holds for Ns with no beats" density warning (`rules.ts:457-463`) is now wrong for scenes
  with `depthField: "auto"` — idle motion means such a scene is never truly static. Downgrade its
  wording to "has no beats; relies on idle camera motion only" and keep it, since a scene with no
  beats still fails `visual_novelty_pct`.

**New `checkCameraBeats` → errors:**
- a `camera` beat whose `text` is a non-empty string that isn't a `CameraTarget` (caught by zod
  too, but the rules message can name the scene and nearest valid target);
- a `camera` beat on a scene whose mode has no `CameraStage` (`3d` / `diagram` / `product` /
  `broll` / `character` / `dialogue`) — "no camera renderer for this visual mode".

**New `checkCameraBeats` → warnings:**
- two `camera` beats resolving less than `MOVE_FRAMES` (18) apart — "the second move interrupts
  the first; they will read as a jitter, not two moves";
- more than 4 `camera` beats in one scene — "a move every ~1.5s reads as a handheld wobble";
- a `camera` beat resolving within `MOVE_FRAMES` of the scene end — "the move never completes";
- a scene with `depthField: "off"`, no `backgroundAssetPath`, and `durationInFrames > 45` —
  "nothing on the far or mid plane can move; this scene will score as static".

**New `checkTransitions` → warnings:**
- `transitionOut: "whip"` on the last scene of an episode (or of an ad cut) — "nothing follows to
  catch the whip";
- `transitionOut: "whip"` where the next scene's `transitionIn` is not `"whip"`, or the reverse —
  "an unmotivated half-whip";
- any `transitionOut` other than `"cut"` on a scene shorter than 36 frames — "the out effect eats
  a third of the scene".

All new checks are additive; nothing that validates today starts failing, except a storyboard
that hand-wrote an invalid `camera` beat target, which no storyboard has.

## 9. Benchmark verification plan

Re-score all three episodes against `docs/benchmarks/beat-engine/` (the Phase 1 numbers; note
that doc's own warning that `episodes/*/out/final/` gets overwritten each phase, so the Phase 1
MP4s must be copied aside before re-rendering, the way Phase 1 did with
`docs/benchmarks/baseline/blind/`). Invocation stays
`--label beat-engine <3> --label camera-engine <3> --out docs/benchmarks/camera-engine`.

### Storyboard edits needed to exercise the features

Deliberately small — most of this phase applies by *default*, and proving that is part of the
test.

1. **Nothing at all is needed for idle motion, the parallax field, the eased default push, or the
   Ken Burns fix.** They apply to every `motion` / `text` / `chart` scene with no storyboard
   change. Verify this first on `how-rag-works` alone, before touching any JSON.
2. **`camera` beats:** add 2 per `beat-*` scene in each episode (12 per episode across the four
   body scenes), anchored to content words already used by the existing `swap` beats so no new
   transcript matching is needed — e.g. `{ "at": "word:library", "action": "camera", "text": "close", "offsetFrames": -4 }`
   paired with a later `{ "at": "word:books", "action": "camera", "text": "wide" }`. Keep them
   ≥18 frames apart (§8). Hooks (40–47 frames) get none; a 0.6s move in a 1.3s scene is a wobble.
3. **`transitionOut`:** set `"whip"` on `beat-1`, `beat-2`, `beat-3` and the matching
   `transitionIn: "whip"` on `beat-2`, `beat-3`, `beat-4` in all three episodes — three motivated
   boundaries per episode. Leave `hook → beat-1` and `beat-4 → takeaway` on their existing
   `cut`/`fade` so the contact sheet shows both kinds side by side. **Scene durations are not
   touched**, so total duration stays 32.3 / 31.3 / 31.0s and the comparison stays like-for-like.
4. **One control:** set `depthField: "off"` on `what-is-mcp`'s `takeaway` only. If the metrics
   show that scene reverting to a dead hold while its neighbours don't, the field is provably the
   thing doing the work rather than some incidental render change.

### Predictions, calibrated against Phase 1 getting this wrong

Phase 1 predicted novelty 25–40% from text swaps and measured ~0 until a full-frame flash was
added. The lesson applied here: **predict per-metric, and say which predictions rest on
arithmetic that has not been measured.**

| metric | now (Phase 1) | predicted | confidence |
|---|---|---|---|
| `full_frame_motion_pct` | 76.2 / 15.1 / 15.7 | 80–95 / **60–90** / **60–90** | **High** for the two low ones — `how-apis-work` already scores 76% on a plate that provably only moves 2%, which is a direct empirical calibration for "a moving textured full-frame layer saturates this metric". Clears the `<20` flag on 2 episodes. |
| `static_pct` | 15.5 / 74.2 / 74.1 | 2–10 across all three | **High.** Continuous idle motion on a textured layer breaks the whole-frame 0.6 threshold by construction. Clears the `>15%` flag on all 3. |
| `dead_hold_count` | 1 / 7 / 5 | 0 across all three | **High**, same reason. Also fixes the Phase 1 artefact where chopping one long hold into several *raised* this count. |
| `longest_static_s` | 4.5 / 4.3 / 3.7 | <1.0 | **High.** |
| `visual_novelty_pct` | 31.2 / 19.4 / 10.0 | 40–70 | **Low — this is the prediction most likely to be wrong, and this spec says so up front.** The 32×18 / 6.0 bar needs the picture to change *substantially* second-to-second. Blobs ≥380px survive the 60px-block downsample and the camera moves ~40–60px/s, which *should* clear 6.0 — but that is the same class of arithmetic that was wrong in Phase 1. If it lands flat, the lever is bigger/higher-contrast blobs and larger `camera` target offsets, measured on one episode first. Clearing the `<40` flag is plausible but is **not** being claimed. |
| `cuts_per_min` | 7.4 / 0.0 / 0.0 | 7–12 / 3–8 / 3–8 | **Medium.** Two episodes score 0.0 today *despite* six real scene boundaries, because every scene looks alike to ffmpeg's `scene>0.20`. A whip (full-frame translate + blur + opacity drop) is a much bigger frame delta than a cut between two dark text cards, so three whips per episode should register; whether it reaches 8/min is uncertain. |
| `motion_energy_cv` | 2.93 / 2.23 / 2.23 | may **fall** | **Expected regression, accepted.** Raising the motion floor everywhere raises the mean and flattens the coefficient of variation. The metric measures rhythm-versus-uniformity, and a continuously-moving bed is genuinely less spiky. Report it; do not tune for it. |
| `true_peak_dbtp` | -0.1 / -0.0 / 0.2 | unchanged | **High** — no audio changes at all this phase (§6: `camera` beats generate no SFX). |

**Decision rule** (`scripts/qc/README.md` §5): ≥2 flags fixed, or blind rubric +0.5. On the
backdrop-less episodes the predicted path to 3 cleared flags is `static>15%` + `dead holds` +
`little camera/parallax motion`. If only `static_pct` and `dead_hold_count` clear — which is the
high-confidence subset — the phase still meets the bar on 2 of 3 episodes. Run the blind-rename
workflow this time rather than skipping it as Phase 1 did; "the world now moves" is exactly the
kind of change a human rubric scores and a thumbnail metric under-reads.

## 10. Out of scope

- **Phase 3** — all new visual modes (`flow`, `stack`, `terminal`, `isometric`, `vector-space`).
  This phase ships the reusable `cameraStateAt` / `CameraState` primitive that Phase 3's
  `isometric` orthographic truck is specified to consume, and builds **no** Phase 3 mode.
- **Phase 4** — `score.py` inside `scripts/commands/render.ts`, anti-slide lint thresholds,
  contact sheets for `reel-reviewer`, and the `true_peak_dbtp` overshoot.
- **Phase 5** — Creative Director, research/fact-check, approval gate, and any *automatic*
  derivation of `camera` beats from narration. Camera beats in this phase are hand-authored.
- **`@remotion/transitions`.** Version-matched to the installed Remotion 4.0.542 and would be a
  reasonable dependency in isolation, but `TransitionSeries` restructures scene placement and
  shortens total composition duration by every overlap — §7's reason for rejecting overlap
  entirely. Not adopted. **This phase adds no npm dependency of any kind**; if an implementer
  reaches for one, that is a design deviation to raise before writing code.
- **Match-cut and mask-from-element transitions** — §7's reasoning; revisit once Phase 3 gives
  scenes addressable elements.
- **True A-over-B cross-dissolves** — needs overlapping sequences.
- **New art, new generated backgrounds, any paid API, anything Blender or MCP.**
- **`plateSplit`** (§5) — specified, default-off, build only if time remains.
- The `LowerThird` / `Caption` bottom-anchor overlap flagged in `docs/benchmarks/beat-engine.md` —
  a real layout bug, still not this phase's; the camera deliberately does not move either of them.

## 11. Open questions and risks

1. **The amplitude budget in §4 is arithmetic, not measurement.** Every "high confidence"
   prediction in §9 rests on a blob field whose contrast × velocity clears `STATIC_THR`. The
   estimate has a ~2–4× margin on the *edge gradient* of a blob and *under*-threshold margin on
   its interior. **Render and score `how-rag-works` alone before authoring anything into the other
   two storyboards.** This is the Phase 1 lesson, written as a procedure.
2. **Taste versus metrics.** Twelve drifting brand-coloured blobs behind every motion scene is a
   large aesthetic change, and a metric that rewards "more of the frame moves" will always pull
   toward more of it than looks good. The opacity range (0.10–0.22) is set for restraint, not for
   the metric; if §9's numbers come in short, the honest order of levers is *blob size* →
   *velocity* → *opacity*, because the first two cost less legibility than the third. If the field
   can't be made both tasteful and measurable, say so in the benchmark write-up rather than
   shipping an ugly reel with good numbers.
3. **Is a locked near layer the right read?** §2's safe-area clamp leaves 9:16 content with
   dx ∈ [0, +80] and dy ∈ [-70, 0] — one-sided, and 12px of amplitude. That is correct parallax
   (locked subject, moving world) but it means the *text* itself barely moves, and a reviewer
   might reasonably ask for the content to travel. The alternative is pre-inflating each
   template's safe-area padding by the camera's maximum offset, which touches `LowerThird`,
   `TitleCard` and `formats/` — a larger change than this phase wants.
4. **Does a non-overlapping whip actually read as one gesture?** The argument in §7 is sound but
   untested in this codebase. The failure mode is a visible hard seam at the boundary where the
   outgoing scene has blurred away and the incoming one hasn't arrived. Mitigation if so: shorten
   each half to 5 frames and raise the translate so the frame is never near-empty. If it still
   reads badly, fall back to `wipe` on those boundaries and report `cuts_per_min` honestly without
   it.
5. **Compression.** Continuous full-frame motion is far more expensive to encode than a static
   card. Expect noticeably larger MP4s, and watch for x264 banding on large low-contrast gradients
   (exactly what `ParallaxField`'s `wash` variant is). If banding appears, the fix is a subtle
   deterministic dither in the gradient, not a bitrate flag — but confirm the renders still look
   clean at 1080×1920 before trusting the contact sheets.
6. **`motion_energy_cv` will probably regress** (§9) and there is no way around it without
   defeating the point of the phase. Flagging it now so it isn't mistaken for a bug later.
7. **Bug 2 is unverifiable here.** `ThreeDStage`'s fix is correct by inspection and costs two
   lines, but no benchmark episode exercises it. It must be excluded from every claim about this
   phase's measured results, and it would be legitimate for a reviewer to ask that it be split
   into its own commit for exactly that reason.
8. **`depthField` touches a Phase 1 schema.** It is additive and defaulted, so nothing breaks, but
   it is the second phase in a row to extend `src/schema/visual.ts` / `beats.ts`. If this is going
   to keep happening, it's worth deciding now whether per-scene render options should live in a
   single `scene.render` sub-object rather than accreting flat fields on each visual variant.
