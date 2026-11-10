import fs from "node:fs";
import path from "node:path";
import { episodeDir, scriptPath } from "../lib/paths";

export const newEpisode = (
  slug: string,
  opts: { ad: boolean; brand: string },
): boolean => {
  const dir = episodeDir(slug);
  if (fs.existsSync(dir)) {
    console.log(`new ${slug}: FAILED — episode already exists`);
    return false;
  }

  fs.mkdirSync(dir, { recursive: true });
  for (const sub of ["audio", "lipsync", "captions", "assets", "out"]) {
    fs.mkdirSync(path.join(dir, sub), { recursive: true });
  }

  const episode: Record<string, unknown> = {
    slug,
    title: "TODO title",
    kind: opts.ad ? "ad" : "content",
    brand: opts.brand,
    format: opts.ad ? "product-ad" : "faceless-motion",
    aspectRatios: ["9:16"],
    captions: true,
    cast: [],
    scenes: opts.ad
      ? [
          {
            id: "body",
            narration: "TODO: body beat.",
            visual: { mode: "text" },
            cuts: [6, 15, 30],
          },
          {
            id: "cta",
            narration: "TODO: call to action.",
            visual: { mode: "text" },
            cuts: [6, 15, 30],
            ctaEndCard: true,
          },
        ]
      : [
          {
            id: "hook",
            narration: "TODO: write a hook that lands in the first 2 seconds.",
            visual: { mode: "motion", template: "kinetic-title" },
          },
          {
            id: "beat-1",
            narration: "TODO: first beat.",
            visual: { mode: "text" },
          },
          {
            id: "takeaway",
            narration: "TODO: takeaway + CTA.",
            visual: { mode: "text" },
          },
        ],
  };

  if (opts.ad) {
    episode.ad = {
      product: "TODO product",
      audience: "TODO audience",
      keyMessage: "TODO key message",
      ctaText: "TODO CTA",
      cutLengths: [6, 15, 30],
      hookVariants: [
        {
          id: "hook-a",
          narration: "TODO: hook variant A.",
          visual: { mode: "motion", template: "kinetic-title" },
        },
        {
          id: "hook-b",
          narration: "TODO: hook variant B.",
          visual: { mode: "motion", template: "kinetic-title" },
        },
      ],
      disclaimers: [],
      claims: [],
    };
  }

  fs.writeFileSync(
    path.join(dir, "storyboard.json"),
    `${JSON.stringify(episode, null, 2)}\n`,
  );
  fs.writeFileSync(
    scriptPath(slug),
    `# ${slug}\n\nTODO: write the script here.\n`,
  );
  console.log(
    `new ${slug}: created episodes/${slug}/ (${opts.ad ? "ad" : "content"})`,
  );
  return true;
};
