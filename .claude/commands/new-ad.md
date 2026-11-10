---
description: Create a new ad episode for a product
argument-hint: <product> [--brand <name>]
---

Product and optional brand flag: $ARGUMENTS

1. Ask the user (one question at a time if needed) for: audience, offer (if any), CTA text/URL, each claim with its proof note, required disclaimers (or confirm they're already in the brand's `legal.md`), and whether this is for a client — if so, the client's name and headcount.
2. Invoke `ad-copywriting` to write the key message, benefit-first copy for each cut length, and 2–4 hook variants (different hook types). Invoke `ad-compliance` to check claims/disclaimers/sponsorship/music licensing before finalizing.
3. Pick a kebab-case `<slug>`. Run `npm run reel -- new <slug> --ad [--brand <name>]` to scaffold the episode.
4. Edit `storyboard.json`'s `ad` block (`cutLengths`, `hookVariants`, `claims`, `disclaimers`, `client` if applicable) and scenes (`cuts[]` per scene, a `ctaEndCard` scene per cut length).
5. Run `npm run reel -- validate <slug>` and fix any error. If `client.headcount >= 4`, surface the Remotion Company License reminder from CLAUDE.md explicitly to the user.
6. Report the slug, cut lengths, hook variant count, and validate result.

Model: Sonnet (new reel — see `token-budget`).
