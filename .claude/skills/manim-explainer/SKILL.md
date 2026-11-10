---
name: manim-explainer
description: Use when building a diagram-mode scene — Manim script template and the 1080x1920 export pipeline this harness renders through.
---

# Manim explainer

Drives the `diagram` visual mode (`manimScript` path, rendered by `npm run reel -- manim <slug>` and played back via `AssetInsert`).

## How the pipeline renders it

`manim <slug>` runs, for every `diagram` scene:
```
python -m manim -r 1080,1920 -o <scene-id>.mp4 --media_dir episodes/<slug>/assets/manim <script>
```
So every Manim script must already target a 1080x1920 (9:16) frame — don't write a script assuming Manim's 16:9 default and rely on this harness to crop it.

## Script template

```python
from manim import *

class SceneName(Scene):
    def construct(self):
        # keep all text/shapes within the 9:16 safe area (see visual-modes / formats)
        title = Text("...", font_size=48)
        self.play(Write(title))
        self.wait(1)
        # animate the mechanism step by step — one concept transition per self.play
        self.play(FadeOut(title))
```

One `Scene` class per file, file path set as the scene's `manimScript` (relative to project root — `validate`'s `checkAssetsExist` checks the file exists before render).

## When to use diagram over motion/chart

Use `diagram` specifically for a process or mechanism with moving parts/relationships (data flowing through a system, a sequence of states, a geometric proof) — not for a single static stat (`chart`) or a plain word reveal (`motion`). If the explanation is just text appearing, it's cheaper to render as `motion`/`text` than to write and render a Manim script.

Keep each Manim scene focused on one mechanism step so it stays under the 6s-without-a-visual-change pacing rule; split a multi-step mechanism into multiple `diagram` scenes rather than one long animation.
