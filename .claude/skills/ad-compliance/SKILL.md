---
name: ad-compliance
description: Use when finalizing any ad episode — claim substantiation, required disclaimers, sponsored-content disclosure, music licensing, misleading-claim checks, and the Remotion client-license reminder.
---

# Ad compliance

## Claims

Every `claims[]` entry needs a `proofNote` — a real source or substantiation, not "trust us." A claim with no checkable backing gets cut or softened, not shipped with a vague proof note.

## Disclaimers

Pull required disclaimers straight from the brand's `legal.md`, section `## Required disclaimers` (bullets only — `readDisclaimers()` in `scripts/lib/storyboard.ts` and `validate`'s `checkAdRules` both parse exactly that section). Each disclaimer must appear verbatim in some scene's `onScreenText`, and for 15s+ cuts it must stay on screen ≥3s — size the scene's `durationInFrames` accordingly (3s = 90 frames at 30fps).

## Sponsored content

If the ad is sponsored by or for a client, add the platform's disclosure label as on-screen text or caption: Instagram "Paid partnership", YouTube "Includes paid promotion". This is separate from the brand's legal disclaimers.

## Music

Any `episode.music.track` must have commercial-use licensing — check `/assets/music/<track>/license.json`'s `commercialUseAllowed`. `validate` fails the episode if it's false or missing.

## Misleading claims

Red flags to catch before `/check`: before/after images from different conditions (lighting, angle, time), a price claim without the comparison basis stated, a "results" claim with no sample size or timeframe, absolute language ("the best", "guaranteed") without a proof note.

## Remotion license

When the ad is for a client (not the user's own product), check `ad.client.headcount`. At ≥4, `validate`'s `checkAdRules` already emits a warning — surface it to the user explicitly: they may need a Remotion Company License, not the free individual/≤3-person license.
