---
name: data-explainer
description: Use when building a chart-mode scene — honest axis scales and sourced numbers for finance and tech content.
---

# Data explainer

Drives the `chart` visual mode (`chartType: bar | line | counter`, `src/components/data/AnimatedChart.tsx`), fed by inline `data: [{label, value}]` or a `csvPath`.

## Honesty rules

- **Axis scale**: start bar charts at zero. A truncated y-axis that exaggerates a small difference is misleading even if every number is individually correct — this is the same bar the `ad-compliance` skill would flag as misleading if it were in an ad.
- **Sourced numbers**: every number on screen needs a real source. For content reels this doesn't need a `proofNote` in the schema (that field is ad-only), but say the source in the narration or `onScreenText` if the number would be challenged ("per the 2025 Q3 filing" beats a bare unsourced stat).
- **Comparable units**: don't chart percentages against raw counts, or nominal dollars against inflation-adjusted ones, on the same axis without saying so.

## Choosing chartType

- `counter` — single number that builds up (market cap, user count). Best for a hook or a single-stat beat.
- `bar` — comparing a small number of categories.
- `line` — a trend over time; only use when you have ≥4 real data points, otherwise a `bar` or `counter` represents the same fact more honestly than a sparse line implying a smooth trend.

## Finance/tech specifics

For finance: always state the time period and whether a figure is nominal or adjusted. For tech: cite the benchmark or source repo for any performance number, and prefer relative comparisons (vs. last version, vs. a named competitor) over an isolated absolute number that has no context.
