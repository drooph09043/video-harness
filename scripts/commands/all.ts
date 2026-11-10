import { captions } from "./captions";
import { lipsync } from "./lipsync";
import { manim } from "./manim";
import { render } from "./render";
import { tts } from "./tts";
import { validate } from "./validate";
import {
  checkCaptionsTool,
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
    { name: "lipsync", check: checkRhubarb, run: () => lipsync(slug) },
    { name: "captions", check: checkCaptionsTool, run: () => captions(slug) },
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
