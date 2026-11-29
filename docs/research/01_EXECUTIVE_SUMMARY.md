# 01 — Executive Summary

**Research date:** 27 November 2026. AI video pricing, model versions and repo star counts change monthly — re-verify anything marked *(volatile)* before committing money.

**Evidence legend used across all files**
- **[V]** Verified from a primary source (official docs, the repo README, the vendor pricing page) during this research.
- **[R]** Reported by a third party (blog, review, tutorial). Plausible, but not independently confirmed.
- **[I]** My inference or estimate. No direct source. Treat as a hypothesis to test.

---

## The one-paragraph answer

The people getting the best automated results in 2026 are **not** asking a video model to "make a reel". They have a coding agent write **code that renders video**: React/Remotion, HTML/GSAP (HyperFrames), Manim, or Blender Python. AI-generated clips and images are used only as **accents** inside that code-driven timeline. Narration timing (TTS → word timestamps) acts as the master clock. Your harness looks like slides because it is missing three layers, not because Remotion-style tools are the wrong choice:
1. A **creative-direction layer** that picks a different visual grammar per topic and per beat.
2. A **motion and camera vocabulary**: continuous motion, real 3D cameras, parallax, overshoot and anticipation.
3. A **sound-design and QC layer**: SFX on every visual event, music ducking, loudness checks, and an agent that reviews rendered frames.

All three can be added to what you already have.

## Top discoveries

1. **Agent-first video frameworks now exist and are mature enough to build on.**
   - Remotion released official Agent Skills (`npx skills add remotion-dev/skills`) in January 2026. A Remotion demo made this way reportedly got 6M+ views on X **[R]**.
   - HeyGen open-sourced **HyperFrames** (Apache-2.0, HTML + GSAP → MP4, built for agents) on 17 April 2026 **[V/R]**.
2. **Complete open-source "agentic studios" already exist. Don't rebuild them blindly.**
   - **OpenMontage** (AGPL-3.0, ~72k stars): research → script → scene plan → assets → edit → render, with human approval gates and "slideshow risk scoring" **[V]**.
   - **digitalsamba/claude-code-video-toolkit** (MIT): Claude Code skills for Remotion, voice, music, image/video models and optional Blender, plus a `qc.py` render checker **[V]**.
   - **explainroo** (MIT): a minimal "frames as pure functions of time" engine with Kokoro TTS, Whisper alignment and automated visual/audio verification **[V]**.
3. **The "flat Remotion video" problem has a known diagnosis.** The model writes code, not pixels. Given a short prompt it falls back to text, shapes and gradients, and every element enters with the same spring. Practitioners fix this by:
   - writing detailed design and motion direction,
   - loading real fonts and real assets,
   - dropping pre-made "designed moment" clips into key beats **[R]**.
4. **Blender + Claude is real, but it is a scripting tool, not an animator.**
   - There is now an **official Blender Lab MCP server**, released April 2026 with Anthropic's creative connectors, alongside the community `blender-mcp` **[V]**.
   - Independent tests report weak hero modelling and weak camera animation. One reviewer said a single donut used ~60% of a Max-plan session **[R]**.
   - **Conclusion:** use headless `blender -b -P script.py` with pre-built, parameterised asset kits. Don't have Claude sculpt live through MCP.
5. **Your hardware's real bottleneck is 16 GB of system RAM, not the 8 GB of VRAM.**
   - Wan 2.2 TI2V-5B "fits on 8 GB with ComfyUI offloading" **[V]**. But offloading needs system RAM, and Windows' commit limit (RAM + pagefile) breaks when large checkpoints load on 16 GB machines **[R]**.
   - Wan 14B, LTX-2.x and HunyuanVideo 1.5 are effectively out of reach locally. HunyuanVideo 1.5 officially needs 14 GB+ even with offloading **[V]**.
   - **A 32 GB RAM upgrade is the cheapest, highest-leverage hardware change.** **[I]**
6. **Hosted AI video is now cheap enough to use for accents** *(volatile)*:
   - Veo 3.1 Lite: ~$0.05/s at 720p **[R]**.
   - Veo 3.1 Fast: $0.10/s at 720p **[V via tracker]**.
   - Kling 2.6 Pro on fal: $0.07/s without audio **[V]**.
   - Four 5-second hero shots cost roughly **$1.40–$2.00 before retries** **[I]**.
7. **The open-source audio stack is fully viable and free:**
   - Kokoro-82M runs on CPU, Apache-2.0, and ranks among the top open TTS models **[R]**.
   - Qwen3-TTS (voice cloning plus natural-language voice direction) and Chatterbox are alternatives **[R]**.
   - ACE-Step 1.5 (MIT) does music; its small model runs in under 6 GB VRAM **[R]**.
   - MMAudio (CVPR 2025) generates video-to-Foley **[V]**. Check its weights licence before commercial use.

## Decisions (short form — full answers in `08_RECOMMENDED_STACK.md`)

| Question | Answer |
|---|---|
| Blender, Remotion, ComfyUI, or a combination? | **Remotion as the composer and timeline. React Three Fiber inside Remotion for most 3D. Headless Blender for a few hero 3D shots. ComfyUI/APIs for accents only.** |
| Can Claude Code orchestrate everything? | **Yes for planning, code, rendering, audio, assembly and frame-level QC.** It cannot reliably *judge taste* or *hand-animate characters*. Keep one optional human approval gate at storyboard. |
| Consistent characters? | **Don't generate characters per shot.** Use one rigged asset (2D SVG/Rive-style rig or a 3D GLB) reused everywhere, with Rhubarb-style viseme lip sync. Use reference-conditioned image models (FLUX Kontext / Qwen-Image-Edit) only for AI accent shots. |
| What runs on an RTX 3070? | Remotion/HyperFrames/Manim renders, Blender EEVEE, Kokoro (CPU), Whisper, ACE-Step small, SDXL/FLUX-class image gen with quantisation, and Wan 2.2 5B / FramePack *slowly*. Not 14B+ video models. |
| Best for quality? | S8 hybrid, with API hero shots (Kling/Veo) and Blender hero scenes. |
| Best for "fully automated, minimal editing"? | S1: Remotion + R3F code-first with a strong design system and an agentic QC loop. It scored highest overall (8.25/10). |

## What still needs a human (honestly)
- Approving the storyboard / creative direction for each reel. Optional, but this is the highest-leverage review.
- Building the reusable **asset and style kit** once: brand, character rig, 3D kit-bash library, SFX library. Agents assemble these well but design them poorly.
- Final taste check on the rendered reel. Agents check *defects*, not *whether it's good*.

## Biggest risks
- **Licences:** OpenMontage is AGPL (copyleft). Remotion is free only for individuals and companies of ≤3 people. MMAudio weights should be checked. LTX-2 uses a community licence.
- **Tool churn:** Veo 3.1 *preview* endpoints were scheduled to retire on 22 October 2026, with a new "Gemini Omni" replacement listed **[R]**. Build provider adapters, not hard-wired calls.
- **Token cost:** long agentic sessions that drive Blender interactively burn subscription limits **[R]**. Prefer generate-script → run-headless → inspect-frames loops.
