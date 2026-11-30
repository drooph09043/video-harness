---
description: Run the full render pipeline for an episode
argument-hint: <slug>
---

Slug: $ARGUMENTS

Run `npm run reel -- all <slug>` — this chains `validate -> tts -> lipsync -> captions -> manim -> render`, where `tts`/`lipsync`/`captions`/`manim` skip cleanly (not fatally) when their underlying tool isn't installed, per the README's prerequisite table.

0. **Gate check.** Confirm `episodes/<slug>/script.md` carries an approval line from `/approve` for the current scene count. If it doesn't, stop and run `/approve <slug>` first — this command renders every aspect ratio (and for an ad, every cut length × hook variant), and a storyboard fault found afterwards costs all of it.
1. Run the command.
2. If any step reports SKIPPED, tell the user which tool is missing and point at the README's install command for it — don't silently treat a skip as success if the user actually needs that feature (e.g. captions are on by default; a skipped `captions` step means no burned-in captions in the output).
3. If any step reports FAILED, stop and report the failure — don't continue to the next step yourself.
4. On success, report the output file(s) from `episodes/<slug>/out/final/` (one per aspect ratio × cut length × hook variant for ads, one per aspect ratio for content) — that folder is the deliverable; `out/preview/` (stills, thumbnails) and `out/.work/` (Remotion `--props` scratch files) are not.

Model: Sonnet to supervise; this command is mostly running the CLI and reporting results.
