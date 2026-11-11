import fs from "node:fs";
import path from "node:path";
import { previewDir } from "../lib/paths";
import {
  buildEpisodeProps,
  remotionStill,
  writePropsFile,
} from "../lib/remotionCli";

/** A frame into the hook, late enough to clear the entrance animation. */
const COVER_FRAME = 15;

export const thumb = async (slug: string): Promise<boolean> => {
  const baseProps = await buildEpisodeProps(slug, "9:16");
  let ok = true;
  fs.mkdirSync(previewDir(slug), { recursive: true });

  for (const ratio of baseProps.episode.aspectRatios) {
    const props = await buildEpisodeProps(slug, ratio);
    const propsFile = writePropsFile(slug, `thumb-${ratio}`, props);
    const outFile = path.join(
      previewDir(slug),
      `${slug}_${ratio.replace(":", "x")}_thumb.png`,
    );

    const result = remotionStill(outFile, COVER_FRAME, propsFile);
    if (!result.ok) {
      console.log(`thumb ${slug}: FAILED on ${ratio} — ${result.stderr}`);
      ok = false;
      continue;
    }
    console.log(`thumb ${slug}: ${path.basename(outFile)} (${result.ms}ms)`);
  }

  return ok;
};
