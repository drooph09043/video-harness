---
name: beat-derivation
description: Use when turning a scene's narration and word timestamps into a schema-valid `beats[]` array — the mechanical half of the creative director, including anchor syntax, occurrence disambiguation and camera-offset arithmetic.
---

# Beat derivation

Turns one scene's narration into `beats[]`. Run `creative-director` first — it decides the grammar and the budget; this skill only authors and validates. Narration is the clock: every beat anchors to a word the voice actually says.

**Prerequisite:** `episodes/<slug>/captions/words.json` must exist (`npm run reel -- captions <slug>`). Without it `validate` can only check anchors against `narration`, and a beat that passes that check can still miss the real transcript.

## 1. Dump the anchor set first

Anchors must appear in **both** `narration` and the transcript. Whisper does not always match the script. Get the intersection before writing anything:

```bash
node -e "const fs=require('fs');const slug='<slug>',id='<scene-id>';
const n=s=>s.trim().toLowerCase().replace(/^[^\p{L}\p{N}]+/u,'').replace(/[^\p{L}\p{N}]+$/u,'');
const w=JSON.parse(fs.readFileSync(\`episodes/\${slug}/captions/words.json\`,'utf8'))[id];
const sb=JSON.parse(fs.readFileSync(\`episodes/\${slug}/storyboard.json\`,'utf8'));
const sc=sb.scenes.find(s=>s.id===id);
const nar=sc.narration.split(/\s+/).map(n).filter(Boolean);
console.log('duration',sc.durationInFrames,'| wide-beat limit',sc.durationInFrames-18);
w.forEach(x=>{const k=n(x.text);console.log(String(Math.round(x.start*30)).padStart(4),k,
  'narration x'+nar.filter(y=>y===k).length,'transcript x'+w.filter(y=>n(y.text)===k).length);});"
```

Use only words this prints, in the normalized form it prints. `normalizeWord` (`src/schema/beats.ts`) lowercases and strips leading/trailing non-alphanumerics but keeps internal apostrophes and hyphens: `"ends."` -> `ends`, `"model's"` -> `model's`, `"end-to-end,"` -> `end-to-end`.

## 2. Anchor syntax

`at` must match `^(word:<token>(#<n>)?|frame:<n>)$` — no spaces, and no `#` inside the token.

- `word:freezes` — first occurrence.
- `word:documents#2` — the 2nd occurrence. **Write `#n` whenever the word appears more than once in the narration**, or `checkBeatCoverage` warns "matches N words — add #n to be explicit".
- `n` must be no greater than **both** the narration count and the transcript count that §1 printed. They can disagree; the smaller one is the ceiling.
- `frame:<n>` only for a scene with no narration (a `ctaEndCard`). `emphasize` rejects a `frame:` anchor outright — there is no word to emphasize.

## 3. Derive, in this order

Write the beats into the array in this order too — it is the house convention (`episodes/how-rag-works/storyboard.json`) and keeps diffs readable.

**1. `move` beats** — `flow` and `vector-space` only.

| Mode | `text` | Anchor on |
|---|---|---|
| `flow` | `edge:<id>` — must name a real edge, never a node | the verb or the verb's object for that traffic ("sends", "GET") |
| `vector-space` | `point:<id>`, or `origin` to send the orb home | the search/retrieval verb ("searches", "pulled") |

`sfx: false`. One per edge the line actually names; 1-3 on `vector-space`. Zero `move` beats on either mode warns.

**2. `swap` beats** — 1-3 per body scene, 1 on the takeaway, 0 on the hook.

Anchor on the scene's pivot word; `text` is the headline, **UPPERCASE, 5 words or fewer** (6+ warns: "on-screen text should be a keyword, not a sentence"). `text` is required or the schema rejects the beat. On `flow`/`vector-space` the text must be plain words — an address in a `swap` is a hard error ("did you mean move or reveal?"). Leave `sfx: true`: `swap` is the only action with a default auto-SFX ("soft whoosh transition", volume 0.6).

**3. `emphasize` beats** — fill to the budget, roughly one non-camera beat per 2-3 narration words.

Pick content words: nouns, verbs, adjectives, numbers, the word the line turns on. Skip `a an the of in on to is it its it's that this and or with for as be was`. Avoid runs of three or more adjacent transcript words. No `text` needed — it defaults to the anchor word. Add `text: "node:<id>"` or `"point:<id>"` only when you want to pulse that geometry instead of the kicker line.

**4. `reveal` beats** — optional, and only where geometry should arrive on a word rather than on its default stagger slot: `text: "node:<id>"` pins a node's entrance spring, `"edge:<id>"` draws an edge in, `"point:<id>"` fades a point in. `text` is required. Plain text appends to the kicker line instead.

**5. The camera pair** — exactly two, last in the array, both `sfx: false`.

```
close: at = the first swap's anchor (or the first emphasize anchor if the scene has no swap)
       text "close", offsetFrames -4
wide:  at = the last non-camera anchor in the scene
       text "wide", offsetFrames 0
```

Then apply the arithmetic. `MOVE_FRAMES = 18` (`src/components/motion/camera.ts:23`):

- **If the wide anchor's frame is greater than `durationInFrames - 18`, set `offsetFrames: -20`** (more negative if that is still not enough). Otherwise the move never completes and `checkCameraBeats` warns. Both reference episodes do exactly this: `how-rag-works/beat-1` anchors `wide` on `books` at frame 160 in a 177-frame scene (limit 159) and carries `-20`; `beat-3` anchors on `quoted` at 169 in a 200-frame scene (limit 182) and carries `0`.
- **The two resolved frames must be at least 18 apart.** If they are not, drop the `wide` beat — one completed move beats two that read as a jitter.
- `text` must be one of `wide close left right up down reset`. Anything else is a hard error.
- **Default a hook scene to no camera beats.** Both reference episodes' hooks carry zero (`how-apis-work` 40 frames, `how-rag-works` 47 frames, two `emphasize` each). A sub-60-frame hook leaves under 30 frames of usable window, so the pair only fits when the `close` lands in the first few frames *and* the last word happens to fall on the limit — `how-rag-works`'s hook clears it by one frame, which is luck, not headroom. If you want a camera move on a hook, do the §3 arithmetic explicitly and show it; don't assume.

## 4. The JSON shape

Write every field explicitly, including the defaulted ones — that is the shape `writeStoryboard` leaves on disk, so it keeps diffs clean:

```json
{
  "beats": [
    { "at": "word:searches", "action": "move", "text": "point:n1", "offsetFrames": 0, "sfx": false },
    { "at": "word:documents", "action": "swap", "text": "REAL DOCUMENTS", "offsetFrames": 0, "sfx": true },
    { "at": "word:question", "action": "emphasize", "offsetFrames": 0, "sfx": true },
    { "at": "word:documents", "action": "camera", "text": "close", "offsetFrames": -4, "sfx": false },
    { "at": "word:word", "action": "camera", "text": "wide", "offsetFrames": 0, "sfx": false }
  ]
}
```

## 5. Gate — run it, do not assume it

```bash
npm run reel -- beats <slug>      # regenerates auto-SFX cues from the new beats
npm run reel -- validate <slug>
```

`beats` first: it rewrites each scene's generated `sfx` cues from the resolved beat frames. Skip it and `checkBeatCoverage` warns that cues are stale.

**The bar is `ok` with zero warnings.** Both reference episodes validate with zero warnings on a real transcript; a warning attributable to your beats is a defect, not noise.

| Message | Fix |
|---|---|
| `"<w>" does not appear in this scene's narration` | the anchor is not a narration word — re-dump §1 |
| `does not match the real transcript … Nearest transcript words: …` | Whisper said something else; use one of the words it names |
| `asks for occurrence N, but "<w>" appears M time(s)` | lower `#n` to the smaller of the two counts |
| `matches N words — add #n to be explicit` | add `#n` |
| `no beat renderer for this visual mode` | the grammar cannot render `reveal`/`swap`/`emphasize` — go back to `creative-director` §1 |
| `no camera renderer for this visual mode` | hard error: `3d` `diagram` `product` `broll` `character` `dialogue` take no camera beat |
| `no move renderer for this visual mode` | hard error: `move` is `flow`/`vector-space` only |
| `targets unknown node/edge/point "<id>"` | the address does not exist in `visual` — fix the id, not the beat |
| `point: is vector-space vocabulary, not flow` / `node:/edge: is flow vocabulary` | wrong address family for the mode |
| `swap beat … targets an address` | use `move` for an edge, `reveal` for a node or point |
| `resolve N frame(s) apart — … a jitter, not two moves` | the camera pair is under 18 frames apart — drop the `wide` |
| `resolves within 18 frames of the scene end` | apply the `offsetFrames: -20` rule in §3 |
| `beat "<at>" never fires (resolves outside the scene)` | `offsetFrames` pushed it past the scene; shrink it |
| `text is longer than 5 words` | shorten the `swap` to a keyword |
| `sfx cue from beat N is stale` | re-run `npm run reel -- beats <slug>` |
| `holds for Ns with no beats` | the scene is over 45 frames with an empty `beats[]` — derive some |

Then report the beat count per scene and the exact validate output. Never claim a scene's beats work without pasting that output.
