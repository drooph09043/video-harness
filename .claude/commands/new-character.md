---
description: Design and scaffold a new original character
argument-hint: <name> <personality>
---

Name and personality: $ARGUMENTS

1. Invoke the `character-design` skill: silhouette, 2-3 color palette, the one-sentence personality trait, a stock TTS voice direction, and the originality check (no resemblance to a copyrighted character or real person).
2. Run `npm run reel -- character new <name> [personality]` to scaffold the rig directory, `character.json`, and the `cast.json` entry.
3. Fill in `character.json`'s poses/expressions/mouths mapping and `cast.json`'s `voice`/`personality`/`speakingStyle` to match the design from step 1.
4. Report the character name, the originality check result, and the cast.json entry.

Model: Sonnet (new design work — see `token-budget`).
