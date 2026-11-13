# Audio Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every episode run through `npm run reel -- all <slug>` ship with real narration, word-synced captions, sourced sound effects, and a mixed/ducked music bed — all free, local, and licensed — closing the single biggest quality gap in the existing video-harness (silent reels).

**Architecture:** Extend the existing pipeline-CLI/zod-schema/Remotion architecture — no new engine. Two new scripted sourcing commands (`sfx`, `music`) call a shared Freesound API client to resolve author-written "briefs" into licensed audio files, following the same author-writes-intent/pipeline-fills-resolved-value pattern `tts` already uses for `durationInFrames`. `SfxCue` (already built, never wired) gets connected into `Episode.tsx`. `src/schema/rules.ts` gains three new checks. Kokoro, faster-whisper, and Rhubarb get actually installed (they're currently just unimplemented stubs behind tool-detection functions that already correctly report "not installed").

**Tech Stack:** TypeScript, Remotion 4, zod, tsx (CLI runner), ffmpeg/ffprobe (already installed), Kokoro (`kokoro-onnx`, Python), faster-whisper (Python), Rhubarb Lip Sync (native binary), Freesound.org REST API, vitest (new — this project currently has no test runner).

## Global Constraints

- Voice normalized to ~-14 LUFS — already satisfied by `render.ts`'s existing `applyLoudnorm` on the final mixed output; do not duplicate this in the new work.
- Music ducked under voice — already implemented by `MusicBed`; no changes needed to that component.
- Captions burned in, word-highlighted, on by default; also export `.srt` — existing `Caption`/`captions.ts` already do this once faster-whisper is installed.
- Every character, design, and voice must be original; never clone or imitate a real person's voice — applies to any new cast.json voice-id work.
- Zero additional per-generation cost: Kokoro only for TTS (no ElevenLabs path work), Freesound free tier for SFX/music (CC0 + CC-BY only, per user decision).
- SFX/music licenses must be traceable: every sourced asset gets a `license.json`; every CC-BY asset gets a line in a project-level `ATTRIBUTIONS.md`.
- Tool binaries stay project-local where possible (e.g. `tools/rhubarb/`) rather than relying on system PATH/registry edits.
- Platform is Windows; all new scripts must work under PowerShell/cmd semantics already used elsewhere in `scripts/lib/exec.ts` (`shell: true` for anything resolving to a `.cmd` shim; avoid bash-only syntax).
- `onScreenText` alone no longer satisfies a scene's "has speech" requirement, **except** scenes with `ctaEndCard: true` — this exemption was added during planning after finding `demo-ad`'s `cta-6`/`cta-15` scenes are legitimate text-only end cards with no narration.

---

## Task 1: Add a test runner (vitest)

This project currently has zero automated tests (`package.json` has no test script, no test framework in `devDependencies`). Every later task in this plan needs a place to put real, runnable tests.

**Files:**
- Create: `vitest.config.ts`
- Create: `scripts/lib/exec.test.ts` (a trivial first test, proves the harness works)
- Modify: `package.json`

**Interfaces:**
- Produces: `npm test` runs `vitest run`; any `*.test.ts` file anywhere in the project is picked up.

- [ ] **Step 1: Install vitest**

Run: `npm i -D vitest --loglevel=error`

- [ ] **Step 2: Add the config**

```ts
// vitest.config.ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: ["node_modules", "dist", "build"],
  },
});
```

- [ ] **Step 3: Add the test script to package.json**

In `package.json`, inside `"scripts"`, add:

```json
"test": "vitest run"
```

- [ ] **Step 4: Write a trivial smoke test**

```ts
// scripts/lib/exec.test.ts
import { describe, expect, it } from "vitest";
import { toolExists } from "./exec";

describe("toolExists", () => {
  it("finds a binary that is definitely on PATH", () => {
    expect(toolExists("node")).toBe(true);
  });

  it("returns false for a binary that cannot exist", () => {
    expect(toolExists("definitely-not-a-real-binary-xyz")).toBe(false);
  });
});
```

- [ ] **Step 5: Run it**

Run: `npm test`
Expected: PASS, 2 tests in `scripts/lib/exec.test.ts`.

- [ ] **Step 6: Commit**

```bash
git add vitest.config.ts package.json package-lock.json scripts/lib/exec.test.ts
git commit -m "Add vitest as the project's test runner"
```

---

## Task 2: Install local TTS, caption, and lipsync tools

This is a prerequisite install task, not a code-writing task. It unblocks every later task that needs to actually run Kokoro/faster-whisper/Rhubarb rather than just hitting their "not installed" branch.

**Files:**
- Modify: `scripts/lib/tools.ts` (`checkRhubarb` must also check a project-local path)
- Create: `tools/rhubarb/` (binary, not committed — add to `.gitignore`)
- Modify: `.gitignore`
- Modify: `README.md` (flip the prerequisite table rows to ✅ once installed)

**Interfaces:**
- Produces: `checkTts().engine === "kokoro"`, `checkCaptionsTool().ok === true`, `rhubarbBinary(): string` (absolute path to the project-local Rhubarb executable), `checkRhubarb().ok === true`.

- [ ] **Step 1: Install Kokoro**

Run: `pip install kokoro-onnx`

Download `kokoro-v1.0.onnx` and `voices-v1.0.bin` from https://github.com/thewh1teagle/kokoro-onnx/releases into `assets/tts/` (create the directory if it doesn't exist). These are the exact filenames `scripts/commands/tts.ts`'s `synthesizeKokoro` already hardcodes (`assets/tts/kokoro-v1.0.onnx`, `assets/tts/voices-v1.0.bin`).

- [ ] **Step 2: Verify Kokoro**

Run: `python -c "from kokoro_onnx import Kokoro; k = Kokoro('assets/tts/kokoro-v1.0.onnx', 'assets/tts/voices-v1.0.bin'); print('ok')"`
Expected: prints `ok` with no traceback.

- [ ] **Step 3: Install faster-whisper**

Run: `pip install faster-whisper`

- [ ] **Step 4: Verify faster-whisper**

Run: `python -c "from faster_whisper import WhisperModel; WhisperModel('small'); print('ok')"`
Expected: downloads the `small` model on first run (one-time, ~500MB), then prints `ok`.

- [ ] **Step 5: Install Rhubarb into a project-local folder**

Download `Rhubarb-Lip-Sync-1.14.0-Windows.zip` from https://github.com/DanielSWolf/rhubarb-lip-sync/releases, extract it, and copy the extracted folder's contents into a new `tools/rhubarb/` directory at the project root, so `tools/rhubarb/rhubarb.exe` exists. Do **not** add it to system PATH.

- [ ] **Step 6: Add a project-local path check to `checkRhubarb`**

In `scripts/lib/tools.ts`, add near the top:

```ts
import fs from "node:fs";
import path from "node:path";
import { pythonCheck, toolExists } from "./exec";
import { projectRoot } from "./paths";
```

(`fs`, `path`, and `projectRoot` are new imports — the file currently only imports from `./exec`.)

Add, and export, a helper for the binary's location:

```ts
export const rhubarbBinary = (): string =>
  path.join(projectRoot, "tools", "rhubarb", "rhubarb.exe");
```

Replace the existing `checkRhubarb`:

```ts
export const checkRhubarb = (): ToolCheck => {
  if (toolExists("rhubarb"))
    return { ok: true, message: "Rhubarb available (PATH)" };
  if (fs.existsSync(rhubarbBinary()))
    return { ok: true, message: "Rhubarb available (tools/rhubarb)" };
  return { ok: false, message: "Rhubarb Lip Sync not installed — see README.md" };
};
```

- [ ] **Step 7: Make `lipsync.ts` use the resolved binary**

In `scripts/commands/lipsync.ts`, change the import line:

```ts
import { checkRhubarb, rhubarbBinary } from "../lib/tools";
```

and change the `run("rhubarb", ...)` call to:

```ts
import { toolExists } from "../lib/exec";
// ...
const rhubarbCmd = toolExists("rhubarb") ? "rhubarb" : rhubarbBinary();
const result = run(rhubarbCmd, ["-f", "json", "-o", outFile, audioFile]);
```

- [ ] **Step 8: Ignore the local binary**

In `.gitignore`, add a line:

```
/tools/rhubarb/
```

- [ ] **Step 9: Verify end to end**

Run: `npm test` (nothing should break)
Run: `node -e "const {checkTts,checkCaptionsTool,checkRhubarb}=require('./scripts/lib/tools'); console.log(checkTts(), checkCaptionsTool(), checkRhubarb())"` — actually this file is ESM/TS, so instead run:
`npx tsx -e "import {checkTts,checkCaptionsTool,checkRhubarb} from './scripts/lib/tools'; console.log(checkTts(), checkCaptionsTool(), checkRhubarb())"`
Expected: all three print `{ ok: true, ... }`.

- [ ] **Step 10: Update README's prerequisite table**

In `README.md`, flip the Blender/Manim rows alone stay ❌; change Rhubarb, faster-whisper rows to ✅ installed, and update the Kokoro row (it's listed under "free fallback" currently — mark it ✅ installed, project-local at `/assets/tts/`). Also note Rhubarb lives at `tools/rhubarb/`, not PATH.

- [ ] **Step 11: Commit**

```bash
git add scripts/lib/tools.ts scripts/commands/lipsync.ts .gitignore README.md
git commit -m "Install and wire up Kokoro, faster-whisper, and project-local Rhubarb"
```

---

## Task 3: Freesound API client

**Files:**
- Create: `scripts/lib/freesound.ts`
- Test: `scripts/lib/freesound.test.ts`
- Modify: `.env.example`
- Modify: `scripts/lib/tools.ts` (add `checkFreesound`)

**Interfaces:**
- Produces:
  - `type FreesoundLicense = "CC0" | "CC-BY"`
  - `type FreesoundResult = { id: number; name: string; username: string; license: FreesoundLicense; previewUrl: string; durationSeconds: number }`
  - `classifyLicense(licenseUrl: string): FreesoundLicense | null`
  - `searchSound(query: string, opts: { apiKey: string; maxDurationSec?: number; fetchFn?: typeof fetch }): Promise<FreesoundResult[]>`
  - `downloadSound(result: FreesoundResult, destFile: string, opts?: { fetchFn?: typeof fetch }): Promise<void>`
  - `checkFreesound(): ToolCheck` (in `tools.ts`)

### Prerequisite (not scriptable): get a Freesound API key

Before this task's tests against the *real* API can run (not required for the unit tests below, which use a mocked fetch), sign up for a free account at https://freesound.org and create an API key under your account's API credentials page. Put it in `.env` as `FREESOUND_API_KEY=<key>`. This is the one step in the whole plan that needs a human in the loop — stop and ask the user for this if `.env` doesn't already have it set by the time Task 8 (the `sfx` command) needs to be verified against the live API.

- [ ] **Step 1: Document the env var**

In `.env.example`, append:

```
# Required for autonomous SFX/music sourcing (scripts/commands/sfx.ts, music.ts).
# Free account + API key at https://freesound.org/apiv2/apply/
FREESOUND_API_KEY=
```

- [ ] **Step 2: Write the failing license-classification tests**

```ts
// scripts/lib/freesound.test.ts
import { describe, expect, it, vi } from "vitest";
import { classifyLicense, downloadSound, searchSound } from "./freesound";

describe("classifyLicense", () => {
  it("classifies CC0 URLs", () => {
    expect(classifyLicense("http://creativecommons.org/publicdomain/zero/1.0/")).toBe("CC0");
    expect(classifyLicense("https://creativecommons.org/publicdomain/zero/1.0/")).toBe("CC0");
  });

  it("classifies plain CC-BY URLs", () => {
    expect(classifyLicense("https://creativecommons.org/licenses/by/4.0/")).toBe("CC-BY");
    expect(classifyLicense("http://creativecommons.org/licenses/by/3.0/")).toBe("CC-BY");
  });

  it("rejects CC-BY-SA, CC-BY-NC, and CC-BY-ND", () => {
    expect(classifyLicense("https://creativecommons.org/licenses/by-sa/4.0/")).toBeNull();
    expect(classifyLicense("https://creativecommons.org/licenses/by-nc/4.0/")).toBeNull();
    expect(classifyLicense("https://creativecommons.org/licenses/by-nd/4.0/")).toBeNull();
  });

  it("rejects unrelated strings", () => {
    expect(classifyLicense("https://example.com/some-license")).toBeNull();
  });
});

describe("searchSound", () => {
  it("filters results to CC0/CC-BY only and maps fields", async () => {
    const fakeResponse = {
      results: [
        {
          id: 1,
          name: "kitchen sizzle",
          username: "alice",
          license: "https://creativecommons.org/publicdomain/zero/1.0/",
          previews: { "preview-hq-mp3": "https://example.com/1.mp3" },
          duration: 4.2,
        },
        {
          id: 2,
          name: "sizzle but NC",
          username: "bob",
          license: "https://creativecommons.org/licenses/by-nc/4.0/",
          previews: { "preview-hq-mp3": "https://example.com/2.mp3" },
          duration: 3.1,
        },
      ],
    };
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => fakeResponse,
    });

    const results = await searchSound("kitchen sizzle", { apiKey: "test-key", fetchFn: fetchFn as unknown as typeof fetch });

    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({
      id: 1,
      name: "kitchen sizzle",
      username: "alice",
      license: "CC0",
      previewUrl: "https://example.com/1.mp3",
      durationSeconds: 4.2,
    });
    const calledUrl = String(fetchFn.mock.calls[0][0]);
    expect(calledUrl).toContain("query=kitchen+sizzle");
    expect(calledUrl).toContain("token=test-key");
  });

  it("filters out results longer than maxDurationSec", async () => {
    const fakeResponse = {
      results: [
        {
          id: 3,
          name: "long ambience",
          username: "carol",
          license: "https://creativecommons.org/publicdomain/zero/1.0/",
          previews: { "preview-hq-mp3": "https://example.com/3.mp3" },
          duration: 120,
        },
      ],
    };
    const fetchFn = vi.fn().mockResolvedValue({ ok: true, json: async () => fakeResponse });

    const results = await searchSound("ambience", {
      apiKey: "test-key",
      maxDurationSec: 15,
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    expect(results).toHaveLength(0);
  });

  it("throws on a non-ok response", async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, status: 401, text: async () => "unauthorized" });
    await expect(
      searchSound("x", { apiKey: "bad", fetchFn: fetchFn as unknown as typeof fetch }),
    ).rejects.toThrow(/401/);
  });
});

describe("downloadSound", () => {
  it("rejects on a non-ok response", async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, status: 404, text: async () => "not found" });
    await expect(
      downloadSound(
        { id: 1, name: "x", username: "y", license: "CC0", previewUrl: "https://example.com/1.mp3", durationSeconds: 1 },
        "/tmp/does-not-matter.mp3",
        { fetchFn: fetchFn as unknown as typeof fetch },
      ),
    ).rejects.toThrow(/404/);
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npm test -- freesound`
Expected: FAIL with "Cannot find module './freesound'" (the file doesn't exist yet).

- [ ] **Step 4: Implement `scripts/lib/freesound.ts`**

```ts
import fs from "node:fs";
import path from "node:path";

export type FreesoundLicense = "CC0" | "CC-BY";

export type FreesoundResult = {
  id: number;
  name: string;
  username: string;
  license: FreesoundLicense;
  previewUrl: string;
  durationSeconds: number;
};

type RawFreesoundResult = {
  id: number;
  name: string;
  username: string;
  license: string;
  previews: Record<string, string>;
  duration: number;
};

/** Only plain CC0 and plain CC-BY are allowed — CC-BY-SA/NC/ND are deliberately excluded. */
export const classifyLicense = (licenseUrl: string): FreesoundLicense | null => {
  if (licenseUrl.includes("/publicdomain/zero/")) return "CC0";
  if (/\/licenses\/by\/[\d.]+\/?$/.test(licenseUrl)) return "CC-BY";
  return null;
};

const toResult = (raw: RawFreesoundResult, license: FreesoundLicense): FreesoundResult => ({
  id: raw.id,
  name: raw.name,
  username: raw.username,
  license,
  previewUrl: raw.previews["preview-hq-mp3"],
  durationSeconds: raw.duration,
});

export const searchSound = async (
  query: string,
  opts: { apiKey: string; maxDurationSec?: number; fetchFn?: typeof fetch },
): Promise<FreesoundResult[]> => {
  const fetchFn = opts.fetchFn ?? fetch;
  const url = new URL("https://freesound.org/apiv2/search/text/");
  url.searchParams.set("query", query);
  url.searchParams.set("fields", "id,name,username,license,previews,duration");
  url.searchParams.set("token", opts.apiKey);

  const res = await fetchFn(url.toString());
  if (!res.ok) {
    throw new Error(`freesound search ${res.status}: ${await res.text()}`);
  }
  const data = (await res.json()) as { results: RawFreesoundResult[] };

  const out: FreesoundResult[] = [];
  for (const raw of data.results) {
    const license = classifyLicense(raw.license);
    if (!license) continue;
    if (opts.maxDurationSec !== undefined && raw.duration > opts.maxDurationSec) continue;
    out.push(toResult(raw, license));
  }
  return out;
};

export const downloadSound = async (
  result: FreesoundResult,
  destFile: string,
  opts: { fetchFn?: typeof fetch } = {},
): Promise<void> => {
  const fetchFn = opts.fetchFn ?? fetch;
  const res = await fetchFn(result.previewUrl);
  if (!res.ok) {
    throw new Error(`freesound download ${res.status}: ${await res.text()}`);
  }
  fs.mkdirSync(path.dirname(destFile), { recursive: true });
  fs.writeFileSync(destFile, Buffer.from(await res.arrayBuffer()));
};
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npm test -- freesound`
Expected: PASS, all cases green.

- [ ] **Step 6: Add `checkFreesound` to `tools.ts`**

In `scripts/lib/tools.ts`, add:

```ts
export const checkFreesound = (): ToolCheck =>
  process.env.FREESOUND_API_KEY
    ? { ok: true, message: "Freesound API key found" }
    : { ok: false, message: "FREESOUND_API_KEY not set in .env — see README.md" };
```

- [ ] **Step 7: Commit**

```bash
git add scripts/lib/freesound.ts scripts/lib/freesound.test.ts scripts/lib/tools.ts .env.example
git commit -m "Add Freesound API client with CC0/CC-BY license filtering"
```

---

## Task 4: Audio duration-fitting helper

**Files:**
- Create: `scripts/lib/audio.ts`
- Test: `scripts/lib/audio.test.ts`

**Interfaces:**
- Consumes: `run` from `scripts/lib/exec.ts` (`run(cmd: string, args?: string[], opts?: { shell?: boolean }): RunResult`).
- Produces: `probeDurationSeconds(file: string): number`, `fitToDuration(srcFile: string, targetSeconds: number, destFile: string): void`.

This uses the real, already-installed `ffmpeg`/`ffprobe` rather than mocks — consistent with how `render.ts` verifies its own output.

- [ ] **Step 1: Write the failing tests**

```ts
// scripts/lib/audio.test.ts
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { run } from "./exec";
import { fitToDuration, probeDurationSeconds } from "./audio";

describe("fitToDuration", () => {
  let tmpDir: string;
  let srcFile: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "audio-test-"));
    srcFile = path.join(tmpDir, "src.wav");
    // 2 seconds of silence — a real, tiny audio file, no network/binary assets needed.
    const result = run("ffmpeg", [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "anullsrc=r=44100:cl=mono",
      "-t",
      "2",
      srcFile,
    ]);
    if (!result.ok) throw new Error(`setup failed: ${result.stderr}`);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("trims a file longer than the target", () => {
    const dest = path.join(tmpDir, "trimmed.wav");
    fitToDuration(srcFile, 1, dest);
    expect(probeDurationSeconds(dest)).toBeGreaterThan(0.8);
    expect(probeDurationSeconds(dest)).toBeLessThan(1.2);
  });

  it("loops a file shorter than the target", () => {
    const dest = path.join(tmpDir, "looped.wav");
    fitToDuration(srcFile, 5, dest);
    expect(probeDurationSeconds(dest)).toBeGreaterThan(4.5);
    expect(probeDurationSeconds(dest)).toBeLessThan(5.5);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npm test -- audio`
Expected: FAIL with "Cannot find module './audio'".

- [ ] **Step 3: Implement `scripts/lib/audio.ts`**

```ts
import { run } from "./exec";

export const probeDurationSeconds = (file: string): number => {
  const result = run("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "csv=p=0",
    file,
  ]);
  return result.ok ? parseFloat(result.stdout.trim()) : 0;
};

/** Trims a longer file or loops a shorter one so it matches `targetSeconds`. */
export const fitToDuration = (
  srcFile: string,
  targetSeconds: number,
  destFile: string,
): void => {
  const srcSeconds = probeDurationSeconds(srcFile);
  if (srcSeconds <= 0) {
    throw new Error(`fitToDuration: could not read duration of "${srcFile}"`);
  }

  const result =
    srcSeconds >= targetSeconds
      ? run("ffmpeg", ["-y", "-i", srcFile, "-t", String(targetSeconds), "-c", "copy", destFile])
      : run("ffmpeg", [
          "-y",
          "-stream_loop",
          String(Math.ceil(targetSeconds / srcSeconds) - 1),
          "-i",
          srcFile,
          "-t",
          String(targetSeconds),
          "-c",
          "copy",
          destFile,
        ]);

  if (!result.ok) {
    throw new Error(`fitToDuration: ffmpeg failed — ${result.stderr}`);
  }
};
```

- [ ] **Step 4: Run to verify it passes**

Run: `npm test -- audio`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/lib/audio.ts scripts/lib/audio.test.ts
git commit -m "Add ffmpeg-based duration-fitting helper for sourced music tracks"
```

---

## Task 5: Schema — scene SFX cues and the tightened narration rule

**Files:**
- Modify: `src/schema/scene.ts`
- Test: `src/schema/scene.test.ts`

**Interfaces:**
- Produces: `sceneSfxCueSchema`, `type SceneSfxCue = { brief: string; startFrame: number; volume: number; src?: string }`, `sceneSchema` now has a `sfx: SceneSfxCue[]` field (default `[]`).

- [ ] **Step 1: Write the failing tests**

```ts
// src/schema/scene.test.ts
import { describe, expect, it } from "vitest";
import { sceneSchema } from "./scene";

const baseVisual = { mode: "text" as const, background: "solid" as const };

describe("sceneSchema narration requirement", () => {
  it("rejects a scene with only onScreenText and no ctaEndCard", () => {
    const result = sceneSchema.safeParse({
      id: "s1",
      onScreenText: "hello",
      visual: baseVisual,
    });
    expect(result.success).toBe(false);
  });

  it("accepts a ctaEndCard scene with only onScreenText", () => {
    const result = sceneSchema.safeParse({
      id: "cta",
      onScreenText: "Follow for more",
      ctaEndCard: true,
      visual: baseVisual,
    });
    expect(result.success).toBe(true);
  });

  it("still accepts a scene with narration", () => {
    const result = sceneSchema.safeParse({
      id: "s2",
      narration: "hello there",
      visual: baseVisual,
    });
    expect(result.success).toBe(true);
  });

  it("still accepts a scene with dialogue lines", () => {
    const result = sceneSchema.safeParse({
      id: "s3",
      lines: [{ speaker: "nova", text: "hi" }],
      visual: baseVisual,
    });
    expect(result.success).toBe(true);
  });
});

describe("scene.sfx", () => {
  it("defaults to an empty array", () => {
    const result = sceneSchema.parse({
      id: "s4",
      narration: "hello",
      visual: baseVisual,
    });
    expect(result.sfx).toEqual([]);
  });

  it("accepts a cue with a brief and startFrame", () => {
    const result = sceneSchema.parse({
      id: "s5",
      narration: "hello",
      visual: baseVisual,
      sfx: [{ brief: "kitchen sizzle", startFrame: 10 }],
    });
    expect(result.sfx).toEqual([{ brief: "kitchen sizzle", startFrame: 10, volume: 1 }]);
  });

  it("rejects a negative startFrame", () => {
    const result = sceneSchema.safeParse({
      id: "s6",
      narration: "hello",
      visual: baseVisual,
      sfx: [{ brief: "x", startFrame: -1 }],
    });
    expect(result.success).toBe(false);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npm test -- scene`
Expected: FAIL — the "rejects a scene with only onScreenText" test currently passes (old behavior), and `scene.sfx` doesn't exist yet so the defaulting/cue tests fail with a type/runtime mismatch.

- [ ] **Step 3: Implement the schema changes**

In `src/schema/scene.ts`, add after `dialogueLineSchema`:

```ts
export const sceneSfxCueSchema = z.object({
  /** Author-written search phrase, e.g. "kitchen sizzle" — resolved to a real file by the `sfx` pipeline step. */
  brief: z.string(),
  /** Frame within the scene (not the episode) at which the effect fires. */
  startFrame: z.number().int().nonnegative(),
  volume: z.number().min(0).max(1).default(1),
  /** Filled in by `scripts/commands/sfx.ts`; absent means not yet sourced. */
  src: z.string().optional(),
});
export type SceneSfxCue = z.infer<typeof sceneSfxCueSchema>;
```

Add a field to `sceneSchema`'s object (alongside `characters: z.array(sceneCharacterSchema).default([])`):

```ts
    sfx: z.array(sceneSfxCueSchema).default([]),
```

Replace the narration-requirement check inside `.superRefine`:

```ts
    if (!scene.narration && !scene.lines?.length && !scene.ctaEndCard) {
      ctx.addIssue({
        code: "custom",
        message:
          "scene needs narration or dialogue lines (onScreenText alone isn't enough, unless the scene is a ctaEndCard)",
        path: ["narration"],
      });
    }
```

(This replaces the old `if (!scene.narration && !scene.lines?.length && !scene.onScreenText)` condition — `onScreenText` is dropped as a satisfier, `scene.ctaEndCard` is added as an exemption.)

- [ ] **Step 4: Run to verify it passes**

Run: `npm test -- scene`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/schema/scene.ts src/schema/scene.test.ts
git commit -m "Add scene.sfx cues; require real speech except on CTA end cards"
```

---

## Task 6: Schema — episode music brief/track split

**Files:**
- Modify: `src/schema/episode.ts`
- Test: `src/schema/episode.test.ts`

**Interfaces:**
- Produces: `episodeMusicSchema`, `type EpisodeMusic = { brief: string; volume: number; track?: string }`, `episodeSchema.music` is now `episodeMusicSchema.optional()`.

- [ ] **Step 1: Write the failing tests**

```ts
// src/schema/episode.test.ts
import { describe, expect, it } from "vitest";
import { episodeSchema } from "./episode";

const scene = {
  id: "s1",
  narration: "hello",
  visual: { mode: "text" as const, background: "solid" as const },
};

const baseEpisode = {
  slug: "test-ep",
  title: "Test",
  kind: "content" as const,
  format: "faceless-motion" as const,
  scenes: [scene],
};

describe("episode.music", () => {
  it("accepts a brief with no track yet", () => {
    const result = episodeSchema.safeParse({ ...baseEpisode, music: { brief: "upbeat lo-fi" } });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.music).toEqual({ brief: "upbeat lo-fi", volume: 0.3, track: undefined });
    }
  });

  it("accepts a brief with a resolved track", () => {
    const result = episodeSchema.safeParse({
      ...baseEpisode,
      music: { brief: "upbeat lo-fi", track: "upbeat-lo-fi", volume: 0.2 },
    });
    expect(result.success).toBe(true);
  });

  it("rejects music with no brief", () => {
    const result = episodeSchema.safeParse({ ...baseEpisode, music: { track: "x" } });
    expect(result.success).toBe(false);
  });

  it("allows an episode with no music block at all", () => {
    const result = episodeSchema.safeParse(baseEpisode);
    expect(result.success).toBe(true);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npm test -- episode`
Expected: FAIL — the "rejects music with no brief" case currently passes validation (old schema has no `brief` field at all), so this assertion fails against current behavior.

- [ ] **Step 3: Implement the schema change**

In `src/schema/episode.ts`, add before `episodeSchema`:

```ts
export const episodeMusicSchema = z.object({
  /** Author-written mood/style phrase, e.g. "upbeat lo-fi" — resolved to a real track by the `music` pipeline step. */
  brief: z.string(),
  volume: z.number().min(0).max(1).default(0.3),
  /** Filled in by `scripts/commands/music.ts`; absent means not yet sourced. */
  track: z.string().optional(),
});
export type EpisodeMusic = z.infer<typeof episodeMusicSchema>;
```

Replace the inline `music` field inside `episodeSchema`'s object:

```ts
    music: episodeMusicSchema.optional(),
```

- [ ] **Step 4: Run to verify it passes**

Run: `npm test -- episode`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/schema/episode.ts src/schema/episode.test.ts
git commit -m "Split episode.music into an author-written brief and a pipeline-filled track"
```

---

## Task 7: Validation layer — captions-exist, sfx-assets-exist, and attribution checks

**Files:**
- Modify: `scripts/lib/paths.ts` (add `sfxDir`)
- Modify: `scripts/lib/storyboard.ts` (generalize license reading, add attribution reading, extend `buildRuleContext`)
- Modify: `src/schema/rules.ts` (extend `RuleContext`, add three check functions, wire them in)
- Test: `src/schema/rules.test.ts`

**Interfaces:**
- Consumes: `SceneSfxCue` from Task 5, `EpisodeMusic` from Task 6.
- Produces: `RuleContext` now has `captionsDir: string`, `sfxLicenses: Record<string, { commercialUseAllowed: boolean; attributionRequired: boolean }>`, `attributionsText: string`; `musicLicenses` gains `attributionRequired` on each entry. `validateEpisodeRules` now also runs `checkCaptionsExist`, `checkSfxAssetsExist`, `checkAttribution`.

- [ ] **Step 1: Add `sfxDir` to paths.ts**

In `scripts/lib/paths.ts`, add next to `musicDir`:

```ts
export const sfxDir = () => path.join(projectRoot, "assets", "sfx");
```

- [ ] **Step 2: Write the failing rule tests**

```ts
// src/schema/rules.test.ts
import { describe, expect, it } from "vitest";
import { validateEpisodeRules, type RuleContext } from "./rules";
import type { Episode } from "./episode";

const baseCtx: RuleContext = {
  projectRoot: "/project",
  cast: {},
  fps: 30,
  lipsyncDir: "/project/episodes/x/lipsync",
  captionsDir: "/project/episodes/x/captions",
  brandLegalDisclaimers: [],
  musicLicenses: {},
  sfxLicenses: {},
  attributionsText: "",
};

const baseEpisode = (overrides: Partial<Episode>): Episode =>
  ({
    slug: "x",
    title: "X",
    kind: "content",
    brand: "default",
    format: "faceless-motion",
    aspectRatios: ["9:16"],
    captions: false,
    cast: [],
    scenes: [],
    ...overrides,
  }) as Episode;

describe("checkCaptionsExist", () => {
  it("is skipped when episode.captions is false", () => {
    const episode = baseEpisode({ captions: false, scenes: [] });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors).toEqual([]);
  });

  it("errors when captions are enabled but words.json is missing", () => {
    const episode = baseEpisode({
      captions: true,
      scenes: [
        {
          id: "s1",
          narration: "hi",
          visual: { mode: "text", background: "solid" },
          characters: [],
          sfx: [],
          transitionIn: "cut",
          transitionOut: "cut",
          ctaEndCard: false,
        } as unknown as Episode["scenes"][number],
      ],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("captions/words.json"))).toBe(true);
  });
});

describe("checkSfxAssetsExist", () => {
  it("errors when a resolved sfx src does not exist on disk", () => {
    const episode = baseEpisode({
      scenes: [
        {
          id: "s1",
          narration: "hi",
          visual: { mode: "text", background: "solid" },
          characters: [],
          sfx: [{ brief: "x", startFrame: 0, volume: 1, src: "assets/sfx/missing/does-not-exist.mp3" }],
          transitionIn: "cut",
          transitionOut: "cut",
          ctaEndCard: false,
        } as unknown as Episode["scenes"][number],
      ],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors.some((e) => e.includes("does-not-exist.mp3"))).toBe(true);
  });

  it("passes when a cue has no src yet (not sourced)", () => {
    const episode = baseEpisode({
      scenes: [
        {
          id: "s1",
          narration: "hi",
          visual: { mode: "text", background: "solid" },
          characters: [],
          sfx: [{ brief: "x", startFrame: 0, volume: 1 }],
          transitionIn: "cut",
          transitionOut: "cut",
          ctaEndCard: false,
        } as unknown as Episode["scenes"][number],
      ],
    });
    const { errors } = validateEpisodeRules(episode, baseCtx);
    expect(errors).toEqual([]);
  });
});

describe("checkAttribution", () => {
  it("errors when a CC-BY music track is used but not credited", () => {
    const episode = baseEpisode({
      music: { brief: "lofi", volume: 0.3, track: "lofi-track" },
      scenes: [],
    });
    const ctx: RuleContext = {
      ...baseCtx,
      musicLicenses: { "lofi-track": { commercialUseAllowed: true, attributionRequired: true } },
      attributionsText: "",
    };
    const { errors } = validateEpisodeRules(episode, ctx);
    expect(errors.some((e) => e.includes("lofi-track"))).toBe(true);
  });

  it("passes when the CC-BY track is credited in ATTRIBUTIONS.md", () => {
    const episode = baseEpisode({
      music: { brief: "lofi", volume: 0.3, track: "lofi-track" },
      scenes: [],
    });
    const ctx: RuleContext = {
      ...baseCtx,
      musicLicenses: { "lofi-track": { commercialUseAllowed: true, attributionRequired: true } },
      attributionsText: '- "lofi-track" — "Lofi Beat" by someone (Freesound #1, CC-BY)\n',
    };
    const { errors } = validateEpisodeRules(episode, ctx);
    expect(errors).toEqual([]);
  });

  it("passes for CC0 tracks with no attribution needed", () => {
    const episode = baseEpisode({
      music: { brief: "lofi", volume: 0.3, track: "lofi-track" },
      scenes: [],
    });
    const ctx: RuleContext = {
      ...baseCtx,
      musicLicenses: { "lofi-track": { commercialUseAllowed: true, attributionRequired: false } },
    };
    const { errors } = validateEpisodeRules(episode, ctx);
    expect(errors).toEqual([]);
  });
});
```

- [ ] **Step 3: Run to verify it fails**

Run: `npm test -- rules`
Expected: FAIL — `RuleContext` doesn't have `captionsDir`/`sfxLicenses`/`attributionsText` yet (type error), and none of the three new behaviors exist.

- [ ] **Step 4: Extend `RuleContext` and add the new check functions**

In `src/schema/rules.ts`, update the type:

```ts
export type RuleContext = {
  projectRoot: string;
  cast: Cast;
  fps: number;
  lipsyncDir: string;
  captionsDir: string;
  brandLegalDisclaimers: string[];
  musicLicenses: Record<string, { commercialUseAllowed: boolean; attributionRequired: boolean }>;
  sfxLicenses: Record<string, { commercialUseAllowed: boolean; attributionRequired: boolean }>;
  attributionsText: string;
};
```

Add three functions (place them after `checkAssetsExist`):

```ts
function checkCaptionsExist(episode: Episode, ctx: RuleContext, errors: string[]) {
  if (!episode.captions) return;
  const wordsPath = path.join(ctx.captionsDir, "words.json");
  if (!fileExists(wordsPath)) {
    errors.push("captions are enabled but captions/words.json does not exist — run `captions`");
    return;
  }
  const words = JSON.parse(fs.readFileSync(wordsPath, "utf8")) as Record<string, unknown[]>;
  for (const scene of episode.scenes) {
    const hasSpeech = Boolean(scene.narration) || Boolean(scene.lines?.length);
    if (hasSpeech && !words[scene.id]) {
      errors.push(`scene "${scene.id}": captions enabled but no caption words for this scene`);
    }
  }
}

function sfxAssetName(src: string): string {
  return path.basename(path.dirname(src));
}

function checkSfxAssetsExist(episode: Episode, ctx: RuleContext, errors: string[]) {
  for (const scene of episode.scenes) {
    for (const cue of scene.sfx) {
      if (!cue.src) continue;
      if (!fileExists(path.join(ctx.projectRoot, cue.src))) {
        errors.push(`scene "${scene.id}": sfx asset "${cue.src}" does not exist`);
      }
    }
  }
}

function checkAttribution(episode: Episode, ctx: RuleContext, errors: string[]) {
  const checkOne = (
    name: string,
    licenses: Record<string, { attributionRequired: boolean }>,
    label: string,
  ) => {
    const license = licenses[name];
    if (license?.attributionRequired && !ctx.attributionsText.includes(name)) {
      errors.push(`${label} "${name}" requires attribution but is not listed in ATTRIBUTIONS.md`);
    }
  };
  if (episode.music?.track) checkOne(episode.music.track, ctx.musicLicenses, "music track");
  for (const scene of episode.scenes) {
    for (const cue of scene.sfx) {
      if (cue.src) checkOne(sfxAssetName(cue.src), ctx.sfxLicenses, "sfx asset");
    }
  }
}
```

Update `checkAdRules`'s existing music-license check to keep working with the richer type (no change needed there — it already only reads `.commercialUseAllowed`, which still exists on the extended type).

Wire the three new functions into `validateEpisodeRules`:

```ts
export const validateEpisodeRules = (
  episode: Episode,
  ctx: RuleContext,
): ValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];

  checkDuration(episode, ctx, errors);
  checkHook(episode, errors);
  checkDialogueSpeakers(episode, ctx, errors);
  checkLipsync(episode, ctx, errors);
  checkAssetsExist(episode, ctx, errors);
  checkCaptionsExist(episode, ctx, errors);
  checkSfxAssetsExist(episode, ctx, errors);
  checkAttribution(episode, ctx, errors);
  check3dAssets(episode, ctx, errors);
  checkAdRules(episode, ctx, errors, warnings);

  return { errors, warnings };
};
```

- [ ] **Step 5: Run to verify it passes**

Run: `npm test -- rules`
Expected: PASS.

- [ ] **Step 6: Generalize license reading and wire up `buildRuleContext` in `storyboard.ts`**

In `scripts/lib/storyboard.ts`, replace the `readMusicLicenses` function with a generalized version, and add attribution reading. Update the imports line to add `sfxDir`:

```ts
import {
  brandDir,
  castJsonPath,
  musicDir,
  sfxDir,
  projectRoot,
  storyboardPath,
} from "./paths";
```

Replace:

```ts
/** Each track lives at /assets/music/<track>/ with a sibling license.json. */
const readMusicLicenses = (): Record<
  string,
  { commercialUseAllowed: boolean }
> => {
  const licenses: Record<string, { commercialUseAllowed: boolean }> = {};
  if (!fs.existsSync(musicDir())) return licenses;
  for (const track of fs.readdirSync(musicDir())) {
    const licensePath = path.join(musicDir(), track, "license.json");
    if (fs.existsSync(licensePath)) {
      const license = JSON.parse(fs.readFileSync(licensePath, "utf8"));
      licenses[track] = {
        commercialUseAllowed: Boolean(license.commercialUseAllowed),
      };
    }
  }
  return licenses;
};
```

with:

```ts
type LicenseInfo = { commercialUseAllowed: boolean; attributionRequired: boolean };

/** Each asset lives at <dir>/<name>/ with a sibling license.json (used for both /assets/music and /assets/sfx). */
const readLicensesIn = (dir: string): Record<string, LicenseInfo> => {
  const licenses: Record<string, LicenseInfo> = {};
  if (!fs.existsSync(dir)) return licenses;
  for (const name of fs.readdirSync(dir)) {
    const licensePath = path.join(dir, name, "license.json");
    if (fs.existsSync(licensePath)) {
      const license = JSON.parse(fs.readFileSync(licensePath, "utf8"));
      licenses[name] = {
        commercialUseAllowed: Boolean(license.commercialUseAllowed),
        attributionRequired: Boolean(license.attributionRequired),
      };
    }
  }
  return licenses;
};

const readAttributionsText = (): string => {
  const attributionsPath = path.join(projectRoot, "ATTRIBUTIONS.md");
  return fs.existsSync(attributionsPath) ? fs.readFileSync(attributionsPath, "utf8") : "";
};
```

Update `buildRuleContext`:

```ts
export const buildRuleContext = (slug: string, brand: string): RuleContext => ({
  projectRoot,
  cast: readCast(),
  fps: 30,
  lipsyncDir: path.join(projectRoot, "episodes", slug, "lipsync"),
  captionsDir: path.join(projectRoot, "episodes", slug, "captions"),
  brandLegalDisclaimers: readDisclaimers(brand),
  musicLicenses: readLicensesIn(musicDir()),
  sfxLicenses: readLicensesIn(sfxDir()),
  attributionsText: readAttributionsText(),
});
```

- [ ] **Step 7: Run the full test suite and the existing `validate` command on all demo episodes**

Run: `npm test`
Expected: PASS.

Run: `npm run reel -- validate demo-motion`, `npm run reel -- validate demo-3d`, `npm run reel -- validate demo-ad`, `npm run reel -- validate demo-dialogue`, `npm run reel -- validate how-apis-work`
Expected: all still report `ok` (the `cta-6`/`cta-15` scenes in `demo-ad` must still pass thanks to the `ctaEndCard` exemption from Task 5 — if any of these now fail, stop and investigate before continuing; do not proceed to Task 8 with a broken `validate`).

- [ ] **Step 8: Commit**

```bash
git add scripts/lib/paths.ts scripts/lib/storyboard.ts src/schema/rules.ts src/schema/rules.test.ts
git commit -m "Add captions-exist, sfx-assets-exist, and attribution validation rules"
```

---

## Task 8: `sfx` pipeline command

**Files:**
- Create: `scripts/commands/sfx.ts`
- Create: `ATTRIBUTIONS.md` (seed with a one-line header; the command appends to it)

**Interfaces:**
- Consumes: `searchSound`, `downloadSound`, `FreesoundResult` from Task 3; `checkFreesound` from Task 3; `sfxDir`, `projectRoot` from `scripts/lib/paths.ts`; `readStoryboard`, `writeStoryboard` from `scripts/lib/storyboard.ts`.
- Produces: `sfx(slug: string): Promise<boolean>`.

No unit tests for this command: it's a thin orchestration layer whose real logic (license filtering, duration fitting) is already covered in Tasks 3–4. Verification here is the same manual/integration style the existing `tts.ts`/`lipsync.ts`/`captions.ts` commands use — run it against the real Freesound API and inspect what it downloads.

- [ ] **Step 1: Seed ATTRIBUTIONS.md**

```md
<!-- ATTRIBUTIONS.md -->
# Attributions

CC-BY sound effects and music sourced from Freesound.org. CC0 assets need no credit and are not listed here.
```

- [ ] **Step 2: Implement `scripts/commands/sfx.ts`**

```ts
import fs from "node:fs";
import path from "node:path";
import { episodeSchema } from "../../src/schema";
import { projectRoot, sfxDir } from "../lib/paths";
import { downloadSound, searchSound, type FreesoundResult } from "../lib/freesound";
import { readStoryboard, writeStoryboard } from "../lib/storyboard";
import { checkFreesound } from "../lib/tools";

const slugifyBrief = (brief: string): string =>
  brief
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const writeLicense = (dir: string, result: FreesoundResult): void => {
  fs.writeFileSync(
    path.join(dir, "license.json"),
    JSON.stringify(
      {
        source: "freesound",
        freesoundId: result.id,
        name: result.name,
        author: result.username,
        license: result.license,
        url: `https://freesound.org/s/${result.id}/`,
        commercialUseAllowed: true,
        attributionRequired: result.license === "CC-BY",
      },
      null,
      2,
    ),
  );
};

const appendAttribution = (assetName: string, result: FreesoundResult): void => {
  if (result.license !== "CC-BY") return;
  const line = `- "${assetName}" — "${result.name}" by ${result.username} (Freesound #${result.id}, CC-BY) https://freesound.org/s/${result.id}/\n`;
  fs.appendFileSync(path.join(projectRoot, "ATTRIBUTIONS.md"), line);
};

export const sfx = async (slug: string): Promise<boolean> => {
  const check = checkFreesound();
  if (!check.ok) {
    console.log(`sfx ${slug}: SKIPPED — ${check.message}`);
    return false;
  }

  const parsed = episodeSchema.safeParse(readStoryboard(slug));
  if (!parsed.success) {
    console.log(`sfx ${slug}: FAILED — storyboard does not validate, run \`validate\` first`);
    return false;
  }
  const episode = parsed.data;
  let changed = false;

  for (const scene of episode.scenes) {
    for (const cue of scene.sfx) {
      if (cue.src) continue;

      const assetName = slugifyBrief(cue.brief);
      const assetDir = path.join(sfxDir(), assetName);
      const licensePath = path.join(assetDir, "license.json");

      if (!fs.existsSync(licensePath)) {
        let candidates: FreesoundResult[];
        try {
          candidates = await searchSound(cue.brief, {
            apiKey: process.env.FREESOUND_API_KEY ?? "",
            maxDurationSec: 15,
          });
        } catch (err) {
          console.log(`sfx ${slug}: FAILED searching "${cue.brief}" — ${(err as Error).message}`);
          return false;
        }
        const best = candidates[0];
        if (!best) {
          console.log(`sfx ${slug}: FAILED — no CC0/CC-BY result for "${cue.brief}"`);
          return false;
        }
        const destFile = path.join(assetDir, `${best.id}.mp3`);
        try {
          await downloadSound(best, destFile);
        } catch (err) {
          console.log(`sfx ${slug}: FAILED downloading "${cue.brief}" — ${(err as Error).message}`);
          return false;
        }
        writeLicense(assetDir, best);
        appendAttribution(assetName, best);
      }

      const file = fs.readdirSync(assetDir).find((f) => !f.endsWith(".json"));
      if (!file) {
        console.log(`sfx ${slug}: FAILED — no audio file found in ${assetDir}`);
        return false;
      }
      cue.src = path.join("assets", "sfx", assetName, file).split(path.sep).join("/");
      changed = true;
      console.log(`sfx ${slug}: scene "${scene.id}" -> ${cue.src}`);
    }
  }

  if (changed) writeStoryboard(slug, episode);
  console.log(`sfx ${slug}: done`);
  return true;
};
```

- [ ] **Step 3: Manually verify against the real API**

Add at least one `sfx` cue to `episodes/how-apis-work/storyboard.json` (e.g. a short "notification ping" brief on the `beat-3` scene, `startFrame: 0`), then run:

`npm run reel -- sfx how-apis-work`

Expected: a new folder under `assets/sfx/`, containing a downloaded `.mp3` and a `license.json`; `storyboard.json`'s cue now has a `src`. If the result is CC-BY, confirm a new line appeared in `ATTRIBUTIONS.md`. Listen to the downloaded file to confirm it's a real, usable sound (not silence or an error page saved as audio).

- [ ] **Step 4: Commit**

```bash
git add scripts/commands/sfx.ts ATTRIBUTIONS.md episodes/how-apis-work/storyboard.json assets/sfx
git commit -m "Add scripted SFX sourcing from Freesound"
```

---

## Task 9: `music` pipeline command

**Files:**
- Create: `scripts/commands/music.ts`

**Interfaces:**
- Consumes: `searchSound`, `downloadSound`, `FreesoundResult` from Task 3; `fitToDuration` from Task 4; `checkFreesound`, `checkFfmpeg` from `scripts/lib/tools.ts`; `musicDir`, `projectRoot` from `scripts/lib/paths.ts`.
- Produces: `music(slug: string): Promise<boolean>`.

- [ ] **Step 1: Implement `scripts/commands/music.ts`**

```ts
import fs from "node:fs";
import path from "node:path";
import { episodeSchema } from "../../src/schema";
import { musicDir, projectRoot } from "../lib/paths";
import { downloadSound, searchSound, type FreesoundResult } from "../lib/freesound";
import { fitToDuration } from "../lib/audio";
import { readStoryboard, writeStoryboard } from "../lib/storyboard";
import { checkFfmpeg, checkFreesound } from "../lib/tools";

const slugifyBrief = (brief: string): string =>
  brief
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const writeLicense = (dir: string, result: FreesoundResult): void => {
  fs.writeFileSync(
    path.join(dir, "license.json"),
    JSON.stringify(
      {
        source: "freesound",
        freesoundId: result.id,
        name: result.name,
        author: result.username,
        license: result.license,
        url: `https://freesound.org/s/${result.id}/`,
        commercialUseAllowed: true,
        attributionRequired: result.license === "CC-BY",
      },
      null,
      2,
    ),
  );
};

const appendAttribution = (assetName: string, result: FreesoundResult): void => {
  if (result.license !== "CC-BY") return;
  const line = `- "${assetName}" — "${result.name}" by ${result.username} (Freesound #${result.id}, CC-BY) https://freesound.org/s/${result.id}/\n`;
  fs.appendFileSync(path.join(projectRoot, "ATTRIBUTIONS.md"), line);
};

export const music = async (slug: string): Promise<boolean> => {
  const freesoundCheck = checkFreesound();
  if (!freesoundCheck.ok) {
    console.log(`music ${slug}: SKIPPED — ${freesoundCheck.message}`);
    return false;
  }
  const ffmpegCheck = checkFfmpeg();
  if (!ffmpegCheck.ok) {
    console.log(`music ${slug}: FAILED — ${ffmpegCheck.message}`);
    return false;
  }

  const parsed = episodeSchema.safeParse(readStoryboard(slug));
  if (!parsed.success) {
    console.log(`music ${slug}: FAILED — storyboard does not validate, run \`validate\` first`);
    return false;
  }
  const episode = parsed.data;
  if (!episode.music || episode.music.track) {
    console.log(`music ${slug}: nothing to do`);
    return true;
  }

  const totalFrames = episode.scenes.reduce((sum, s) => sum + (s.durationInFrames ?? 0), 0);
  if (totalFrames === 0) {
    console.log(`music ${slug}: FAILED — scene durations unknown, run \`tts\` first`);
    return false;
  }
  const totalSeconds = totalFrames / 30;

  const assetName = slugifyBrief(episode.music.brief);
  const assetDir = path.join(musicDir(), assetName);
  const licensePath = path.join(assetDir, "license.json");

  if (!fs.existsSync(licensePath)) {
    let candidates: FreesoundResult[];
    try {
      candidates = await searchSound(episode.music.brief, {
        apiKey: process.env.FREESOUND_API_KEY ?? "",
      });
    } catch (err) {
      console.log(`music ${slug}: FAILED searching "${episode.music.brief}" — ${(err as Error).message}`);
      return false;
    }
    const best = candidates[0];
    if (!best) {
      console.log(`music ${slug}: FAILED — no CC0/CC-BY result for "${episode.music.brief}"`);
      return false;
    }

    const rawFile = path.join(assetDir, `${best.id}_raw.mp3`);
    try {
      await downloadSound(best, rawFile);
    } catch (err) {
      console.log(`music ${slug}: FAILED downloading "${episode.music.brief}" — ${(err as Error).message}`);
      return false;
    }
    const fittedFile = path.join(assetDir, `${best.id}.mp3`);
    fitToDuration(rawFile, totalSeconds, fittedFile);
    fs.unlinkSync(rawFile);
    writeLicense(assetDir, best);
    appendAttribution(assetName, best);
  }

  const file = fs.readdirSync(assetDir).find((f) => !f.endsWith(".json"));
  if (!file) {
    console.log(`music ${slug}: FAILED — no audio file found in ${assetDir}`);
    return false;
  }
  episode.music.track = assetName;
  writeStoryboard(slug, episode);
  console.log(`music ${slug}: -> ${assetName}`);
  return true;
};
```

- [ ] **Step 2: Manually verify against the real API**

Set `episodes/how-apis-work/storyboard.json`'s `music` field to `{ "brief": "chill lo-fi beat", "volume": 0.25 }` (no `track`), then run, in order (this command needs scene durations, which only exist after `tts` has run — see Task 2 for getting Kokoro installed first):

`npm run reel -- tts how-apis-work`
`npm run reel -- music how-apis-work`

Expected: a new folder under `assets/music/chill-lo-fi-beat/` with a license.json and an audio file whose duration (check with `ffprobe`) matches the episode's total scene duration within ~1s; `storyboard.json`'s `music.track` is now set.

- [ ] **Step 3: Commit**

```bash
git add scripts/commands/music.ts episodes/how-apis-work/storyboard.json assets/music
git commit -m "Add scripted music sourcing and duration-fitting from Freesound"
```

---

## Task 10: Wire SFX into the render

**Files:**
- Modify: `scripts/lib/renderProps.ts` (add `sfxPathsFor`)
- Modify: `scripts/lib/remotionCli.ts` (wire it into `buildEpisodeProps`)
- Modify: `src/Episode.tsx` (render `SfxCue` per cue)

**Interfaces:**
- Consumes: `SfxCue` component (already exists, `src/components/audio/SfxCue.tsx`, props `{ src: string; startFrame?: number; volume?: number }`).
- Produces: `sfxPathsFor(episode: Episode): Record<string, Array<{ src: string; startFrame: number; volume: number }>>`; `EpisodeProps.sfxPaths` (same type, optional).

This task has no new unit tests — it's component wiring, verified the same way the project already verifies Remotion output: render a still/full render and inspect it (Step 3 below).

- [ ] **Step 1: Add `sfxPathsFor` to `renderProps.ts`**

Add, near `musicPathFor`:

```ts
export type ResolvedSfxCue = { src: string; startFrame: number; volume: number };

export const sfxPathsFor = (episode: Episode): Record<string, ResolvedSfxCue[]> => {
  const out: Record<string, ResolvedSfxCue[]> = {};
  for (const scene of episode.scenes) {
    const cues = scene.sfx
      .filter((cue): cue is typeof cue & { src: string } => Boolean(cue.src))
      .map((cue) => ({
        src: path.join(projectRoot, cue.src),
        startFrame: cue.startFrame,
        volume: cue.volume,
      }));
    if (cues.length) out[scene.id] = cues;
  }
  return out;
};
```

- [ ] **Step 2: Wire it into `remotionCli.ts`**

Update the import line to add `sfxPathsFor`:

```ts
import {
  audioPathsFor,
  backgroundAssetPathsFor,
  characterAssetsFor,
  loadBrand,
  loadCaptionWords,
  loadEpisode,
  musicPathFor,
  resolvedAssetPathsFor,
  sfxPathsFor,
} from "./renderProps";
```

Add `sfxPaths: sfxPathsFor(episode),` to the object returned by `buildEpisodeProps`.

- [ ] **Step 3: Wire it into `Episode.tsx`**

Add an import:

```ts
import { SfxCue } from "./components/audio/SfxCue";
```

Add a prop to `EpisodeProps`:

```ts
  /** Sourced SFX cues per scene, keyed by scene id (filled in by the `sfx` pipeline step). */
  sfxPaths?: Record<string, Array<{ src: string; startFrame: number; volume: number }>>;
```

Add it to the destructured props of `EpisodeComposition`, defaulting to `{}`:

```ts
  sfxPaths = {},
```

Inside the `<Sequence>` block, right after the existing `{audioPaths[scene.id] && <Audio src={audioPaths[scene.id]} />}` line, add:

```tsx
            {(sfxPaths[scene.id] ?? []).map((cue, i) => (
              <SfxCue key={i} src={cue.src} startFrame={cue.startFrame} volume={cue.volume} />
            ))}
```

- [ ] **Step 4: Verify with a real still/render**

Using the `how-apis-work` episode from Task 8 (which now has a sourced sfx cue), run:

`npm run reel -- still how-apis-work 0 9:16`

This won't show audio in a still frame, but confirms nothing crashes. Then run a full render:

`npm run reel -- render how-apis-work`

and play the output MP4, confirming the sourced sound effect is audible at roughly the frame you placed it.

- [ ] **Step 5: Commit**

```bash
git add scripts/lib/renderProps.ts scripts/lib/remotionCli.ts src/Episode.tsx
git commit -m "Wire sourced SFX cues into the Remotion render"
```

---

## Task 11: Wire `sfx`/`music` into `all`, and update tool checks

**Files:**
- Modify: `scripts/commands/all.ts`

**Interfaces:**
- Consumes: `sfx` from Task 8, `music` from Task 9, `checkFreesound` from Task 3.
- Produces: `all(slug)` now runs steps in order `tts → captions → lipsync → sfx → music → manim → render`.

- [ ] **Step 1: Update `all.ts`**

```ts
import { captions } from "./captions";
import { lipsync } from "./lipsync";
import { manim } from "./manim";
import { music } from "./music";
import { render } from "./render";
import { sfx } from "./sfx";
import { tts } from "./tts";
import { validate } from "./validate";
import {
  checkCaptionsTool,
  checkFreesound,
  checkManim,
  checkRhubarb,
  checkTts,
} from "../lib/tools";

type OptionalStep = {
  name: string;
  check: () => { ok: boolean; message: string };
  run: () => Promise<boolean> | boolean;
};

export const all = async (slug: string): Promise<boolean> => {
  if (!validate(slug)) {
    console.log(`all ${slug}: FAILED at validate`);
    return false;
  }

  const optionalSteps: OptionalStep[] = [
    { name: "tts", check: checkTts, run: () => tts(slug) },
    { name: "captions", check: checkCaptionsTool, run: () => captions(slug) },
    { name: "lipsync", check: checkRhubarb, run: () => lipsync(slug) },
    { name: "sfx", check: checkFreesound, run: () => sfx(slug) },
    { name: "music", check: checkFreesound, run: () => music(slug) },
    { name: "manim", check: checkManim, run: () => manim(slug) },
  ];

  for (const step of optionalSteps) {
    const check = step.check();
    if (!check.ok) {
      console.log(`all ${slug}: ${step.name} skipped — ${check.message}`);
      continue;
    }
    if (!(await step.run())) {
      console.log(`all ${slug}: FAILED at ${step.name}`);
      return false;
    }
  }

  if (!(await render(slug))) {
    console.log(`all ${slug}: FAILED at render`);
    return false;
  }

  console.log(`all ${slug}: done`);
  return true;
};
```

(Reordered `lipsync` and `captions` to put `captions` before `lipsync`, matching the spec's intended order; added `sfx` and `music` between `lipsync` and `manim`.)

- [ ] **Step 2: Verify**

Run: `npm test` (nothing should break — `all.ts` has no existing tests, this is a manual check)
Run: `npm run reel -- all demo-motion` (the simplest existing demo — narration-only, no sfx/music/characters)
Expected: every step either runs successfully or is cleanly skipped with a clear message; final render has audible narration and burned-in captions.

- [ ] **Step 3: Commit**

```bash
git add scripts/commands/all.ts
git commit -m "Wire sfx/music into the all pipeline, reorder captions before lipsync"
```

---

## Task 12: Real Kokoro voice ids for nova and chip

**Files:**
- Modify: `cast/cast.json`

**Interfaces:**
- Produces: `cast/cast.json`'s `nova.voice` and `chip.voice` fields contain real Kokoro voice ids instead of the placeholder strings.

- [ ] **Step 1: List available Kokoro voices**

Run: `npx tsx -e "import {Kokoro} from 'kokoro-onnx'" ` won't list voices directly from Node; instead run in Python:

`python -c "from kokoro_onnx import Kokoro; k = Kokoro('assets/tts/kokoro-v1.0.onnx', 'assets/tts/voices-v1.0.bin'); print(sorted(k.get_voices()))"`

Expected: a list of voice ids (Kokoro's stock set includes ids like `af_heart`, `af_bella`, `am_adam`, `am_puck`, etc. — the exact available set depends on the downloaded `voices-v1.0.bin`; use whatever this command actually prints, not an assumed list).

- [ ] **Step 2: Pick voices matching the two personalities**

From the printed list, pick one `a*` (American English) male-leaning id for chip ("curious, over-excited sidekick") and one for nova ("blunt, sarcastic tech expert") — listen to a short sample of each candidate first:

`python -c "from kokoro_onnx import Kokoro; import soundfile as sf; k = Kokoro('assets/tts/kokoro-v1.0.onnx', 'assets/tts/voices-v1.0.bin'); s, sr = k.create('Testing one two three.', voice='<candidate_id>', speed=1.0); sf.write('out/voice_test.wav', s, sr)"`

(repeat with different `<candidate_id>` values, listening to `out/voice_test.wav` each time)

- [ ] **Step 3: Update cast.json**

In `cast/cast.json`, replace the placeholder voice strings with the two chosen real ids, e.g.:

```json
{
  "nova": {
    "voice": "<chosen_id_for_nova>",
    "personality": "blunt, sarcastic tech expert who hates buzzwords",
    "speakingStyle": "Short, clipped sentences. Deadpan. Undercuts hype with a dry one-liner, then gives the real answer."
  },
  "chip": {
    "voice": "<chosen_id_for_chip>",
    "personality": "curious, over-excited sidekick who asks the questions the viewer is thinking",
    "speakingStyle": "Fast, breathless, lots of questions and interruptions. Reacts big to numbers."
  }
}
```

(Replace `<chosen_id_for_nova>`/`<chosen_id_for_chip>` with the actual ids chosen in Step 2 — do not leave these placeholders in the committed file.)

- [ ] **Step 4: Verify with a real dialogue episode**

Run: `npm run reel -- tts demo-dialogue`
Expected: produces real, audibly-different narration for nova and chip (the demo has dialogue lines for both — see `episodes/demo-dialogue/storyboard.json`).

- [ ] **Step 5: Commit**

```bash
git add cast/cast.json
git commit -m "Set real Kokoro voice ids for nova and chip"
```

---

## Task 13: End-to-end verification and docs

**Files:**
- Modify: `README.md`
- Modify: `CLAUDE.md`
- Modify: `.claude/commands/sfx.md`, `.claude/commands/music.md`

**Interfaces:** none new — this task is verification and documentation only.

- [ ] **Step 1: Full pipeline run on the simplest case**

Run: `npm run reel -- all demo-motion`
Expected: succeeds end to end; final MP4 has real narration audio, burned-in word-synced captions, correct resolution/fps/duration (already checked by `render.ts`'s `verify`).

- [ ] **Step 2: Full pipeline run on the richest existing case**

Run: `npm run reel -- all how-apis-work`
Expected: succeeds end to end; this episode now exercises narration, captions, the sfx cue and music track added in Tasks 8–9, and lipsync (it has on-screen characters per its storyboard). Listen to the full output: confirm the sfx cue fires near the intended moment, confirm the music is audible but visibly/audibly ducked under narration, confirm no clipping.

- [ ] **Step 3: Re-run `validate` on every episode**

Run: `npm run reel -- validate demo-motion`, `demo-3d`, `demo-ad`, `demo-dialogue`, `how-apis-work`
Expected: all `ok`, including the new captions/sfx/attribution checks from Task 7.

- [ ] **Step 4: Update README.md**

Flip the prerequisite table: Kokoro/faster-whisper/Rhubarb rows to ✅ (installed, with Rhubarb noted as project-local at `tools/rhubarb/`), add a `Freesound API` row (✅ if `.env` has the key, otherwise note the free-signup step from Task 3). Blender and Manim remain ❌ — out of scope for this plan.

- [ ] **Step 5: Update CLAUDE.md's Tooling section**

In the `## Tooling` section, update the "Voice/sound" bullet to document that `sfx`/`music` are now scripted (Freesound, CC0/CC-BY only) and run automatically inside `all`; the ElevenLabs-MCP-based `/sfx` and `/music` slash commands remain available as a manual alternative if ElevenLabs MCP is ever connected, but are not the default path.

- [ ] **Step 6: Annotate the manual slash commands**

In `.claude/commands/sfx.md` and `.claude/commands/music.md`, add a line near the top: "As of the audio pipeline upgrade, `npm run reel -- sfx <slug>` / `npm run reel -- music <slug>` source free CC0/CC-BY audio from Freesound automatically and run inside `all`. Use this command only if you specifically want an ElevenLabs-generated asset instead."

- [ ] **Step 7: Final commit**

```bash
git add README.md CLAUDE.md .claude/commands/sfx.md .claude/commands/music.md
git commit -m "Document the audio pipeline upgrade: installed tools, Freesound sourcing, all ordering"
```

---

## Self-Review Notes

- **Spec coverage:** Part 1 (tool bring-up) → Task 2, 12. Part 2 (schema/sourcing/Freesound client/loudness) → Tasks 3, 4, 5, 6, 8, 9 (loudness normalization dropped per the planning-time correction, documented in the spec and in Global Constraints above). Part 3 (wiring/rules) → Tasks 7, 10, 11. Testing/verification plan → Task 1 (test runner) plus manual verification steps folded into Tasks 8, 9, 10, 11, 13.
- **Placeholder scan:** the only bracketed placeholders left (`<chosen_id_for_nova>` etc. in Task 12, `<candidate_id>` in Task 12 Step 2) are genuinely data the implementer must discover by running a command — not unresolved design decisions — and Task 12 says explicitly not to leave them in the committed file.
- **Type consistency:** `SceneSfxCue`/`EpisodeMusic` field names (`brief`, `startFrame`, `volume`, `src`, `track`) are used identically across Tasks 5, 6, 7, 8, 9, 10. `LicenseInfo`'s two fields (`commercialUseAllowed`, `attributionRequired`) match across Task 7's `rules.ts` and Tasks 8–9's `license.json` writers. `FreesoundResult`'s fields match between Task 3's definition and Tasks 8–9's usage.
