---
description: Generate a music bed via the ElevenLabs MCP into /assets/music/ with a license.json
argument-hint: <mood> <seconds>
---

As of the audio pipeline upgrade, `npm run reel -- music <slug>` sources free CC0/CC-BY audio from Freesound automatically and runs inside `all`. Use this command only if you specifically want an ElevenLabs-generated asset instead.

Mood and length: $ARGUMENTS

1. Generate a music bed matching the mood, at the given length, via the ElevenLabs MCP.
2. Save it to `/assets/music/<track-name>/<file>` (pick `<track-name>` from the mood, kebab-case — this is the value an episode's `music.track` field will reference).
3. Write `/assets/music/<track-name>/license.json`:
   ```json
   { "source": "elevenlabs", "commercialUseAllowed": <true|false, per my ElevenLabs plan> }
   ```
4. Report the track name. To use it: set the episode's `music.track` to `<track-name>` in `storyboard.json` — `MusicBed` ducks it under narration automatically, and for ads, `validate`'s `checkAdRules` reads this same `license.json` to confirm commercial use is allowed before letting the ad pass.

Model: Haiku is enough — a single MCP call and a file write.
