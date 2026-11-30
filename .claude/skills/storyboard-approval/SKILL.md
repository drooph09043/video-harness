---
name: storyboard-approval
description: Use as the gate before any full render — build a storyboard contact sheet from per-scene stills, run the review checklist against it, and get an explicit go/no-go.
---

# Storyboard approval

CLAUDE.md's workflow rule says check a still before a full render. This skill makes that a **gate**: one still per scene, tiled into a contact sheet, reviewed against a checklist, and an explicit yes from the user before `render` or `all`.

A still is one frame. A `render` is the whole episode across every aspect ratio — and for an ad, every cut length and every hook variant. The gate is cheap; skipping it is not.

Run it after `creative-director` + `beat-derivation` have landed and `validate` is `ok`. Never run `/render` or `npm run reel -- all` without it.

## 1. Pick one frame per scene

`still` takes an **episode-absolute** frame (`src/Episode.tsx` places each scene in a `<Sequence from={…}>` at the running sum of prior durations). Sample each scene at about two-thirds through, which is after its `swap` and its `close` camera move have landed but before the `wide` pulls back:

```bash
node -e "const sb=JSON.parse(require('fs').readFileSync('episodes/<slug>/storyboard.json','utf8'));
let a=0;for(const s of sb.scenes){const d=s.durationInFrames??90;
console.log(s.id.padEnd(12), 'frames', String(a).padStart(4)+'-'+(a+d-1), '-> sample', a+Math.floor(d*0.66));a+=d;}"
```

Override two cases by hand:

- **The hook** — sample frame 15, not 66%. That is the `thumb` command's `COVER_FRAME`: late enough to clear the entrance spring, early enough to be the first thing a viewer sees. The hook has to work as a thumbnail.
- **Any `flow` or `vector-space` scene** — sample on a `move` beat's resolved frame plus about 10, so the contact sheet shows a packet or the orb in flight rather than a resting graph. A resting graph on the sheet tells you nothing about whether the scene moves.

## 2. Render the stills and tile them

```bash
npm run reel -- still <slug> <frame>        # once per scene, in scene order
```

They land in `episodes/<slug>/out/preview/<slug>_9x16_frame<N>.png`. Copy them into a numbered sequence in scene order and tile with ffmpeg (installed per README):

```bash
# sb_01.png, sb_02.png … in scene order, then:
ffmpeg -y -i sb_%02d.png -vf "scale=320:-1,tile=3x2:padding=8:color=black" \
  -frames:v 1 -update 1 contact.png
```

Set `tile=<cols>x<rows>` to cover the scene count (a six-scene reel is `3x2`; a film-strip `6x1` also reads fine). Read `contact.png` and present it. If ffmpeg is unavailable, read the stills in scene order instead — the sheet is a convenience, the per-scene frames are the artifact.

For an episode with more than one `aspectRatios` entry, build a sheet per ratio (`--ratio <r>`): safe-area problems show up at 4:5 and 1:1 that 9:16 hides.

## 3. The checklist

Walk the sheet against this. Every item is a real failure this harness has shipped or a rule `validate` cannot see.

**Does it hook**
1. Does frame 15 stop a scroll on its own — a question, a surprising claim, or a strong visual change? A fade-up is not a hook.
2. Would the hook frame work as the cover image?

**Does it read**
3. Every scene's text ≥150px from top/bottom and ≥80px from the sides at 9:16, and clear of the right edge and bottom where platform UI sits.
4. Captions and any `lower-third` are not colliding. (A known `LowerThird`/`Caption` bottom-anchor overlap is recorded in `docs/benchmarks/beat-engine.md` — look for it.)
5. On a `flow` scene, no two node labels overlap, and the graph is legible over its plate — if it has a plate, the scrim is doing its job.

**Does it move**
6. No two adjacent tiles look like the same frame. That is the slide feel the whole upgrade exists to kill.
7. Every scene over 45 frames either carries beats or keeps `depthField: "auto"`.
8. Any scene that needs `visual_novelty_pct` has a full-frame moving backdrop behind it, not just strokes (`creative-director` §3). A bare diagram scores essentially zero on that metric — this is measured, not a guess.

**Is it true and ours**
9. `episodes/<slug>/research.md` exists, every claim has a verdict, and `## Open` is empty (`reel-research`).
10. Nothing on screen imitates a copyrighted character, design or franchise (CLAUDE.md). For an ad, also run `ad-compliance` — disclaimers readable for ≥3s on 15s+ cuts, CTA end card present.

**Is it sound**
11. `validate` is `ok` with zero warnings, and the output is pasted, not summarised.

## 4. Go / no-go

Present the contact sheet, the validate output, and the checklist with each item marked pass / fail / n-a. Then ask for an explicit yes.

- **Any fail is a blocker.** Name the scene and the fix, go back to `/scene` or `/direct`, and rebuild the sheet for the scenes that changed — not for the whole episode.
- Do not fix anything in this skill beyond what the user asks for. Like `/check`, the job is to surface, not to auto-fix.
- Record the decision in one line at the end of `script.md`: `Approved <date> at <n> scenes; contact sheet episodes/<slug>/out/preview/contact.png.` That line is how a later session knows the gate was passed and for which version.

Only after an explicit yes: `/render`.
