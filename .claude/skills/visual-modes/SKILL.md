---
name: visual-modes
description: Use when deciding which of the 9 visual modes fits a scene, or when mixing modes within one episode.
---

# Visual modes

Every scene declares exactly one `visual.mode` (`src/schema/visual.ts`). Pick whichever best explains that beat — characters are optional and never the default.

| Mode | Pick it when | Schema fields |
|---|---|---|
| `text` | Plain statement, no asset needed, fastest to build | `background: solid\|gradient\|image` |
| `motion` | Kinetic words, a stat callout, a lower-third, a list | `template: kinetic-title\|title-card\|lower-third\|icon-stack` |
| `chart` | The beat is a number or trend | `chartType: bar\|line\|counter`, `data` or `csvPath` |
| `diagram` | Explaining a process or mechanism | `manimScript` path |
| `3d` | A spatial/product concept benefits from depth | `source: live\|prerendered`, `cameraPreset` |
| `product` | Showing the actual product | `assetPath`, `shotType: hero\|turntable\|feature-callout` |
| `broll` | Real supporting footage exists | `assetPath`, `treatment: cut\|ken-burns` |
| `character` | A personality genuinely helps explain or persuade | `framing: full\|medium\|closeup` |
| `dialogue` | Two characters, comedic explainer (see `dialogue-writing`) | `shot: two-shot\|reverse-shot\|reaction` |

## Mixing modes

A scene longer than 6s needs a visual change (CLAUDE.md pacing rule) — satisfy it either by cutting to a new scene with a different mode, or by swapping `template`/`shotType`/`cameraPreset` within the same mode. Don't default an entire episode to one mode because it's easiest; vary modes across beats the way a real edit would cut between graphics, b-roll, and talking segments.

Never use `character`/`dialogue` just because a character already exists for the brand — only when the beat needs a reaction, a personality-driven opinion, or an explanation that's funnier/clearer coming from a character.
