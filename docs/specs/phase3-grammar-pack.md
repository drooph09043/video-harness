# Phase 3 spec — Technical explainer grammar pack

Status: spec. Branch: `feat/grammar-pack` (stacked on `feat/camera-engine`). Phase 3 of 5.
Measured against `docs/benchmarks/camera-engine.md` using `scripts/qc/score.py`, same 3 episodes.

## 1. Problem statement

Phases 1 and 2 fixed *how* a scene moves. They did nothing about *what* a scene can depict.
`docs/research/AUDIT.md` root cause 5 is this phase's, and it is the one that is about vocabulary
rather than motion: "There is no technical-explainer vocabulary… no flow-diagram / packet-on-path,
isometric infrastructure, vector-space or code/terminal grammar, which are the primitives your
topics (APIs, RAG, MCP, agents) need."

**The nine modes are all generic.** `src/schema/visual.ts:3-13` enumerates them, and
`src/scenes/SceneVisual.tsx:179-313` is the complete switch over them. Reading that switch, every
branch resolves to one of four things:

- **typeset a string** — `motion` (`SceneVisual.tsx:180-211` → `KineticTitle` / `TitleCard` /
  `LowerThird` / `IconStack`) and `text` (`:213-224` → `TitleCard`). Five of the nine modes'
  renderers are a sentence in a box.
- **plot numbers** — `chart` (`:226-233` → `AnimatedChart`, three chart types at
  `visual.ts:50-57`).
- **play a file somebody else made** — `3d` prerendered (`:273-276`), `diagram`
  (`:290-293`, a Manim MP4), `product` (`:295-301`), `broll` (`:303-309`). Each is an
  `assetPath` and a fit mode.
- **pose a rig** — `character` (`:235-251`), `dialogue` (`:253-270`).

The one live-geometry branch, `3d` with `source: "live"` (`SceneVisual.tsx:277-288`), renders a
single `boxGeometry` — the audit's root cause 6, still a placeholder.

So there is no mode in which the sentence "a request travels from a client to a server and comes
back with a status code" has a *referent*. `how-apis-work`'s `beat-3` narration is literally
"GET. POST. PUT. DELETE. Different orders, same waiter, same kitchen door." and its visual is
`template: "lower-third"` over a photograph reused from the previous scene — the words
`GET POST PUT DELETE` set in a box. Likewise "a document embedding lives near other embeddings":
`how-rag-works/beat-3` says "The most relevant document gets pulled and placed right next to the
answer being written" and renders the string `THE RELEVANT DOCUMENT` in a lower third. The
*spatial* claim in both sentences — travel, adjacency — has nowhere to go.

This is also why the two phases so far have hit a ceiling on one metric. `visual_novelty_pct`
(`scripts/qc/score.py:62-67`) asks whether the picture is *different* a second later, and the
answer for a text card under a moving camera is "same card, moved". `how-rag-works` and
`what-is-mcp` sit at 41.9% and 40.0% — just over the 40% flag line, and with nothing left to
push them except more camera. A packet crossing the frame or a query orb landing in a different
corner of a point cloud is a genuinely different picture.

**What this phase adds, and what it deliberately does not.** The audit lists five modes. This
phase fully implements **two** — `flow` and `vector-space` — and adds `stack`, `isometric` and
`terminal` to `visualSchema` as **schema-only** members with a design sketch and no renderer.
§6 says what "schema-only" means precisely and justifies each cut.

**Why these two.** They are the only two that (a) map onto the existing narration of a benchmark
episode without rewriting it, (b) need no new art, model or asset pipeline, and (c) between them
cover both halves of the rendering problem, so the 2D-camera-to-R3F-camera translation gets
resolved once, here, instead of being deferred twice:

| mode | benchmark it serves | why it is cheap |
|---|---|---|
| `flow` | `how-apis-work` beat-1/beat-3 (request/response, the four verbs), `what-is-mcp` beat-3/beat-4 (assistant asks, server lists back) | pure CSS/SVG geometry; nodes and bezier paths are arithmetic |
| `vector-space` | `how-rag-works` beat-2/beat-3 (search, then the nearest document) | R3F points + spheres from a seeded generator; no mesh, no texture, no GLB |

`flow` covers two of the three benchmark episodes on its own, which is why a third mode was not
needed to get coverage: `terminal` and `stack` were the candidates for `what-is-mcp`, and `flow`
serves it better (the episode's own narration is about *calls between two parties*, not about
code on a screen or layers in a diagram).

**The constraint both prior phases learned the hard way.** Phase 1 shipped text swaps that scored
~0% novelty until `SwapFlash` put a change across the whole frame. Phase 2 discovered that 2 of
the 3 benchmark episodes have no background art at all, and had to invent `ParallaxField` so the
camera had something to move. The same rule binds here: **a new mode's default look may not
depend on generated art.** Neither `flow` nor `vector-space` reads a single asset. Both are
procedural from brand tokens and a seed, and both have an idle state that moves on its own (§2.8,
§3.7) — because a flow diagram that holds still between beats is the same slide we started with,
just drawn differently.

## 2. `flow` — nodes, bezier paths, packets

### 2.1 Schema

New members in `src/schema/visual.ts`. `"flow"` is appended to `visualModeSchema`
(`visual.ts:3-13`) and `flowVisual` to the `visualSchema` union (`visual.ts:91-101`).

```ts
/** Shared id shape for every addressable element this phase introduces. Lowercase so a beat
 *  address is case-insensitive in practice, hyphenated so ids read in a storyboard diff. */
const elementIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]*$/).max(24);

const flowNodeSchema = z.object({
  id: elementIdSchema,
  label: z.string().max(24),
  /** Normalised position in the format's safe content box: 0 = left/top edge of the box,
   *  1 = right/bottom edge. Inset by half the node's own size so a node at 0 or 1 is fully
   *  inside (see flowGeometry.ts). Never pixels — the same storyboard must lay out at 9:16,
   *  4:5, 1:1 and 16:9. */
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  shape: z.enum(["box", "rounded", "cylinder", "cloud"]).default("rounded"),
  /** Brand token role, never a hex colour (CLAUDE.md: colours come from the brand kit). */
  tone: z.enum(["neutral", "primary", "accent"]).default("neutral"),
});

const flowEdgeSchema = z.object({
  id: elementIdSchema,
  from: elementIdSchema,
  to: elementIdSchema,
  /** Signed perpendicular bow of the quadratic bezier, as a fraction of the chord length.
   *  0 is a straight line; sign picks which side it bows to, so two edges between the same
   *  pair of nodes can fan apart. */
  curve: z.number().min(-1).max(1).default(0.25),
  /** Rides with the packet, e.g. "GET", "200 OK". Short by construction. */
  packetLabel: z.string().max(16).optional(),
  /** Colour + resting line style only; direction is always from -> to. A response is authored
   *  as its own edge with from/to reversed. */
  kind: z.enum(["request", "response"]).default("request"),
});

const flowVisual = z.object({
  mode: z.literal("flow"),
  nodes: z.array(flowNodeSchema).min(2).max(6),
  edges: z.array(flowEdgeSchema).min(1).max(6),
  /** Optional status pill, the audit's "status codes". Appears on the arrival of a packet on
   *  any `kind: "response"` edge and holds to the end of the scene. */
  status: z
    .object({ code: z.string().max(8), label: z.string().max(20).optional() })
    .optional(),
  ...generatedBackground,
});
```

`...generatedBackground` (`visual.ts:19-25`) is spread in deliberately: it carries
`backgroundAssetPath`, `backgroundTreatment` and `depthField`, so a `flow` scene can keep a
generated plate at far depth under the graph, and `backgroundAssetPathsFor`
(`scripts/lib/renderProps.ts:120-128`) picks it up with **no change** — that function tests
`"backgroundAssetPath" in v` structurally. `vectorSpaceVisual` (§3.1) deliberately does *not* get
it.

`nodes` is capped at 6 and `edges` at 6 because the 9:16 safe content box is 840 × 1550 px
(`src/formats/index.ts:22-27`) and a node box is 260 × 120; past six nodes the labels collide and
there is no auto-layout in this phase (§8.7).

### 2.2 Addressing: how a beat names an element

`flow` and `vector-space` introduce the first *positioned, individually addressable* objects in
the harness. A beat has to be able to say *which* one. Rather than add a field, this phase follows
the precedent Phase 2 set for `camera` beats (`docs/specs/phase2-camera-engine.md` §6: "`text` is
the camera target") and overloads `text` as an **address** when it matches a reserved microsyntax.
One parser, in `src/schema/beats.ts`, shared by the renderer and by `rules.ts`:

```ts
export type BeatTarget =
  | { kind: "node"; id: string }
  | { kind: "edge"; id: string }
  | { kind: "point"; id: string }
  | { kind: "reserved"; word: "origin" | "status" }
  | { kind: "text"; text: string };

/** "node:api" -> { kind: "node", id: "api" }. Anything that doesn't match the prefix form is
 *  returned as { kind: "text" } verbatim, so every Phase 1/2 storyboard parses unchanged. */
export const parseBeatTarget = (text: string): BeatTarget;
```

Regex: `/^(node|edge|point):([a-z0-9][a-z0-9-]*)$/`, plus the two bare reserved words. No existing
beat `text` in any storyboard contains a colon, so this is non-breaking by inspection.

**This is also the seam Phase 5 plugs into.** The Creative Director will eventually emit addressed
beats (`{ at: "word:sends", action: "move", text: "edge:req" }`) against a mode it picked. Phase 3
builds the vocabulary and the parser and **no picker** — mode choice and beat authoring stay
manual here.

### 2.3 The new `move` beat action

`beatActionSchema` (`src/schema/beats.ts:4`) gains `"move"`:

```ts
export const beatActionSchema = z.enum(["reveal", "swap", "emphasize", "camera", "move"]);
```

Phase 1 spec §2 explicitly deferred this action with the reason "Phase 1 has no positioned objects
to move". Phase 3 has them, so the deferral expires here rather than `swap` being stretched to
mean "a packet travels", which it does not.

`src/schema/beats.ts`'s existing `superRefine` gains two clauses:

```ts
if (beat.action === "move" && !beat.text) {
  ctx.addIssue({ code: "custom", path: ["text"],
    message: 'beat action "move" needs `text` naming what moves (e.g. "edge:req", "point:relevant")' });
}
if (beat.action === "move" && parseBeatTarget(beat.text ?? "").kind === "text") {
  ctx.addIssue({ code: "custom", path: ["text"],
    message: `move target "${beat.text}" is not an address — use node:/edge:/point:<id> or "origin"` });
}
```

**`move` generates no auto-SFX.** `scripts/commands/beats.ts`'s default brief map (Phase 1 spec
§4) is **not** touched, so `move` behaves like `camera`: silent unless the author sets `sfxBrief`.
The reason is the same one Phase 2 gave for keeping `camera` silent — `true_peak_dbtp` still flags
on 2 of 3 episodes (`docs/benchmarks/camera-engine.md`, "Known limitations"), Phase 4 owns
mastering, and a phase whose headline is a visual change must not move the audio denominator at
the same time. **This phase changes zero bytes of audio**, which keeps the benchmark comparison
clean. A packet whoosh is a natural Phase 4 follow-up and is noted as such in §7.

### 2.4 Beat semantics for `flow`

| action | `text` | effect |
|---|---|---|
| `move` | `edge:<id>` | **launches a packet**: a dot (plus `packetLabel` chip and a 3-dot trail) travels `from` → `to` along the edge's bezier over `PACKET_FRAMES = 20`, eased `Easing.inOut(Easing.cubic)`. Several `move` beats on one edge are allowed; each is an independent packet. |
| `reveal` | `node:<id>` | that node's entrance spring is pinned to this frame instead of its default stagger slot. |
| `reveal` | `edge:<id>` | that edge's resting path draws in (stroke-dashoffset 1 → 0 over 12 frames) from this frame. |
| `reveal` | anything else | appended to the kicker line (§2.6), exactly Phase 1's `reveal` semantics. |
| `emphasize` | `node:<id>` | that node pulses: `scale 1 + 0.10 * pulse`, plus an accent-coloured ring at `opacity: pulse`, from `maxPulse` in `src/components/motion/beatPulse.ts`. |
| `emphasize` | anything else | per-token pulse on the kicker line via `EmphasisText`, exactly Phase 1. |
| `swap` | plain text | replaces the kicker line and fires `SwapFlash`, exactly Phase 1. |
| `swap` | any address | **invalid** — rules error naming `move` (for an edge) or `reveal` (for a node). |
| `camera` | a `CameraTarget` | unchanged: drives `CameraStage` exactly as for `motion`/`text`/`chart`. See §2.7 for the honest limitation. |

An `emphasize` beat with *no* explicit text resolves to the anchor word (Phase 1 §3), so
`{ "at": "word:kitchen", "action": "emphasize" }` lands on the kicker line, not on a node. To
pulse a node the author writes the address. This is deliberate: it keeps every Phase 1/2
storyboard's behaviour identical if its scene is later switched to `flow`, rather than silently
re-binding emphasis to geometry.

### 2.5 Geometry — `src/components/flow/flowGeometry.ts`

Pure functions, no React, unit-tested alongside `src/components/motion/camera.test.ts`'s
precedent:

```ts
export const NODE_SIZE: Record<FlowShape, { w: number; h: number }> = {
  box:      { w: 260, h: 120 },
  rounded:  { w: 260, h: 120 },
  cylinder: { w: 200, h: 150 },
  cloud:    { w: 300, h: 160 },
};

/** Normalised node position -> centre in composition pixels, inset by half the node so x=0
 *  and x=1 are both fully inside the safe content box. */
export const nodeCentre = (
  node: { x: number; y: number; shape: FlowShape },
  box: { x: number; y: number; width: number; height: number },
): { cx: number; cy: number };

/** Quadratic bezier control point: the chord midpoint displaced along the chord's left-hand
 *  normal by `curve * |chord|`. */
export const edgeControl = (
  a: { cx: number; cy: number },
  b: { cx: number; cy: number },
  curve: number,
): { cx: number; cy: number };

/** Where the curve leaves/enters each node's bounding box, so a path never runs under a label.
 *  Ray-box intersection from the node centre toward the control point. */
export const trimToNodes = (...): { start: Point; end: Point };

/** De Casteljau at t: (1-t)^2*A + 2(1-t)t*C + t^2*B. Used for the packet position. */
export const pointOnQuad = (a: Point, c: Point, b: Point, t: number): Point;

/** SVG path string: `M ax,ay Q cx,cy bx,by`. */
export const edgePath = (start: Point, control: Point, end: Point): string;
```

`box` is `getSafeContentBox(format.id)` (`src/formats/index.ts:54-62`), so the layout is
format-correct for all four aspect ratios with no per-format authoring.

### 2.6 `src/components/flow/FlowStage.tsx`

Drawn as **one `<svg viewBox="0 0 width height">`** for the edges and packets (crisp paths, one
element, no per-frame layout thrash) with absolutely-positioned `<div>` nodes over it, so node
labels use real brand fonts and CSS text rendering rather than SVG text metrics.

```ts
type Props = {
  nodes: FlowNode[];
  edges: FlowEdge[];
  status?: { code: string; label?: string };
  /** node id -> entrance frame, from `reveal node:<id>` beats. Missing ids fall back to
   *  their index * NODE_STAGGER slot — the same `wordFrames?.[i] ?? i * stagger` contract
   *  KineticTitle already uses. */
  nodeFrames?: Record<string, number>;
  /** edge id -> path draw-in frame, from `reveal edge:<id>`. Missing = drawn from frame 0. */
  edgeFrames?: Record<string, number>;
  /** edge id -> packet launch frames, from `move edge:<id>`. */
  packetFrames?: Record<string, number[]>;
  /** node id -> pulse frames, from `emphasize node:<id>`. */
  nodePulseFrames?: Record<string, number[]>;
  /** Deterministic — `${episodeSlug}:${sceneId}`, same value SceneVisual passes to CameraStage. */
  seed: string;
  sceneDurationInFrames: number;
};
```

`SceneVisual` builds all four record props; `FlowStage` stays dumb and does no beat
interpretation, which is the contract Phase 1 established for `LowerThird` / `TitleCard` /
`KineticTitle` ("the three templates stay dumb and index-aligned").

The kicker line is **not** a `FlowStage` prop. Both new modes need the same "≤5-word label with
segments and per-token emphasis" strip, so it is extracted once:

```ts
// src/components/motion/KickerLine.tsx
type Props = {
  /** Ordered text states from reveal/swap beats; same shape TitleCard/LowerThird take. */
  segments?: { text: string; fromFrame: number }[];
  fallback: string;
  emphasisFrames?: number[][];
};
```

It renders at the **top** of the safe content box, not the bottom: `Caption` is a sibling of
`SceneVisual` pinned near the bottom (`src/Episode.tsx:117-119`) and the pre-existing
`LowerThird`/`Caption` bottom-anchor overlap is a known open bug
(`docs/benchmarks/beat-engine.md`). Putting new content at the bottom would make that worse.

### 2.7 Composition with Phase 2's camera and depth

`flow` rides inside `SceneVisual`'s existing `withCamera()` (`SceneVisual.tsx:146-177`) unchanged
— **no new depth layers.** far = the backdrop if the scene has one, else `ParallaxField`
`variant: "wash"`; mid = `ParallaxField` `variant: "blobs"` pulsed by `allBeatFrames`; near =
`<FlowStage>` + `<KickerLine>` + `SwapFlash`. One line in the switch, the same shape as the
`chart` case at `SceneVisual.tsx:226-233`.

**Known limitation, stated rather than hidden.** The near layer is clamped to `scale ≤ 1.0` and a
one-sided ~12px offset (`camera.ts:147-158`, `clampNearOffset`) because scaling anchored content
up pushes it past its safe margin. So a `camera: "close"` beat on a `flow` scene pushes the far
and mid planes and barely moves the graph — identical to today's behaviour for a text card, and
Phase 2's own open question 3. Pushing *into* a specific node needs per-element camera targets,
which `CAMERA_TARGETS` (`camera.ts:10-18`) deliberately does not have; that is the deferred
`stack` mode's central problem (§6.1) and not re-litigated here.

### 2.8 Zero-beat idle state

A `flow` scene with no beats must not be a dead hold. Three mechanisms, all pure functions of
`(frame, seed)`:

1. **Staggered entrance.** Node *i* springs in at `i * NODE_STAGGER` (6 frames); edges draw in
   over frames 10–22. So the first ~1s is never static even on a fully unbeated scene.
2. **Ambient traffic.** Every edge with **no** `move` beat emits a packet every
   `AMBIENT_PERIOD = 54` frames, phase-offset by `hashSeed(`${seed}:${edge.id}`) % AMBIENT_PERIOD`,
   at `opacity 0.45` and without its `packetLabel`. An edge that *does* have `move` beats has its
   ambient schedule **suppressed entirely**, so authored traffic reads as intentional rather than
   competing with background noise. This is the `ParallaxField` lesson applied to this mode: the
   default look moves procedurally, with no authoring and no asset.
3. **Node breathing.** Node *i*'s scale carries
   `1 + 0.012 * sin(2π * frame / P_i + φ_i)` with `P_i` picked round-robin from
   `[150, 190, 230]` and `φ_i` from `hashSeed(`${seed}:${node.id}:p`)` — non-commensurate periods,
   the same construction as `idleOffset`'s three components (`camera.ts:174-178`), so the
   aggregate never comes to rest.

Mechanisms 1 and 3 are small-area and will not register on `score.py`'s coarse thumbnails;
mechanism 2 is *large-area by construction* and is the one that matters.

## 3. `vector-space` — point cloud, query orb, k-nearest glow

### 3.1 Schema

```ts
const vectorPointSchema = z.object({
  id: elementIdSchema,
  /** Optional. An unlabelled point is just a neighbour in the cloud — which is usually what
   *  you want, since the narration rarely names more than one document. */
  label: z.string().max(24).optional(),
  /** Points sharing a cluster get positions near a common seeded centroid, so "near in the
   *  space" is visible without the author typing coordinates. */
  cluster: z.string().max(24).default("default"),
});

const vectorSpaceVisual = z.object({
  mode: z.literal("vector-space"),
  /** The addressable points. Everything else in the cloud is procedural filler. */
  points: z.array(vectorPointSchema).max(8).default([]),
  /** Procedural filler points, so the cloud reads as a space and not as four dots. */
  cloudCount: z.number().int().min(60).max(600).default(260),
  /** How many of the named points glow as the query's nearest neighbours. */
  k: z.number().int().min(1).max(5).default(3),
  query: z.object({ label: z.string().max(24).optional() }).default({}),
  depthField: z.enum(["auto", "off"]).default("auto"),
});
```

**Positions are not authored.** Point coordinates come from `hashSeed` over
`${seed}:${cluster}` (the centroid) and `${seed}:${cluster}:${id}` (the offset within it). Making
an author type 3D coordinates for an embedding space would be both tedious and a lie about what
the picture means; deriving them from a seed keeps the render deterministic and makes "same
cluster ⇒ visibly near" true by construction. `vectorSpaceVisual` gets **only** `depthField`, not
the full `generatedBackground`: a photographic plate behind a transparent WebGL point cloud is a
legibility problem with no benchmark that needs it.

### 3.2 The 2D-camera vs. R3F-camera question, resolved

This is genuinely ambiguous and the implementer must not have to guess, so the decision is stated
as a decision.

**Decision: `vector-space` reuses `cameraStateAt` verbatim and maps its output onto an
orthographic camera. It does not get its own keyframe logic.**

The rejected alternative was "its own camera logic reusing the same keyframe/easing approach".
Rejected because `cameraStateAt` (`src/components/motion/camera.ts:67-115`) already owns five
things that would otherwise be reimplemented and would then drift: key sorting, same-frame
de-duplication (last key wins), the implicit `{frame: 0, target: "wide"}` prefix, the
`Easing.inOut(Easing.cubic)` over `MOVE_FRAMES` window, and the seeded default push for a scene
with no camera beats. It is also the only part of the camera that has unit tests
(`camera.test.ts`, which caught a backwards easing window before any render). What actually
differs between a CSS layer and a three.js camera is **only the final coordinate mapping**, so
only that is new:

```ts
// src/components/three/orthoCamera.ts

/** World units visible from the centre to the top edge of the frame at scale 1. Sets the
 *  cloud's apparent size: the cloud generator (§3.3) fills roughly [-3, 3]^3. */
export const WORLD_HALF_HEIGHT = 3.6;

/** Fixed 3/4 view direction. Constant, which is what makes projectToScreen() below possible
 *  without reading three's matrices. */
export const EYE = { x: 4.2, y: 2.6, z: 5.0 };

/** Right and up basis vectors of the view plane, derived from EYE and world up (0,1,0),
 *  normalised. Exported as constants so both the rig and the label overlay share them. */
export const VIEW_RIGHT: Vec3;
export const VIEW_UP: Vec3;

/**
 * Maps a 2D CameraState onto an orthographic camera.
 *
 * `scale` becomes zoom:   zoom = (viewHeight / (2 * WORLD_HALF_HEIGHT)) * state.scale
 * `x`/`y` become a camera *position offset in the view plane*, converted from composition
 * pixels to world units at that zoom, and negated on x — CameraState's x/y describe how the
 * *content* moves (camera.ts:14, "camera trucks left => content moves right"), and a camera
 * moving left makes content move right, so the camera offset is the opposite sign. y does
 * NOT flip twice: CSS y grows downward and three's grows upward, and CAMERA_TARGETS.up is
 * +48 ("content moves down"), which is the camera moving up, i.e. +y in world space.
 */
export const orthoCameraFrom = (
  state: CameraState,
  view: { height: number },
): { zoom: number; offset: { x: number; y: number } } => {
  const zoom = (view.height / (2 * WORLD_HALF_HEIGHT)) * state.scale;
  return { zoom, offset: { x: -state.x / zoom, y: state.y / zoom } };
};

/**
 * Analytic world -> screen projection. Only valid because the projection is orthographic
 * (affine) and the view direction is a constant: there is no perspective divide and no
 * matrix to read, so a DOM overlay can position point labels without crossing the
 * React/three boundary. This is what buys us "no @react-three/drei, no troika-three-text".
 */
export const projectToScreen = (
  p: Vec3,
  camPos: Vec3,
  zoom: number,
  view: { width: number; height: number },
): { sx: number; sy: number } => ({
  sx: view.width / 2 + dot(sub(p, camPos), VIEW_RIGHT) * zoom,
  sy: view.height / 2 - dot(sub(p, camPos), VIEW_UP) * zoom,
});
```

**Trucking, not panning.** The rig sets `camera.lookAt(offset.x, offset.y, 0)` — the look-at
target slides with the camera, so an `x`/`y` camera beat translates the whole cloud across the
frame without shearing it. That is exactly the audit's phrase "orthographic camera trucking",
used in its correct sense.

**Unit tests that would catch the sign errors** (the only realistic failure mode here):
`orthoCameraFrom(CAMERA_TARGETS.left, …).offset.x` must be **negative**;
`CAMERA_TARGETS.up` must give **positive** `offset.y`; `CAMERA_TARGETS.close` must give a zoom
exactly `1.14 ×` the `wide` zoom with zero offset.

### 3.3 Does it reuse `ThreeDStage`? No — and why

**Decision: a new `src/components/three/VectorSpaceStage.tsx`. `ThreeDStage` is not refactored
and not touched.**

`ThreeDStage` (`src/components/three/ThreeDStage.tsx`) is a hero-object turntable and is wrong
for a point cloud in three independent ways:

1. Its `ThreeCanvas` (`:78-82`) passes no `camera` or `orthographic` prop, so it gets R3F's
   default **perspective** camera, and `CameraRig` (`:20-44`) writes `camera.position` for three
   fixed presets (`orbit`/`dolly`/`push-in`) with no notion of beat keys. The ortho mapping in
   §3.2 is not expressible through it.
2. Its `Lighting` presets (`:46-65`) light a solid object. A point cloud wants `meshBasicMaterial`
   / `pointsMaterial` and **no lights at all**; adding a light to 260 points costs shading for no
   visual gain.
3. It sets `backgroundColor: brand.colors.background` on the canvas (`:81`), which would
   **occlude the far/mid `ParallaxField` layers**. `VectorSpaceStage` must instead render
   transparent: `gl={{ alpha: true, antialias: true }}` and no background style. This is the
   single easiest trap to fall into in this mode and the reason it is called out here rather
   than left to discovery.

Generalising `ThreeDStage` to cover both would change `mode: "3d"`'s rendered output, which **no
benchmark episode exercises** (`docs/benchmarks/camera-engine.md` says so explicitly about Phase
2's `ThreeDStage` fix) — i.e. a change with no measurement behind it, in a phase that has
measurement obligations. Out of scope.

### 3.4 Content — `src/components/three/vectorCloud.ts` (pure) + `VectorSpaceStage.tsx`

```ts
/** Seeded cluster centroid in [-2.2, 2.2]^3, then per-point offset in a +-0.9 cube.
 *  Deterministic: (seed, cluster, id) -> the same Vec3 on every render and every worker. */
export const pointPosition = (seed: string, cluster: string, id: string): Vec3;

/** The procedural filler: `count` positions spread over the same cluster centroids as the
 *  named points, so filler and named points share one space. Built once per (seed, count)
 *  and never mutated — the buffer is static, which is what keeps this cheap. */
export const fillerPositions = (seed: string, count: number, clusters: string[]): Float32Array;

/** The query orb's world position: the same keyframe-and-ease shape as cameraStateAt, over
 *  world-space targets instead of CameraTargets. Between keys it holds; across a key it eases
 *  Easing.inOut(Easing.cubic) over ORB_FRAMES = 24. */
export type OrbKey = { frame: number; target: Vec3 };
export const orbStateAt = (
  frame: number,
  keys: OrbKey[],
  opts: { seed: string; sceneDurationInFrames: number },
): Vec3;

/** The k named points nearest `orb`, by plain Euclidean distance. Recomputed every frame —
 *  it is <= 8 distance computations, and being per-frame is the point: as the orb drifts, the
 *  neighbour set changes on its own (§3.5). */
export const kNearest = (orb: Vec3, points: PositionedPoint[], k: number): string[];
```

Rendering, inside the transparent `ThreeCanvas`:

- **Filler cloud** — one `<points>` with a static `bufferGeometry` (`position` + `color`
  attributes, `vertexColors: true`) and a `pointsMaterial` with `sizeAttenuation: false` (correct
  for orthographic) and `size: 6`. One draw call, buffers never rebuilt. Colours are
  `brand.colors.muted` at two alphas, picked per point from its seed.
- **Named points** — one `<mesh>` each (≤8), `sphereGeometry` radius 0.11, `meshBasicMaterial`.
  Resting colour `brand.colors.muted`; a k-nearest point scales to 1.6× and takes
  `brand.colors.accent`; an `emphasize point:<id>` beat adds `1 + 0.5 * maxPulse(...)` on top.
- **Query orb** — a `sphereGeometry` radius 0.16 in `brand.colors.primary`, plus a concentric
  halo sphere radius 0.34 at `opacity 0.18 * (1 + 0.6 * maxPulse(frame, allBeatFrames, fps))`,
  `transparent: true`, `depthWrite: false`.
- **k-nearest connectors** — a thin **box mesh** per connector, scaled on one axis to the
  orb→point distance and oriented with `quaternion.setFromUnitVectors`. Deliberately *not*
  `<line>`: R3F's `<line>` collides with the SVG `line` element in React's JSX intrinsic types,
  which is an avoidable half-hour of confusion, and `lineWidth` is ignored on most platforms
  anyway.
- **Labels** — a DOM overlay `AbsoluteFill` *outside* the canvas, positioned with
  `projectToScreen` (§3.2). A label whose projected position falls outside the safe content box is
  **not rendered** — the clamp that `clampNearOffset` provides for CSS content has no equivalent
  here, so legibility is enforced by dropping the label rather than by moving the point.

### 3.5 Beat semantics for `vector-space`

| action | `text` | effect |
|---|---|---|
| `move` | `point:<id>` | the query orb eases to that point's position over `ORB_FRAMES = 24`. This is the retrieval gesture, and it makes the k-nearest glow land on that point *as a consequence* rather than by a second instruction. |
| `move` | `origin` | the orb returns to its seeded start position. |
| `reveal` | `point:<id>` | that named point fades and scales in from this frame (before it, `opacity 0`). |
| `reveal` | anything else | appended to the kicker line. |
| `emphasize` | `point:<id>` | that point pulses. |
| `emphasize` | anything else | kicker-line token pulse. |
| `swap` | plain text | replaces the kicker line, fires `SwapFlash`. |
| `swap` | any address | **invalid** — rules error naming `move`. |
| `camera` | a `CameraTarget` | drives the ortho rig via `cameraStateAt` + `orthoCameraFrom`. All seven targets work, and unlike every 2D mode they work at **full amplitude** (§3.6). |

### 3.6 Composition with Phase 2's camera and depth — `CameraStage.nearStatic`

`vector-space` needs far/mid `ParallaxField` behind it (so the frame has texture under a sparse
cloud) but must **not** receive the near layer's CSS transform, because the camera is already
applied inside the canvas in 3D. Applying both would double-count it. One small addition to
Phase 2's component:

```ts
// src/components/motion/CameraStage.tsx
/** Renders children in an untransformed AbsoluteFill. For a mode that consumes the camera
 *  state itself (vector-space's orthographic rig) — far/mid still move, near does not. */
nearStatic?: boolean;
```

`SceneVisual`'s `withCamera` gains an options argument (`withCamera(content, { nearStatic: true })`)
and the `vector-space` case passes it. `CameraStage` still computes the same `base` state, so
there is exactly one camera track per scene; the 3D rig recomputes it from the same
`(frame, keys, seed, sceneDurationInFrames)` inputs, which is cheap and keeps the two in lockstep
without prop-drilling a `CameraState` through a `<ThreeCanvas>` boundary.

Idle for the 3D camera uses `idleOffset(frame, fps, seed, "mid")` — not `"far"`. The cloud *is*
the subject, and `far`'s 40px x-amplitude at a 6s period applied to the subject reads as a drifting
handheld. `mid` (×0.55) is the compromise; it is also a named lever if §5's numbers come in flat
(§8.6).

### 3.7 Zero-beat idle state

Better than "not a dead hold" — this mode animates its own meaning when unbeated:

1. **Cloud entrance.** Filler points fade in over frames 0–20, each with a seeded sub-offset, so
   the cloud assembles rather than appearing.
2. **Orb drift.** With no `move` keys, `orbStateAt` returns a seeded 3-component sinusoid path
   (periods 190/250/310 frames, amplitude 0.35 world units) — the same non-commensurate
   construction as `idleOffset`.
3. **Neighbour churn, for free.** Because `kNearest` is recomputed every frame against the
   drifting orb, the glowing set *changes on its own*. A scene with no beats shows a query
   wandering an embedding space and lighting up whatever it passes near, which is both
   continuously novel to `score.py` and an honest picture of what the mode depicts.
4. **The camera's default push** (`cameraStateAt` with no keys: scale 1 → 1.07 plus a seeded 34px
   truck) translates all 260+ points across the frame over the scene — the mechanism that took
   `full_frame_motion_pct` from 15% to 55% on the art-less episodes in Phase 2, now applied to a
   textured 3D cloud instead of blobs.

## 4. Validation — `src/schema/rules.ts`

### 4.1 Three existing structures must learn the new modes

Mechanical, and each will produce wrong output if missed:

- `BEAT_RENDERABLE_TEMPLATES` / the `hasRenderer` expression (`rules.ts:398,403-409`) — today
  `hasRenderer` is `v.mode === "text" || (v.mode === "motion" && …)`. Without `flow` and
  `vector-space` added, **every** converted benchmark scene warns "no beat renderer for this
  template in Phase 1". Also fix that message's stale "in Phase 1" wording while there.
- `NO_CAMERA_MODES` (`rules.ts:484`) — must **not** gain the new modes; both support `camera`.
- `checkDepthCoverage` — its "nothing on the far or mid plane can move" warning
  (Phase 2 §8) is wrong for these modes with `depthField: "off"`: `flow` still has ambient
  packets and `vector-space` still has the cloud under a trucking camera. Exempt both modes.

### 4.2 New `checkFlowScenes` → errors

- duplicate `node.id` or `edge.id` within a scene;
- an edge whose `from` or `to` is not a node id in this scene's `nodes` — **names the unknown id
  and lists the valid ones**;
- `from === to`;
- a beat whose target is `node:<id>` or `edge:<id>` that does not exist in this scene (the
  dangling-reference check: it is statically knowable, silent at render time, and the single most
  likely authoring mistake);
- a `move` beat on a `flow` scene whose target is not `edge:<id>`;
- a `swap` beat whose `text` parses as an address — message names `move`/`reveal` instead;
- a `point:<id>` target on a `flow` scene (and `node:`/`edge:` on a `vector-space` scene) —
  wrong vocabulary for the mode.

### 4.3 New `checkFlowScenes` → warnings

- a node that no edge touches — "will sit there with no traffic";
- two nodes whose computed centres (via `nodeCentre`, at 9:16) are closer than 240px — "labels
  will overlap; there is no auto-layout";
- `status` set but no `kind: "response"` edge — "the status pill appears on a response packet's
  arrival; nothing will trigger it";
- a `flow` scene with no `move` beats at all — "only ambient traffic; a `move` beat is what makes
  a packet read as the thing being described".

### 4.4 New `checkVectorSpaceScenes`

Errors: duplicate `point.id`; a beat targeting `point:<id>` not in `points`; `k > points.length`
("the glow can never reach k — filler points are not addressable"); a `move` beat whose target is
neither `point:<id>` nor `origin`.

Warnings: `cloudCount < 120` on a scene longer than 90 frames — "too sparse to register as
motion"; no `move` beats — "the orb will only drift; a `move` beat is what makes the retrieval
land"; more than 4 `move` beats in one scene — "the orb will never settle" (mirrors Phase 2's
>4-camera-beats warning).

### 4.5 New `checkMoveBeats` → error

A `move` beat on any mode other than `flow` / `vector-space` — "no move renderer for this visual
mode". Mirrors `checkCameraBeats`'s `NO_CAMERA_MODES` check (`rules.ts:484-495`) and is registered
in `validateEpisodeRules` (`rules.ts:583-607`) alongside it.

All new checks are additive. Nothing that validates today starts failing: no storyboard contains a
`move` beat, a colon in a beat `text`, or a `flow`/`vector-space` scene.

## 5. Benchmark verification plan

Re-score all three episodes against `docs/benchmarks/camera-engine/`. Copy the Phase 2 MP4s aside
before re-rendering — `episodes/*/out/final/` is overwritten every phase, the lesson both prior
benchmarks recorded. Invocation: `--label camera-engine <3> --label grammar-pack <3> --out
docs/benchmarks/grammar-pack`.

### 5.1 Order of work (the Phase 1/2 risk procedure, as a procedure)

1. **Render `how-rag-works/beat-3` as a still, in `vector-space`, before authoring anything
   else.** This is the first R3F render anything in this repo has actually *measured* — `mode: "3d"`
   exists but no benchmark episode uses it, so WebGL under `remotion render`'s parallel workers,
   canvas transparency over `ParallaxField`, and the §3.2 sign conventions are all unverified
   here. A still catches all three in one look.
2. Then convert `how-apis-work/beat-3` to `flow` and still it.
3. Only then render and score the two episodes; only then author the secondary conversions (§5.4).

### 5.2 Primary conversion A — `how-apis-work/beat-3` → `flow`

Today: 132 frames, `mode: "motion"`, `template: "lower-third"`,
`backgroundAssetPath: "…/kitchen-pass.png"` with `backgroundTreatment: "ken-burns"`. Narration:
*"GET. POST. PUT. DELETE. Different orders, same waiter, same kitchen door."*

This is the right first conversion for three reasons: the narration is four discrete named calls
over one route, which is exactly a packet fan; it is the audit's own complaint (`beat-2` and
`beat-3` "reuse the same kitchen illustration back to back for ~11s"), so the conversion *fixes a
documented finding* rather than just exercising code; and at 132 frames it is the shortest body
scene, which bounds the risk.

```jsonc
"visual": {
  "mode": "flow",
  "nodes": [
    { "id": "app",  "label": "YOUR APP",     "x": 0.5, "y": 0.12, "shape": "rounded", "tone": "primary" },
    { "id": "door", "label": "KITCHEN DOOR", "x": 0.5, "y": 0.80, "shape": "cloud",   "tone": "neutral" }
  ],
  "edges": [
    { "id": "get",  "from": "app", "to": "door", "curve":  0.45, "packetLabel": "GET"    },
    { "id": "post", "from": "app", "to": "door", "curve":  0.15, "packetLabel": "POST"   },
    { "id": "put",  "from": "app", "to": "door", "curve": -0.15, "packetLabel": "PUT"    },
    { "id": "del",  "from": "app", "to": "door", "curve": -0.45, "packetLabel": "DELETE" }
  ],
  "backgroundTreatment": "still",
  "depthField": "auto"
}
```

Four bowed paths fanning between two nodes, one packet launching per spoken verb. Beats: keep the
scene's two existing `camera` beats verbatim; replace the `swap "GET POST PUT DELETE"` on
`word:delete` with four `move` beats on `word:get` / `word:post` / `word:put` / `word:delete` —
all four words exist as transcript tokens, which is why this scene and not another; retarget
`emphasize word:kitchen` to `emphasize node:door`; keep `emphasize word:orders` on the kicker,
with `onScreenText: "FOUR VERBS, ONE DOOR"` as the kicker fallback.

**`backgroundAssetPath` is dropped** (not just re-treated). The plate was the duplicate the audit
flagged, and `flow`'s graph wants a clean plane. This has a measurement consequence stated in
§5.5: `how-apis-work`'s 83.4% `full_frame_motion_pct` comes largely from a *photographic* moving
plate, and ~13% of the episode's runtime is losing it.

### 5.3 Primary conversion B — `how-rag-works/beat-3` → `vector-space`

Today: 200 frames, `template: "lower-third"`, no background art. Narration: *"The most relevant
document gets pulled and placed right next to the answer being written, ready to be quoted
directly."*

```jsonc
"visual": {
  "mode": "vector-space",
  "points": [
    { "id": "relevant", "label": "THE RELEVANT DOC", "cluster": "near" },
    { "id": "n1", "cluster": "near" },
    { "id": "n2", "cluster": "near" },
    { "id": "f1", "cluster": "far" },
    { "id": "f2", "cluster": "far" }
  ],
  "cloudCount": 260,
  "k": 3,
  "query": { "label": "QUERY" },
  "depthField": "auto"
}
```

Only one point is labelled, because the narration names exactly one ("the most relevant
document") and the rest are anonymous neighbours — inventing document titles would be putting
words on screen the script never says. With `k: 3`, moving the orb to `relevant` lights
`relevant` + `n1` + `n2`, which *is* the k-nearest picture, derived rather than asserted.

Beats: keep the existing `swap "THE RELEVANT DOCUMENT"` on `word:document` (kicker) and
`swap "QUOTED DIRECTLY"` on `word:quoted`; keep both `camera` beats (`close` on `word:document`,
`wide` on `word:quoted`) — these now drive the ortho truck, which is the mode's camera-translation
test on real content; add `{ "at": "word:pulled", "action": "move", "text": "point:relevant" }`
and `{ "at": "word:placed", "action": "emphasize", "text": "point:relevant" }`.

### 5.4 Secondary conversions — only after §5.3 has scored

- **`how-rag-works/beat-2` → `vector-space`** (205 frames; *"RAG means the question searches a
  live set of real documents first…"*). Same point set, same seed per scene id so the two scenes
  show *different* clouds. Beats: `move point:n1` on `word:searches`, then
  `move point:relevant` on `word:documents` — the orb hunting, then landing. Converting both
  `beat-2` and `beat-3` puts a third of this episode's runtime in the new mode, which is the
  cheapest way to make §5.5's aggregates move.
- **`what-is-mcp/beat-3` → `flow`** (219 frames; *"The assistant asks what's available, and the
  server lists its tools back, one by one, like a menu it can actually read."*). Nodes
  `assistant` / `server`; edges `ask` (assistant→server, request, `packetLabel: "LIST TOOLS"`) and
  `list` (server→assistant, response, `curve: -0.3`, `packetLabel: "TOOLS"`);
  `status: { code: "200", label: "OK" }` triggered by the response packet's arrival. Beats:
  `move edge:ask` on `word:asks`, `move edge:list` on `word:back`, `emphasize node:server` on
  `word:server`, existing kicker swaps unchanged.

### 5.5 Predictions

**The framing that matters most, and the thing most likely to make this phase look like a no-op:**
Phases 1 and 2 changed *every scene of every episode*. This phase changes **one or two scenes out
of six**. `score.py`'s metrics are whole-file aggregates, so even a scene that is dramatically
better can only move an episode's number by its share of the runtime — 13% for
`how-apis-work/beat-3`, 20% for `how-rag-works/beat-3`, 33% if both `how-rag-works` conversions
land. The predictions below are scaled to that, and the decision rule in §5.6 is changed because
of it.

Baseline is `docs/benchmarks/camera-engine.md`, ordered `how-apis-work / how-rag-works /
what-is-mcp`.

| metric | now (Phase 2) | predicted | confidence |
|---|---|---|---|
| `visual_novelty_pct` | 84.4 / 41.9 / 40.0 | 80–88 / **48–62** / 42–55 | **Medium.** A packet crossing hundreds of pixels and a glow set switching points are exactly the "large, high-contrast, fast-moving" content the 32×18 / 6.0 thumbnail test wants, and this is the metric the mode is *for*. Capped by the 20–33% runtime share. |
| `static_pct` | 8.8 / 24.2 / 27.0 | 8–12 / 17–23 / 20–26 | **Medium-high**, but a small win: these scenes were already non-static thanks to Phase 2's idle camera. Ambient traffic and orb drift guarantee the converted scenes stay non-static; there is little headroom left to take. |
| `dead_hold_count` | 1 / 0 / 0 | 1 / 0 / 0 | **High, and deliberately not claimed as a win.** `how-apis-work`'s one remaining dead hold is in `beat-4` (the chart), which this phase does not convert. Predicting it unchanged. |
| `longest_static_s` | 1.7 / 0.8 / 1.5 | ~unchanged | **High** — same reason: the bottleneck scenes are not the converted ones. |
| `full_frame_motion_pct` | 83.4 / 54.8 / 57.8 | **77–85** / 58–70 / 60–72 | **Medium, with a predicted downside on episode 1.** `how-apis-work`'s 83% comes largely from a moving *photograph*; §5.2 removes that plate from 13% of its runtime and replaces it with vector art over `ParallaxField`. A 260-point cloud under a trucking ortho camera should lift the other two. |
| `cuts_per_min` | 1.9 / 0.0 / 0.0 | unchanged (0–4) | **High.** Nothing here addresses ffmpeg's `scene>0.20` detector, and Phase 2 measured that continuous motion *suppresses* it (7.4 → 1.9 on episode 1). Not a target. |
| `motion_energy_cv` | fell in Phase 2 | may **rise** slightly | **Low — and the most plausible pleasant surprise.** Packet launches and orb moves are discrete spikes on top of Phase 2's continuous bed, which is precisely the rhythm-vs-uniformity this metric rewards. Phase 2 accepted a regression here; this phase may give some back. Reported, not tuned for. |
| `true_peak_dbtp` | -0.1 / -0.0 / 0.2 | unchanged | **High** — zero audio changes (§2.3: `move` is silent, no `sfxBrief` authored). |

**The prediction most likely to be wrong**, stated up front as the prior two specs did: not any
single row, but the **premise that per-episode aggregates move at all**. A plausible outcome is
every number landing inside its noise band while the contact sheet shows an unmistakably better
picture — a real result that the scorer cannot see, because the scorer measures the whole file and
this phase changed a sixth of it. The second-most-likely error is `full_frame_motion_pct` *falling*
on `how-apis-work` for the plate reason above, which would be the first metric regression in the
upgrade and must be reported as one rather than explained away.

### 5.6 Decision rule — changed, with reason

`scripts/qc/README.md` §5's "≥2 flags cleared" bar does not fit this phase: Phase 2 already
cleared 8 flags and the remaining ones (`cuts_per_min`, `true_peak_dbtp`, episode 1's chart hold)
are **all owned by other phases**. Judging Phase 3 by flags would reward chasing other phases'
work. The bar instead:

1. **No metric regresses on any episode** beyond its predicted band — specifically
   `full_frame_motion_pct` on `how-apis-work`, the one at risk.
2. **`visual_novelty_pct` rises on `how-rag-works`**, the episode with the largest converted
   share. This is the one aggregate that should be able to move, and it is the metric root cause 5
   is about.
3. **The converted scene's segment of the contact sheet reads as a diagram, not a card** — i.e.
   consecutive frames of `beat-3` show different *content*, not the same content moved.
4. **Blind rubric +0.5.** Run the blind-rename workflow (`docs/benchmarks/*/blind/`), and this
   time actually rate it: "the picture now depicts the sentence" is exactly what a human rubric
   sees and a 32×18 thumbnail cannot.

If 1–3 hold and the aggregates are otherwise flat, the honest write-up is "the mode works, the
scorer's denominator is the whole episode" — plus a recommendation to convert more scenes in a
follow-up, not a tuning pass on the mode.

## 6. Deferred modes — schema only, **no renderer this phase**

All three are added to `visualModeSchema` and `visualSchema` so the union gains the field and a
future session can write the renderer without a schema migration. `SceneVisual`'s switch gets
**no case** for them, so they fall through to `default: return null`
(`SceneVisual.tsx:311-312`) — a blank scene, which is why `rules.ts` gets one shared error:

> `scene "<id>": visual mode "<mode>" has no renderer yet (schema-only in Phase 3) — it will render nothing`

An **error**, not a warning: a mode that renders a black frame must not be reachable by accident.
This mirrors how Phase 1 reserved the `camera` action with a validate warning before Phase 2 built
it, upgraded to an error because the failure here is a blank scene rather than a missing effect.

### 6.1 `stack`

```ts
const stackVisual = z.object({
  mode: z.literal("stack"),
  layers: z.array(z.object({
    id: elementIdSchema,
    label: z.string().max(28),
    sublabel: z.string().max(40).optional(),
    tone: z.enum(["neutral", "primary", "accent"]).default("neutral"),
  })).min(2).max(5),
  projection: z.enum(["oblique", "flat"]).default("oblique"),
  ...generatedBackground,
});
```

*Intended look:* two to five labelled slabs stacked along the vertical axis in a shallow oblique
projection, read top-down as an architecture diagram (client / API / service / store). A `reveal
layer:<id>` beat slides its slab in from below and the stack settles; an `emphasize layer:<id>`
lifts one slab out of the stack and dims the others. The audit's phrase is "camera push between
layers", and that is exactly why this one is deferred rather than built: pushing *into* a named
layer needs a camera target that is an *element*, and `CAMERA_TARGETS`
(`camera.ts:10-18`) is a closed set of seven directions with no element vocabulary. Adding
per-element camera targets changes the camera contract that both prior phases and all three
benchmark storyboards are written against, which is a bigger decision than one mode.

### 6.2 `isometric`

```ts
const isometricVisual = z.object({
  mode: z.literal("isometric"),
  units: z.array(z.object({
    id: elementIdSchema,
    label: z.string().max(24).optional(),
    kind: z.enum(["server", "database", "queue", "client", "cache", "worker"]),
    /** Cell on the isometric floor plan. */
    col: z.number().int().min(0).max(5),
    row: z.number().int().min(0).max(5),
  })).min(2).max(8),
  links: z.array(z.object({
    id: elementIdSchema, from: elementIdSchema, to: elementIdSchema,
  })).max(10).default([]),
  depthField: z.enum(["auto", "off"]).default("auto"),
});
```

*Intended look:* an R3F diorama of infrastructure on an isometric floor grid, with the
orthographic camera trucking between units — it would reuse `orthoCameraFrom` and
`projectToScreen` from §3.2 directly, which is a further argument for resolving that question in
this phase. It is deferred because the expensive part is not the camera, it is the **modelling**:
six `kind`s each need geometry built from primitives that reads unmistakably as a database, a
queue, a cache. That is art direction per unit type, it is the one piece of this grammar pack that
edges toward a new asset pipeline, and **no benchmark episode's narration needs it** — none of the
three describes a topology of named infrastructure.

### 6.3 `terminal`

```ts
const terminalVisual = z.object({
  mode: z.literal("terminal"),
  lines: z.array(z.object({
    id: elementIdSchema,
    text: z.string().max(72),
    kind: z.enum(["prompt", "output", "comment", "error"]).default("output"),
  })).min(1).max(12),
  highlights: z.array(z.object({
    id: elementIdSchema,
    line: elementIdSchema,
    /** Character range within that line. */
    from: z.number().int().min(0),
    to: z.number().int().min(1),
  })).max(6).default([]),
  typeSpeedCps: z.number().min(8).max(80).default(28),
  ...generatedBackground,
});
```

*Intended look:* a monospace window in brand tokens; `reveal line:<id>` types that line at
`typeSpeedCps` characters per second (a pure function of frame, so no cursor timer), and
`emphasize highlight:<id>` draws an animated box around a character range. The reason it is
deferred is a measurement one, and it is Phase 1's lesson restated: typed monospace text is
**small-area, low-contrast motion** — the exact profile `score.py`'s 32×18 / 6.0 thumbnail test
cannot see, which is what sent Phase 1 back to add `SwapFlash`. It would need a companion
large-area device (a highlight sweep across the full window, say) before it is worth building, and
no benchmark episode's narration is code-shaped. `what-is-mcp` was the candidate, and §1 explains
why `flow` serves it better.

## 7. Out of scope

- **Phase 4** — `score.py` metrics inside `scripts/commands/render.ts`, anti-slide lint
  thresholds, contact sheets for `reel-reviewer`, and the carried-over `true_peak_dbtp` overshoot.
  Also **beat-driven SFX on `move` beats**: giving a packet a whoosh is the obvious next step for
  audit root cause 7, but it belongs with the phase that owns mastering (§2.3).
- **Phase 5** — Creative Director, research/fact-check, the approval gate, and **any automatic
  selection of a visual mode or generation of addressed beats**. §2.2 ships the address vocabulary
  and parser as the seam; the picker is not built, and nothing in this phase infers a mode from
  narration.
- **The three deferred modes' renderers** — `stack`, `isometric`, `terminal` are schema-only, per
  §6. This is a deliberate, documented cut in the same shape as Phase 2's `plateSplit` and Phase
  1's deferral of this grammar pack itself.
- **Per-element camera targets** (§6.1) — pushing the camera into a named node or layer. Needed by
  `stack`, wanted by `flow` (§2.7), and a change to a contract three storyboards depend on.
- **Auto-layout for `flow`** — node positions and edge curves are authored; crossing edges and
  colliding labels are the author's problem, with a 240px-proximity warning (§4.3) as a guard rail
  rather than a solver.
- **Generalising `ThreeDStage`** (§3.3), and any change to `mode: "3d"`'s rendered output —
  unmeasurable by these benchmarks.
- **New npm dependencies.** `@remotion/three`, `@react-three/fiber` and `three` are already
  dependencies. **`@react-three/drei` and `troika-three-text` are explicitly NOT added**, which is
  why §3.2 projects labels analytically and §3.4 draws connectors as box meshes. Any reach for a
  dependency is a design deviation to raise before writing code.
- **New art, generated backgrounds, Gemini round trips, paid APIs, Blender, MCP.** Both
  implemented modes read zero assets.
- The `LowerThird`/`Caption` bottom-anchor overlap — still a real bug, still not this phase's;
  §2.6 routes new content to the top of the frame so as not to make it worse.

## 8. Open questions and risks

1. **`vector-space` is the first R3F render this harness has ever measured.** `mode: "3d"` exists
   but no benchmark episode uses it, so WebGL under `remotion render`'s parallel workers, canvas
   transparency over `ParallaxField`, and render cost are all unverified. Phase 2 already tripled
   render time (29s → 71s on `how-rag-works`); a per-frame WebGL pass on top is an unknown
   multiple of that. **Mitigation is §5.1's order of work: still the one scene first.** If the
   canvas cannot be made transparent over the depth field, the fallback is `depthField: "off"` on
   `vector-space` scenes and a brand-token gradient painted *inside* the canvas as a backdrop
   plane — which costs the far/mid parallax on those scenes and must be reported if taken.
2. **The aggregates may not move** (§5.5). This is the phase's defining measurement risk and the
   reason §5.6 changes the decision rule. It is not a reason to convert every scene in a rush: a
   mode that is right on two scenes is worth more than a mode rolled out before it has been looked
   at.
3. **`how-apis-work` may regress on `full_frame_motion_pct`** by trading a photographic plate for
   procedural vector art on 13% of its runtime (§5.2, §5.5). If it does, the options are to keep
   the plate at far depth under the flow graph (the schema already allows it, §2.1) and accept the
   aesthetic risk, or to accept the regression and say so. Not: raise amplitudes until the number
   comes back.
4. **The §3.2 sign and scale conventions are arithmetic, not measurement.** Four sign decisions
   (x negation, y double-flip, zoom direction, lookAt tracking) interact, and a single error shows
   up as the cloud trucking the wrong way or the camera zooming out on `close`. The unit tests
   named in §3.2 are the cheap guard; run them before the first still.
5. **`text` is now carrying three meanings** — a text fragment, a camera target, and an element
   address — and this is the third consecutive phase to extend it rather than add a field. It is
   non-breaking and `parseBeatTarget` keeps it one implementation, but Phase 2's open question 8
   asked the same thing about `visual.ts` accreting flat fields, and the answer is now overdue: a
   `beat.target` field, or a `scene.render` sub-object, should be decided before Phase 5 starts
   generating beats programmatically.
6. **Idle amplitude for the 3D camera** is set to `"mid"` (§3.6) for taste, not for the metric. If
   §5.5's numbers come in flat, the honest order of levers is *`cloudCount`* → *`"far"` idle
   amplitude* → *more `move` beats*, in that order, because the first two cost no legibility and
   the third is authoring rather than tuning.
7. **`flow` has no auto-layout and no edge routing.** Six nodes at 260px wide in an 840px-wide
   safe box is tight, and `curve` is a hand-tuned bow. The 240px warning (§4.3) catches collisions,
   not ugliness. Capping at 6 nodes is the mitigation; a layout solver is a separate piece of work.
8. **Ambient packet traffic is a taste risk.** Constant background traffic on every unbeated edge
   is what keeps the idle state alive (§2.8) and is also a thing that could read as busy or as
   decoration. `AMBIENT_PERIOD = 54` frames at `opacity 0.45` is set for restraint; if it reads as
   noise, the lever is opacity and period, and the floor is that *something* on the edges must keep
   moving — a static flow diagram is the slide this whole upgrade is about.
9. **Nothing verifies the deferred modes.** §6's shared "no renderer yet" error is the only thing
   standing between an author and a black scene. If a future session builds one of them, deleting
   that error for that mode is step one, and leaving it for the others is step two.
