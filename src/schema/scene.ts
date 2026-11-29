import { z } from "zod";
import { visualSchema } from "./visual";
import { sceneBeatSchema } from "./beats";

export const transitionSchema = z.enum([
  "cut",
  "fade",
  "wipe",
  "slide",
  "zoom",
  "whip",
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

export const sceneSfxCueSchema = z.object({
  /** Author-written search phrase, e.g. "kitchen sizzle" — resolved to a real file by the `sfx` pipeline step. */
  brief: z.string(),
  /** Frame within the scene (not the episode) at which the effect fires. */
  startFrame: z.number().int().nonnegative(),
  volume: z.number().min(0).max(1).default(1),
  /** Filled in by `scripts/commands/sfx.ts`; absent means not yet sourced. */
  src: z.string().optional(),
  /** Set by `scripts/commands/beats.ts` to "<beatIndex>"; absent means hand-authored. */
  fromBeat: z.string().optional(),
});
export type SceneSfxCue = z.infer<typeof sceneSfxCueSchema>;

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
    sfx: z.array(sceneSfxCueSchema).default([]),
    beats: z.array(sceneBeatSchema).default([]),
  })
  .superRefine((scene, ctx) => {
    if (!scene.narration && !scene.lines?.length && !scene.ctaEndCard) {
      ctx.addIssue({
        code: "custom",
        message:
          "scene needs narration or dialogue lines (onScreenText alone isn't enough, unless the scene is a ctaEndCard)",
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
