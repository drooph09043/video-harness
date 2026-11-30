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
import { qc } from "./commands/qc";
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
  render <slug> [--skip-qc]            render every ratio x cut x variant, then score + lint
                [--qc-warn-only]       report anti-slide errors without failing
  qc <slug> [--warn-only]              re-score the existing renders (no re-render)
  thumb <slug>                         export a cover frame per ratio
  all <slug>                           validate -> tts -> lipsync -> captions -> manim -> render
  brand new <name>                     scaffold a brand kit
  character new <name> [personality]   scaffold a character rig + cast entry

Windows note: PowerShell's npm shim drops "--flags" from \`npm run reel -- ...\`. The QC flags
also read env vars, which survive it: REEL_SKIP_QC=1, REEL_QC_WARN_ONLY=1. Other flags
(--ratio, --ad, --brand) need bash, or call the CLI directly: npx tsx scripts/cli.ts <args>.
`;

const flag = (args: string[], name: string): string | undefined => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};

const hasFlag = (args: string[], name: string): boolean => args.includes(name);

/**
 * A flag that also reads an environment variable.
 *
 * Windows' `npm.ps1` shim strips `--`-prefixed tokens out of `npm run <script> -- ...` before
 * they reach the script: `npm run reel -- qc foo --warn-only` arrives as `qc foo`. (The same
 * shim silently turns the pre-existing `--ratio 1:1` into a bare positional `1:1`.) Under bash
 * the flags arrive intact. Rather than let a QC gate be skipped by a flag the user believes they
 * passed, every QC flag has an env-var spelling that survives both shells.
 */
const hasFlagOrEnv = (args: string[], name: string, envVar: string): boolean =>
  hasFlag(args, name) || ["1", "true", "yes"].includes((process.env[envVar] ?? "").toLowerCase());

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
  "qc",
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
      ok = await render(rest[0], {
        skipQc: hasFlagOrEnv(rest, "--skip-qc", "REEL_SKIP_QC"),
        qcWarnOnly: hasFlagOrEnv(rest, "--qc-warn-only", "REEL_QC_WARN_ONLY"),
      });
      break;

    case "qc":
      ok = qc(rest[0], {
        warnOnly: hasFlagOrEnv(rest, "--warn-only", "REEL_QC_WARN_ONLY"),
      });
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
