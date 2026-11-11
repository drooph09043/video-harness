---
description: Register a Gemini-app-generated (Imagen/Veo) image or clip into an episode scene
argument-hint: <slug> <scene-id> <path-to-downloaded-file> [--background]
---

Args: $ARGUMENTS

1. Confirm the file exists at the given path. If it doesn't, stop and say so — don't guess a path.
2. Run `npm run reel -- asset <slug> <path>` to copy it into `episodes/<slug>/assets/`.
3. Edit `episodes/<slug>/storyboard.json` for the target scene:
   - `product`/`broll`/`3d` (`source: "prerendered"`) scenes: set `visual.assetPath` to the registered path.
   - `character`/`dialogue`/`motion` scenes, or when `--background` is passed: set `visual.backgroundAssetPath` instead, plus `visual.backgroundTreatment` if something other than the `still` default fits (`ken-burns` for a slow push on a static plate; `loop` only if the source clip is already seamless and roughly scene-length — Remotion plays it through once, it does not loop automatically).
4. Run `npm run reel -- validate <slug>` then `npm run reel -- still <slug> <frame>` for that scene and show me the result.

This command only registers a file that already exists on disk — it never generates anything itself (the Gemini app is a consumer subscription here, not an API key this harness can call). When a scene needs a generated asset in the first place:
1. Invoke `visual-world` to decide what the image/clip should actually show.
2. Write the exact prompt, reusing this episode's established character/environment description verbatim (see `visual-world`'s consistency note) so repeated generations stay visually consistent.
3. Give me the prompt to paste into the Gemini app (Imagen for stills, Veo/Flow for clips).
4. Wait for the downloaded file, then run this command.

Model: Sonnet for writing the prompt (creative judgment on what the shot should show); Haiku is enough for the registration step alone once a file already exists.
