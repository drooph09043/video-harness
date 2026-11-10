import fs from "node:fs";
import path from "node:path";
import { castJsonPath, characterDir } from "../lib/paths";
import { readCast } from "../lib/storyboard";

const characterJsonTemplate = (name: string) => `{
  "name": "${name}",
  "poses": {
    "default": "poses/default.svg"
  },
  "expressions": {
    "neutral": "expressions/neutral.svg"
  },
  "mouths": {}
}
`;

export const characterNew = (name: string, personality: string): boolean => {
  const dir = characterDir(name);
  if (fs.existsSync(dir)) {
    console.log(`character new ${name}: FAILED — character already exists`);
    return false;
  }

  for (const sub of ["poses", "expressions", "mouths"]) {
    fs.mkdirSync(path.join(dir, sub), { recursive: true });
  }
  fs.writeFileSync(
    path.join(dir, "poses", "default.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="800"><!-- TODO: original rig, never copy an existing character --></svg>\n',
  );
  fs.writeFileSync(
    path.join(dir, "expressions", "neutral.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="800"><!-- TODO: neutral expression layer --></svg>\n',
  );
  fs.writeFileSync(
    path.join(dir, "character.json"),
    characterJsonTemplate(name),
  );

  const cast = readCast();
  cast[name] = {
    voice: "TODO: assign a stock TTS voice id",
    personality,
    speakingStyle: "TODO: describe pacing, vocabulary, catchphrases",
  };
  fs.writeFileSync(castJsonPath(), `${JSON.stringify(cast, null, 2)}\n`);

  console.log(
    `character new ${name}: created characters/${name}/ and added to cast.json`,
  );
  return true;
};
