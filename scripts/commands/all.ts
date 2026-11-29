import { beats } from "./beats";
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
    { name: "beats", check: () => ({ ok: true, message: "" }), run: () => beats(slug) },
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

  if (!validate(slug)) {
    console.log(`all ${slug}: FAILED at post-pipeline validate`);
    return false;
  }

  if (!(await render(slug))) {
    console.log(`all ${slug}: FAILED at render`);
    return false;
  }

  console.log(`all ${slug}: done`);
  return true;
};
