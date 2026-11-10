import { z } from "zod";
import { visualSchema } from "./visual";

export const transitionSchema = z.enum([
  "cut",
  "fade",
  "wipe",
  "slide",
  "zoom",
]);
export type Transition = z.infer<typeof transitionSchema>;

export const cutLengthSchema = z.union([
  z.literal(6),
  z.literal(15),
  z.literal(30),
]);
export type CutLength = z.infer<typeof cutLengthSchema>;

export const dialogueLineSchema = z.object({
  speaker: z.string(),
  text: z.string(),
  expression: z.string().optional(),
});
export type DialogueLine = z.infer<typeof dialogueLineSchema>;

export const sceneCharacterSchema = z.object({
  name: z.string(),
  onScreen: z.boolean().default(true),
  pose: z.string().optional(),
  expression: z.string().optional(),
  position: z.enum(["left", "center", "right"]).default("center"),
});
export type SceneCharacter = z.infer<typeof sceneCharacterSchema>;

export const sceneSchema = z
  .object({
    id: z.string(),
    // Filled in by the `tts` pipeline step once narration/lines are synthesized.
    durationInFrames: z.number().int().positive().optional(),
    narration: z.string().optional(),
    lines: z.array(dialogueLineSchema).optional(),
    onScreenText: z.string().optional(),
    visual: visualSchema,
    characters: z.array(sceneCharacterSchema).default([]),
    transitionIn: transitionSchema.default("cut"),
    transitionOut: transitionSchema.default("cut"),
    cuts: z.array(cutLengthSchema).optional(),
    ctaEndCard: z.boolean().default(false),
  })
  .superRefine((scene, ctx) => {
    if (!scene.narration && !scene.lines?.length && !scene.onScreenText) {
      ctx.addIssue({
        code: "custom",
        message: "scene needs narration, dialogue lines, or onScreenText",
        path: ["narration"],
      });
    }
    if (
      scene.visual.mode === "chart" &&
      !scene.visual.data &&
      !scene.visual.csvPath
    ) {
      ctx.addIssue({
        code: "custom",
        message: "chart scenes need inline `data` or a `csvPath`",
        path: ["visual", "data"],
      });
    }
  });
export type Scene = z.infer<typeof sceneSchema>;
