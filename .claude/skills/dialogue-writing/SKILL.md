---
name: dialogue-writing
description: Use when writing a two-character explainer with an expert and a curious sidekick — comedic rhythm, interruptions, callbacks, and an accurate punchline ending.
---

# Dialogue writing

Format: two original characters. The **expert** has a strong personality (blunt, sarcastic, or chaotic) and actually knows the answer. The **sidekick** is curious or confused and asks the questions the viewer is thinking. Never let the sidekick be a pushover with no voice of their own — give them their own jokes, not just straight lines.

## Rhythm rules

- **One joke per beat.** Don't stack two punchlines in a row — let the explanation breathe between laughs.
- **Interruptions** land better than clean turn-taking: let the sidekick cut the expert off mid-explanation when they're confused, or the expert cut the sidekick off when they're being obtuse.
- **Callbacks**: plant a small detail or phrase early, pay it off in the takeaway or punchline. One callback per script is enough.
- **Accuracy under humor**: the joke is in the delivery, never in the fact. If a line is funny but wrong, fix the line.
- **End on a punchline that is also the takeaway** — the last line should make the viewer laugh and tell them the one thing to remember.

## Mechanics

- Both characters must already exist in `cast/cast.json` (voice, personality, speakingStyle) — use `character-design` + `/new-character` first if not.
- Write scenes with `lines: [{ speaker, text, expression? }]`; every `speaker` must match a `cast.json` key or `validate` fails (`checkDialogueSpeakers` in `src/schema/rules.ts`).
- Visual mode is `dialogue`, with `shot: "two-shot" | "reverse-shot" | "reaction"` — cut to `reverse-shot` on a direct question, `reaction` on a punchline. See `character-animation` for shot/timing details.
- Each on-screen speaking character needs lipsync data before render (`npm run reel -- lipsync <slug>`) — `validate` checks for the lipsync json under `episodes/<slug>/lipsync/`.
