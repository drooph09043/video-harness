---
description: Propose voices for a character via the ElevenLabs MCP and save the pick to cast.json
argument-hint: <character>
---

Character: $ARGUMENTS

1. Read that character's entry in `cast/cast.json` (`personality`, `speakingStyle`) — scaffolded by `/new-character`. Stop if the character doesn't exist yet.
2. Via the ElevenLabs MCP, propose **3** voices (stock or designed) that fit the personality and speaking style. Show me a short description of each (not full audio generation for all 3 unless the MCP makes that free) — tone, age/register, what about it fits this character.
3. Wait for me to pick one.
4. Save the chosen voice's id into that character's `voice` field in `cast/cast.json`. This is the same field `tts`'s ElevenLabs path reads (`scripts/commands/tts.ts`), so it takes effect immediately on the next `npm run reel -- tts <slug>`.

**Never** design or pick a voice that clones or imitates a real person — CLAUDE.md hard rule, no exceptions even though the tool supports it.

Model: Sonnet (creative judgment call on fit); the MCP calls themselves aren't model-sensitive.
