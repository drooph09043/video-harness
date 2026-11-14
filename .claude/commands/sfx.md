---
description: Generate a sound effect via the ElevenLabs MCP into /assets/sfx/ with a license.json
argument-hint: <description>
---

As of the audio pipeline upgrade, `npm run reel -- sfx <slug>` sources free CC0/CC-BY audio from Freesound automatically and runs inside `all`. Use this command only if you specifically want an ElevenLabs-generated asset instead.

Description: $ARGUMENTS

1. Generate the sound effect via the ElevenLabs MCP.
2. Save it to `/assets/sfx/<short-name>/<file>` (pick `<short-name>` from the description, kebab-case).
3. Write `/assets/sfx/<short-name>/license.json`:
   ```json
   { "source": "elevenlabs", "commercialUseAllowed": <true|false, per my ElevenLabs plan> }
   ```
4. Report the path. Reference it from a scene via `SfxCue`'s `src` prop.

This is an interactive design step (CLAUDE.md Tooling) — don't call this from a script; the `tts`/render pipeline only plays back files that already exist on disk.

Model: Haiku is enough — this is a single MCP call and a file write, no creative judgment beyond the description I gave you.
