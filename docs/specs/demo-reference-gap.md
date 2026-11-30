# Gap: harness vs. the `demo_how_apis_work` reference prototype

Source: `demo_how_apis_work.zip` (`demo_pkg/`), the throwaway prototype that motivated this
upgrade. Its `score_vs_current.md` is the origin of the benchmark numbers Phase 0 recorded.
This note records what the harness still lacks to produce that look, measured against the
prototype's own `demo-spec.json` beat vocabulary and `DemoReel.tsx` styling.

## Beat vocabulary mapping

| demo `do` | harness equivalent | status |
|---|---|---|
| `send` → `packet:a->b` | `move` → `edge:<id>` | **done** (Phase 3 §2.4; packet chip + trail added during §5.2 verification) |
| `camera` → a target | `camera` → a `CameraTarget` | **done** (Phase 2) |
| `emphasize` → an element | `emphasize` → `node:<id>` | **done** (Phase 3 §2.4) |
| `highlight` → an element | folded into `emphasize` | **done** — the Phase 1 audit dropped `highlight` deliberately |
| `enter` → `request-card` | `terminal` mode | **missing** — deferred schema-only, Phase 3 §6.3 |
| `type` → `line-method` / `line-path` / `line-body` | per-line typing inside `terminal` | **missing** — same deferral |
| `count` → `ms-counter` | — | **missing entirely**, no schema and no action |

So two of the prototype's seven actions have no implementation, and both belong to the same
visual: the request card that reads `POST /orders` line by line. `count` drives the "0 ms" →
"200 ms" counter in the hook.

## Styling deltas in `flow`

Read off `DemoReel.tsx`; all are inside the existing `flow` grammar, none need new schema.

1. **Animated dashed edges.** The prototype draws every edge `strokeDasharray="14 26"` with
   `strokeDashoffset={-frame * 2.2}` — marching ants, continuous motion on every edge in every
   flow scene. Ours draws a static stroke once the draw-in completes. This is the single
   cheapest motion device in the reference and it targets `static_pct` and
   `visual_novelty_pct` directly, which is what the whole upgrade is measured on.
2. **Glow.** Packets carry `boxShadow: 0 0 40px <color>` and trail dots are `blur(6px)`; nodes
   sit under an `inset: -30` blurred accent layer that lights up on hit. Ours has a flat halo
   circle and no node glow.
3. **Node cards.** `borderRadius: 32`, filled `panel` background, `3px` border that switches to
   accent on emphasis, plus an icon glyph (`</>`, server, database). Ours renders an outlined
   pill with a text label and no icon; `shape: "cloud"` currently draws the same pill as
   `rounded`.

## Not grammar at all

The prototype's phone mockup (`Sneakers ₹4,999` → `Buy` → `Ordered ✓`), the `200 OK` stamp and
the segmented latency bar are bespoke components, not a reusable mode. They are the strongest
"designed, not templated" signals in the contact sheet, and nothing in Phases 1–3 produces
anything like them. Treat as a separate phase, not a gap in `flow`.
