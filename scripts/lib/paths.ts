import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const projectRoot = path.resolve(__dirname, "..", "..");

export const episodeDir = (slug: string) =>
  path.join(projectRoot, "episodes", slug);
export const storyboardPath = (slug: string) =>
  path.join(episodeDir(slug), "storyboard.json");
export const scriptPath = (slug: string) =>
  path.join(episodeDir(slug), "script.md");
export const audioDir = (slug: string) => path.join(episodeDir(slug), "audio");
export const lipsyncDir = (slug: string) =>
  path.join(episodeDir(slug), "lipsync");
export const captionsDir = (slug: string) =>
  path.join(episodeDir(slug), "captions");
export const assetsDir = (slug: string) =>
  path.join(episodeDir(slug), "assets");
export const outDir = (slug: string) => path.join(episodeDir(slug), "out");
/** Final deliverable renders only — what `render` produces. */
export const finalDir = (slug: string) => path.join(outDir(slug), "final");
/** Preview stills and cover thumbnails — not the deliverable, but not scratch either. */
export const previewDir = (slug: string) => path.join(outDir(slug), "preview");
/** Scratch: the `--props` JSON files Remotion's CLI needs on disk to render. Not a deliverable. */
export const workDir = (slug: string) => path.join(outDir(slug), ".work");

export const brandDir = (brand: string) =>
  path.join(projectRoot, "brands", brand);
export const characterDir = (name: string) =>
  path.join(projectRoot, "characters", name);
export const manimOutDir = (slug: string) =>
  path.join(projectRoot, "manim", slug);
export const castJsonPath = () => path.join(projectRoot, "cast", "cast.json");
export const musicDir = () => path.join(projectRoot, "assets", "music");
export const sfxDir = () => path.join(projectRoot, "assets", "sfx");
