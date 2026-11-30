import fs from "node:fs";
import path from "node:path";
import { selectScenes } from "../../src/Episode";
import { finalDir } from "../lib/paths";
import { checkScorer, qcDir, runQc, sceneWindows } from "../lib/qc";
import { loadEpisode } from "../lib/renderProps";
import { checkFfmpeg } from "../lib/tools";

const FPS = 30;
const DEFAULT_SCENE_FRAMES = 90;

/**
 * Scores the renders already sitting in `episodes/<slug>/out/final` — the same scoring, lint and
 * contact sheets `render` runs, without re-rendering.
 *
 * Exists because scoring an MP4 costs a few seconds and rendering one costs 40-90s. It is what
 * you run to re-check a render made before the gate existed, to regenerate a contact sheet for
 * `reel-reviewer`, or to see whether a lint error is reproducible.
 */
export const qc = (slug: string, options: { warnOnly?: boolean } = {}): boolean => {
  const ffmpeg = checkFfmpeg();
  if (!ffmpeg.ok) {
    console.log(`qc ${slug}: FAILED — ${ffmpeg.message}`);
    return false;
  }
  const scorer = checkScorer();
  if (!scorer.ok) {
    console.log(`qc ${slug}: FAILED — ${scorer.message}`);
    return false;
  }

  const dir = finalDir(slug);
  if (!fs.existsSync(dir)) {
    console.log(`qc ${slug}: no renders at ${dir} — run \`npm run reel -- render ${slug}\` first`);
    return false;
  }
  const videos = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".mp4"))
    .map((f) => path.join(dir, f));
  if (!videos.length) {
    console.log(`qc ${slug}: no .mp4 files in ${dir}`);
    return false;
  }

  const episode = loadEpisode(slug);

  const outcome = runQc(
    slug,
    videos.map((video) => {
      // Recover the target from the filename `<slug>_<ratio>_<label>.mp4`, where label is
      // "fulls_1" for a content reel or "<cutLength>s_<variant+1>" for an ad cut.
      const label = path.basename(video, ".mp4").split("_").slice(2).join("_");
      const match = label.match(/^(\d+)s_(\d+)$/);
      const cutLength = match ? Number(match[1]) : undefined;
      const variant = match ? Number(match[2]) - 1 : undefined;
      const scenes = selectScenes(
        episode,
        cutLength as Parameters<typeof selectScenes>[1],
        variant,
      );
      return {
        video,
        scenes: sceneWindows(scenes, FPS, DEFAULT_SCENE_FRAMES),
        enforce: cutLength === undefined,
      };
    }),
  );

  if (!outcome.ok || !outcome.outcome) {
    console.log(`qc ${slug}: FAILED — ${outcome.error}`);
    return false;
  }

  for (const entry of outcome.outcome.entries) {
    const name = path.basename(entry.video);
    for (const finding of entry.lint.findings) {
      const tag = finding.severity === "error" ? "FAIL" : "warn";
      console.log(`qc ${slug}: ${tag} ${name} — ${finding.metric}: ${finding.message}`);
    }
  }
  console.log(
    `qc ${slug}: ${outcome.outcome.errorCount} error(s), ${outcome.outcome.warningCount} warning(s)` +
      ` — report ${path.relative(process.cwd(), outcome.outcome.reportPath)},` +
      ` sheets in ${path.relative(process.cwd(), qcDir(slug))}`,
  );

  return options.warnOnly ? true : outcome.outcome.errorCount === 0;
};
