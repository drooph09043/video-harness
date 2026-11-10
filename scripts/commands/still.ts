import path from "node:path";
import type { AspectRatioId } from "../../src/formats";
import { outDir } from "../lib/paths";
import {
  buildEpisodeProps,
  remotionStill,
  writePropsFile,
} from "../lib/remotionCli";

export const still = async (
  slug: string,
  frame: number,
  ratio: AspectRatioId = "9:16",
): Promise<boolean> => {
  const props = await buildEpisodeProps(slug, ratio);
  const propsFile = writePropsFile(slug, `still-${ratio}-${frame}`, props);
  const outFile = path.join(
    outDir(slug),
    `${slug}_${ratio.replace(":", "x")}_frame${frame}.png`,
  );

  const result = remotionStill(outFile, frame, propsFile);
  if (!result.ok) {
    console.log(`still ${slug}: FAILED — ${result.stderr}`);
    return false;
  }
  console.log(`still ${slug}: ${path.basename(outFile)} (${result.ms}ms)`);
  return true;
};
