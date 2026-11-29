import { z } from "zod";

export const visualModeSchema = z.enum([
  "character",
  "dialogue",
  "motion",
  "chart",
  "3d",
  "diagram",
  "product",
  "broll",
  "text",
]);
export type VisualMode = z.infer<typeof visualModeSchema>;

// Optional illustrated environment plate behind the subject — see the `visual-world` skill
// and `/gemini-asset` command. A generated image or short looping clip, never required:
// omit it and the scene falls back to a flat brand-color background like before.
const generatedBackground = {
  backgroundAssetPath: z.string().optional(),
  backgroundTreatment: z.enum(["still", "ken-burns", "loop"]).default("still"),
  /** "auto" renders the procedural depth/parallax field behind this scene's content (see
   *  src/components/motion/ParallaxField.tsx); "off" leaves far/mid empty. */
  depthField: z.enum(["auto", "off"]).default("auto"),
};

const characterVisual = z.object({
  mode: z.literal("character"),
  framing: z.enum(["full", "medium", "closeup"]).default("medium"),
  ...generatedBackground,
});

const dialogueVisual = z.object({
  mode: z.literal("dialogue"),
  shot: z.enum(["two-shot", "reverse-shot", "reaction"]).default("two-shot"),
  ...generatedBackground,
});

const motionVisual = z.object({
  mode: z.literal("motion"),
  template: z.enum([
    "kinetic-title",
    "title-card",
    "lower-third",
    "icon-stack",
  ]),
  ...generatedBackground,
});

const chartVisual = z.object({
  mode: z.literal("chart"),
  chartType: z.enum(["bar", "line", "counter"]),
  data: z.array(z.object({ label: z.string(), value: z.number() })).optional(),
  csvPath: z.string().optional(),
  annotations: z.array(z.string()).default([]),
  depthField: z.enum(["auto", "off"]).default("auto"),
});

const threeDVisual = z.object({
  mode: z.literal("3d"),
  source: z.enum(["live", "prerendered"]),
  assetPath: z.string().optional(),
  cameraPreset: z.enum(["orbit", "dolly", "push-in"]).default("orbit"),
  lightingPreset: z.string().default("studio"),
});

const diagramVisual = z.object({
  mode: z.literal("diagram"),
  manimScript: z.string(),
});

const productVisual = z.object({
  mode: z.literal("product"),
  assetPath: z.string(),
  shotType: z.enum(["hero", "turntable", "feature-callout"]).default("hero"),
});

const brollVisual = z.object({
  mode: z.literal("broll"),
  assetPath: z.string(),
  treatment: z.enum(["cut", "ken-burns"]).default("cut"),
});

const textVisual = z.object({
  mode: z.literal("text"),
  background: z.enum(["solid", "gradient", "image"]).default("solid"),
  backgroundAssetPath: z.string().optional(),
  depthField: z.enum(["auto", "off"]).default("auto"),
});

export const visualSchema = z.discriminatedUnion("mode", [
  characterVisual,
  dialogueVisual,
  motionVisual,
  chartVisual,
  threeDVisual,
  diagramVisual,
  productVisual,
  brollVisual,
  textVisual,
]);
export type Visual = z.infer<typeof visualSchema>;
