import { episodeSchema, type Episode } from "./episode";
import {
  validateEpisodeRules,
  type RuleContext,
  type ValidationResult,
} from "./rules";

export * from "./visual";
export * from "./camera";
export * from "./beats";
export * from "./scene";
export * from "./cast";
export * from "./episode";
export * from "./rules";

export type EpisodeValidation = ValidationResult & {
  success: boolean;
  episode?: Episode;
};

/** Structural (zod) validation plus the cross-cutting rules from CLAUDE.md/section 5, in one call. */
export const validateEpisode = (
  raw: unknown,
  ctx: RuleContext,
): EpisodeValidation => {
  const parsed = episodeSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      errors: parsed.error.issues.map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`,
      ),
      warnings: [],
    };
  }

  const { errors, warnings } = validateEpisodeRules(parsed.data, ctx);
  return {
    success: errors.length === 0,
    episode: parsed.data,
    errors,
    warnings,
  };
};
