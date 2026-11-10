import fs from "node:fs";
import path from "node:path";
import {
  castSchema,
  episodeSchema,
  validateEpisodeRules,
  type Episode,
  type RuleContext,
} from "../../src/schema";
import {
  brandDir,
  castJsonPath,
  musicDir,
  projectRoot,
  storyboardPath,
} from "./paths";

export const readStoryboard = (slug: string): unknown =>
  JSON.parse(fs.readFileSync(storyboardPath(slug), "utf8"));

export const writeStoryboard = (slug: string, episode: unknown): void => {
  fs.writeFileSync(
    storyboardPath(slug),
    `${JSON.stringify(episode, null, 2)}\n`,
  );
};

export const readCast = () => {
  const raw = JSON.parse(fs.readFileSync(castJsonPath(), "utf8"));
  return castSchema.parse(raw);
};

/** Required disclaimers are the `-` bullets under legal.md's "## Required disclaimers" heading only. */
const readDisclaimers = (brand: string): string[] => {
  const legalPath = path.join(brandDir(brand), "legal.md");
  if (!fs.existsSync(legalPath)) return [];
  const lines = fs.readFileSync(legalPath, "utf8").split("\n");
  const start = lines.findIndex((line) =>
    /^##\s*Required disclaimers/i.test(line.trim()),
  );
  if (start === -1) return [];
  const section = lines.slice(start + 1);
  const end = section.findIndex((line) => line.trim().startsWith("##"));
  return section
    .slice(0, end === -1 ? undefined : end)
    .filter((line) => line.trim().startsWith("-"))
    .map((line) => line.trim().replace(/^-\s*/, ""));
};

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

export const buildRuleContext = (slug: string, brand: string): RuleContext => ({
  projectRoot,
  cast: readCast(),
  fps: 30,
  lipsyncDir: path.join(projectRoot, "episodes", slug, "lipsync"),
  brandLegalDisclaimers: readDisclaimers(brand),
  musicLicenses: readMusicLicenses(),
});

export type ValidateResult = {
  success: boolean;
  errors: string[];
  warnings: string[];
  episode?: Episode;
};

export const validateStoryboard = (slug: string): ValidateResult => {
  const parsed = episodeSchema.safeParse(readStoryboard(slug));
  if (!parsed.success) {
    return {
      success: false,
      errors: parsed.error.issues.map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`,
      ),
      warnings: [],
    };
  }
  const ctx = buildRuleContext(slug, parsed.data.brand);
  const { errors, warnings } = validateEpisodeRules(parsed.data, ctx);
  return {
    success: errors.length === 0,
    errors,
    warnings,
    episode: parsed.data,
  };
};
