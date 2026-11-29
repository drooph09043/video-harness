try {
  process.loadEnvFile();
} catch {
  // .env is optional — missing file is fine, just means no API keys are set.
}

import { all } from "./commands/all";
import { asset } from "./commands/asset";
import { beats } from "./commands/beats";
import { brandNew } from "./commands/brand";
import { captions } from "./commands/captions";
import { characterNew } from "./commands/character";
import { lipsync } from "./commands/lipsync";
import { manim } from "./commands/manim";
import { music } from "./commands/music";
import { newEpisode } from "./commands/new";
import { render } from "./commands/render";
import { sfx } from "./commands/sfx";
import { still } from "./commands/still";
import { thumb } from "./commands/thumb";
import { tts } from "./commands/tts";
import { validate } from "./commands/validate";
import type { AspectRatioId } from "../src/formats";

const USAGE = `Usage: npm run reel -- <subcommand> [args]

  new <slug> [--ad] [--brand <name>]   create an episode from a storyboard template
  validate <slug>                      run the schema + section-5 rules
  tts <slug>                           synthesize narration/dialogue audio
  lipsync <slug>                       Rhubarb mouth shapes for on-screen speakers
  captions <slug>                      word-timed captions + .srt export
  beats <slug>                         resolve scene.beats[] + auto-add their SFX cues
  manim <slug>                         render referenced Manim scripts
  sfx <slug>                           source licensed sound effects from Freesound
  music <slug>                         source + fit a licensed music track from Freesound
  asset <slug> <path>                  register a 3D/product/broll asset
  still <slug> <frame> [--ratio r]     render one frame
  render <slug>                        render every ratio x cut x variant
  thumb <slug>                         export a cover frame per ratio
  all <slug>                           validate -> tts -> lipsync -> captions -> manim -> render
  brand new <name>                     scaffold a brand kit
  character new <name> [personality]   scaffold a character rig + cast entry
`;

const flag = (args: string[], name: string): string | undefined => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};

const hasFlag = (args: string[], name: string): boolean => args.includes(name);

const SLUG_COMMANDS = new Set([
  "new",
  "validate",
  "tts",
  "lipsync",
  "captions",
  "beats",
  "manim",
  "sfx",
  "music",
  "asset",
  "still",
  "render",
  "thumb",
  "all",
]);

async function main(): Promise<void> {
  const [subcommand, ...rest] = process.argv.slice(2);

  if (subcommand && SLUG_COMMANDS.has(subcommand) && !rest[0]) {
    console.log(`${subcommand}: missing <slug>\n\n${USAGE}`);
    process.exitCode = 1;
    return;
  }

  let ok = true;
  switch (subcommand) {
    case "new":
      ok = newEpisode(rest[0], {
        ad: hasFlag(rest, "--ad"),
        brand: flag(rest, "--brand") ?? "default",
      });
      break;

    case "validate":
      ok = validate(rest[0]);
      break;

    case "tts":
      ok = await tts(rest[0]);
      break;

    case "lipsync":
      ok = lipsync(rest[0]);
      break;

    case "captions":
      ok = captions(rest[0]);
      break;

    case "beats":
      ok = beats(rest[0]);
      break;

    case "manim":
      ok = manim(rest[0]);
      break;

    case "sfx":
      ok = await sfx(rest[0]);
      break;

    case "music":
      ok = await music(rest[0]);
      break;

    case "asset":
      if (!rest[1]) {
        console.log(`asset: missing <path>\n\n${USAGE}`);
        ok = false;
        break;
      }
      ok = asset(rest[0], rest[1]);
      break;

    case "still":
      if (!rest[1]) {
        console.log(`still: missing <frame>\n\n${USAGE}`);
        ok = false;
        break;
      }
      ok = await still(
        rest[0],
        Number(rest[1]),
        (flag(rest, "--ratio") as AspectRatioId) ?? "9:16",
      );
      break;

    case "render":
      ok = await render(rest[0]);
      break;

    case "thumb":
      ok = await thumb(rest[0]);
      break;

    case "all":
      ok = await all(rest[0]);
      break;

    case "brand":
      if (rest[0] === "new" && rest[1]) ok = brandNew(rest[1]);
      else {
        console.log(`brand new: missing <name>\n\n${USAGE}`);
        ok = false;
      }
      break;

    case "character":
      if (rest[0] === "new" && rest[1]) {
        ok = characterNew(
          rest[1],
          rest.slice(2).join(" ") || "TODO personality",
        );
      } else {
        console.log(`character new: missing <name>\n\n${USAGE}`);
        ok = false;
      }
      break;

    default:
      console.log(USAGE);
      ok = subcommand === undefined ? true : false;
  }

  process.exitCode = ok ? 0 : 1;
}

main();
