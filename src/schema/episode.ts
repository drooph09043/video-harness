import { z } from "zod";
import { sceneSchema, cutLengthSchema } from "./scene";

export const aspectRatioSchema = z.enum(["9:16", "4:5", "1:1", "16:9"]);
export type AspectRatio = z.infer<typeof aspectRatioSchema>;

export const episodeFormatSchema = z.enum([
  "character-explainer",
  "dialogue-explainer",
  "faceless-motion",
  "3d-showcase",
  "data-story",
  "story",
  "product-ad",
  "mixed",
]);
export type EpisodeFormat = z.infer<typeof episodeFormatSchema>;

export const claimSchema = z.object({
  text: z.string(),
  proofNote: z.string(),
});
export type Claim = z.infer<typeof claimSchema>;

export const clientSchema = z.object({
  name: z.string(),
  headcount: z.number().int().nonnegative(),
});
export type Client = z.infer<typeof clientSchema>;

export const adSchema = z.object({
  product: z.string(),
  audience: z.string(),
  keyMessage: z.string(),
  offer: z.string().optional(),
  ctaText: z.string(),
  url: z.string().optional(),
  cutLengths: z.array(cutLengthSchema).min(1),
  // 2-4 alternative opening scenes for A/B testing.
  hookVariants: z.array(sceneSchema).min(2).max(4),
  disclaimers: z.array(z.string()).default([]),
  claims: z.array(claimSchema).default([]),
  client: clientSchema.optional(),
});
export type Ad = z.infer<typeof adSchema>;

export const episodeMusicSchema = z.object({
  /** Author-written mood/style phrase, e.g. "upbeat lo-fi" — resolved to a real track by the `music` pipeline step. */
  brief: z.string(),
  volume: z.number().min(0).max(1).default(0.3),
  /** Filled in by `scripts/commands/music.ts`; absent means not yet sourced. */
  track: z.string().optional(),
});
export type EpisodeMusic = z.infer<typeof episodeMusicSchema>;

export const episodeSchema = z
  .object({
    slug: z
      .string()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug must be kebab-case"),
    title: z.string(),
    kind: z.enum(["content", "ad"]),
    brand: z.string().default("default"),
    format: episodeFormatSchema,
    aspectRatios: z.array(aspectRatioSchema).default(["9:16"]),
    captions: z.boolean().default(true),
    music: episodeMusicSchema.optional(),
    cast: z.array(z.string()).default([]),
    scenes: z.array(sceneSchema).min(1),
    ad: adSchema.optional(),
  })
  .superRefine((episode, ctx) => {
    if (episode.kind === "ad" && !episode.ad) {
      ctx.addIssue({
        code: "custom",
        message: "ad episodes require an `ad` block",
        path: ["ad"],
      });
    }
    if (episode.kind === "content" && episode.ad) {
      ctx.addIssue({
        code: "custom",
        message: '`ad` block only allowed when kind is "ad"',
        path: ["ad"],
      });
    }
    const ids = new Set<string>();
    episode.scenes.forEach((scene, i) => {
      if (ids.has(scene.id)) {
        ctx.addIssue({
          code: "custom",
          message: `duplicate scene id "${scene.id}"`,
          path: ["scenes", i, "id"],
        });
      }
      ids.add(scene.id);
    });
  });
export type Episode = z.infer<typeof episodeSchema>;
