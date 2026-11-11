import fs from "node:fs";
import path from "node:path";
import { projectRoot } from "./paths";

/**
 * Remotion's <Img> loads from the public dir via staticFile(); it can't load an arbitrary
 * absolute filesystem path (Chromium blocks cross-origin file:// access during rendering).
 * characters/, assets/, brands/, and episodes/ (for per-episode registered assets, e.g.
 * generated environment plates — see /gemini-asset) live at the project root per CLAUDE.md's
 * layout, not under public/, so this links them in. A junction (not a copy) keeps Remotion's
 * "copy public dir" render step cheap — copying the real directories, not all of node_modules.
 */
const LINKS = ["characters", "assets", "brands", "episodes"] as const;

export const ensurePublicLinks = (): void => {
  const publicDir = path.join(projectRoot, "public");
  fs.mkdirSync(publicDir, { recursive: true });
  for (const name of LINKS) {
    const target = path.join(projectRoot, name);
    const link = path.join(publicDir, name);
    if (!fs.existsSync(target)) continue;
    if (fs.existsSync(link)) {
      if (fs.lstatSync(link).isSymbolicLink()) continue;
      throw new Error(
        `public/${name} already exists and isn't a junction — remove it manually`,
      );
    }
    fs.symlinkSync(target, link, "junction");
  }
};
