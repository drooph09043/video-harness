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

export const brandDir = (brand: string) =>
  path.join(projectRoot, "brands", brand);
export const characterDir = (name: string) =>
  path.join(projectRoot, "characters", name);
export const manimOutDir = (slug: string) =>
  path.join(projectRoot, "manim", slug);
export const castJsonPath = () => path.join(projectRoot, "cast", "cast.json");
export const musicDir = () => path.join(projectRoot, "assets", "music");
