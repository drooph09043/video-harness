---
name: character-design
description: Use when designing an original character — silhouette, palette, personality, voice, and layered rig — including the originality check before any character is scaffolded.
---

# Character design

Every character is original. CLAUDE.md: never recreate, imitate, or reference a copyrighted character, and never clone a real person's voice.

## Design checklist

1. **Silhouette** — recognizable from shape alone, no detail needed. Avoid shapes that read as a specific existing mascot (round ears + red shorts, green dinosaur, etc.).
2. **Palette** — 2–3 colors max, pulled loosely from the brand kit where it fits, but the character isn't required to match brand colors exactly.
3. **Personality** — one sentence, one dominant trait (blunt, chaotic, curious, deadpan). This drives `cast.json`'s `personality` and `speakingStyle`.
4. **Voice** — pick a stock TTS voice (ElevenLabs or Kokoro) that fits the trait; never describe it as sounding like a named celebrity or character.
5. **Originality check** — before scaffolding, ask: does this name, catchphrase, silhouette, or voice direction map onto any known copyrighted character or real person? If there's any resemblance, change the distinguishing feature and re-check. (The `originality-reviewer` agent re-checks this later, but catch it at design time — it's cheaper than a redo.)

## Rig structure

A rig is layered SVG under `/characters/<name>/`: body base, swappable `poses/`, swappable `expressions/`, swappable `mouths/` (filled in by Rhubarb), mapped by `character.json`. CLAUDE.md: never redraw a rig — change only pose, expression, and position props. Use `/new-character <name> <personality>` to scaffold the folder, `character.json`, and the `cast.json` entry.
