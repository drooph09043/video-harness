import { validateStoryboard } from "../lib/storyboard";

export const validate = (slug: string): boolean => {
  const result = validateStoryboard(slug);
  const status = result.success ? "ok" : "FAILED";
  const warnNote = result.warnings.length
    ? ` (${result.warnings.length} warning(s))`
    : "";
  console.log(`validate ${slug}: ${status}${warnNote}`);
  for (const warning of result.warnings) console.log(`  warn: ${warning}`);
  for (const error of result.errors) console.log(`  error: ${error}`);
  return result.success;
};
