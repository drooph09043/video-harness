# Video Harness

Production harness for short-form video: content reels (Instagram Reels / YouTube Shorts — tech, finance, storytelling) and ads (own products or clients). Same system, two outputs.

## Hard rules

**Engine.** Remotion renders everything. Never switch engines without asking.

**Formats.** 9:16 (1080x1920) is the default. Ads can also render 4:5 (1080x1350), 1:1 (1080x1080), 16:9 (1920x1080). All renders: 30fps H.264 MP4. Safe areas per format live in `/src/formats`. For 9:16: keep text ≥150px from top/bottom, ≥80px from sides; leave room for platform UI on the right edge and bottom.

**Length.** Content reels: 30–60s. Ads: 6s, 15s, 30s cuts.

**Hook.** First 2 seconds must hook (a question, a surprising claim, or a strong visual change) — any visual mode.

**Pacing.** One idea per scene. Any scene longer than 6s needs a visual change.

**Captions.** Burned in, word-highlighted, on by default. Also export `.srt`.

**Audio.** Voice normalized to ~-14 LUFS. Music ducked under voice.

**Visual modes.** Every scene declares exactly one: `character`, `dialogue`, `motion`, `chart`, `3d`, `diagram`, `product`, `broll`, `text`. Pick whichever best explains that beat. Characters are optional and never used by default.

**Original work only.** Every character, design, and voice must be original. Never recreate, imitate, or reference copyrighted characters (cartoon, anime, film, game, mascot). Never clone or imitate a real person's voice. Use stock TTS voices or voices I own. If asked for a known character, offer an original one instead.

**Characters.** Never redraw a rig — change only pose, expression, and position props. Mouth shapes come from Rhubarb.

**Brand.** All colors, fonts, logos, spacing come from the active brand kit (`/brands/<brand>/tokens.ts`). Never hardcode them.

**Motion.** `spring()` for entrances, `interpolate()` with easing for everything else. No linear motion on UI elements.

**3D.** Keep live previews cheap. Pre-render heavy 3D in Blender.

**Ads.** Every claim must be true and checkable (proof note required). Required disclaimers from the brand's `legal.md` must appear on screen long enough to read (≥3s for 15s+ cuts). Music must have commercial-use licensing. End every ad with a CTA end card.

**Remotion license.** Free for individuals and companies up to 3 people, commercial use included. When `/new-ad` is used for a client, remind me to check whether the client (the entity that owns the project) needs a Remotion Company License — flag if client headcount ≥ 4.

**Workflow.** After building or editing a scene, render a still and check it before a full render.

## Model and token usage

- **Sonnet** — default for new reels, new scenes, motion work.
- **Haiku** — small edits (text, timing, colors, swapping assets). Say so explicitly when a task is this small.
- **Opus** — only for redesigning the harness or hard animation/layout problems.
- Work one reel per session. Suggest `/compact` after each finished scene, `/clear` after each finished reel.
- Read only the files a task needs. Edit instead of rewriting. Never paste whole files into chat. Build one scene at a time.

## Tooling

- **Remotion code**: follow the remotion-best-practices plugin skill. Project skills hold only our own rules (format, brand, hooks, compliance, platform specifics) — not general Remotion how-to.
- **Visual design**: use frontend-design principles for title/end cards, lower thirds, ad layouts, and brand-kit scaffolding. Brand tokens still win over its defaults.
- **3D**: build, light, and render via the Blender MCP — never as part of the Remotion render. Output to `/assets/3d/<name>/`: PNG sequence or MP4, the `.blend` file, and `meta.json` (resolution, fps, frame count, camera preset, render engine, samples). Remotion only imports finished renders. Simple 3D can still run live via `@remotion/three`.
- **Voice/sound**: the `tts` pipeline step stays a script (ElevenLabs API or the free Kokoro fallback) so renders stay repeatable. `sfx`/`music` are also scripted — they source licensed audio from Freesound (CC0/CC-BY only, each with a `license.json`) into `/assets/sfx/` and `/assets/music/`, and run automatically as steps inside `all`. The ElevenLabs-MCP-based `/sfx` and `/music` slash commands remain available as a manual, interactive alternative — picking/designing cast.json voices, or generating an ElevenLabs asset instead of a Freesound one — if the ElevenLabs MCP is ever connected, but they are not the default path. Never clone or imitate a real person's voice.
- **Local media in Remotion**: any local file fed to `<Audio src=...>` *or* `<OffthreadVideo src=...>` must go through `staticFile()` with a project-root-relative path, never a raw absolute filesystem path, or `remotion render` fails with a cryptic `"Can only download URLs starting with http:// or https://"` error — the render pipeline's asset-download proxy rejects any non-http(s) source, for video the same as for audio. Keep this in mind when adding a new audio- or video-playing component (see `renderProps.ts`, `Episode.tsx`, `MusicBed.tsx`, `SfxCue.tsx`, `ProductHero.tsx` for the existing pattern — and `BrollSlot.tsx`, `EnvironmentBackdrop.tsx`'s video-kind path, and `diagram`'s manim-output path for cases that still need this fix).
- **Generated environments**: when a scene's `character`/`dialogue`/`motion` visual needs an illustrated setting (see `visual-world`), generate it in the Gemini app (Imagen/Veo — consumer subscription, not an API key) and register it with `/gemini-asset`. Same originality rule as characters: never prompt for a copyrighted character or franchise.
- **MCP tool calls are expensive** — batch Blender work into as few calls as possible; don't reach for an MCP tool when the CLI already does the job.

## Layout

```
/brands/<brand>/      brand kit: tokens.ts, logo, fonts/, voice.md, legal.md
/characters/<name>/   original 2D rigs: SVG layers, mouth shapes, poses, expressions, character.json
/cast/cast.json        character -> TTS voice, personality, speaking style
/assets/3d/            Blender renders + GLB models
/assets/products/      product images, renders, GLB models
/assets/music/ /assets/sfx/   licensed audio, each with a license.json
/src/components/       shared components
/src/scenes/           reusable scene templates, one per visual mode
/src/formats/          aspect-ratio layouts and safe areas
/src/schema/           zod schemas
/episodes/<slug>/      storyboard.json, script.md, audio/, lipsync/, captions/, assets/, out/
/manim/                Manim scripts and renders
/scripts/              pipeline CLI (`npm run reel -- <subcommand>`)
```

See `README.md` for prerequisite tools and install status.
