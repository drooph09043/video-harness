import fs from "node:fs";
import path from "node:path";
import { brandDir } from "../lib/paths";

const tokensTemplate = (name: string) => `export type BrandTokens = {
  name: string;
  colors: {
    background: string;
    foreground: string;
    primary: string;
    accent: string;
    muted: string;
    captionHighlight: string;
  };
  fonts: {
    heading: string;
    body: string;
    mono: string;
  };
  spacing: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
  };
  logo: {
    light: string;
    dark: string;
  };
};

// TODO: replace with this brand's real palette, fonts, and logo before shipping anything public.
export const ${name}Brand: BrandTokens = {
  name: "${name}",
  colors: {
    background: "#0B0F17",
    foreground: "#F5F7FA",
    primary: "#4F8CFF",
    accent: "#FFC65C",
    muted: "#8A94A6",
    captionHighlight: "#FFC65C",
  },
  fonts: {
    heading: "Inter",
    body: "Inter",
    mono: "JetBrains Mono",
  },
  spacing: {
    xs: 8,
    sm: 16,
    md: 32,
    lg: 64,
    xl: 96,
  },
  logo: {
    light: "logo-light.svg",
    dark: "logo-dark.svg",
  },
};

// Pipeline CLI convention: every brand's tokens.ts exports \`brand\` under this name.
export const brand = ${name}Brand;
`;

const voiceTemplate = (name: string) => `# Voice — ${name} brand

Placeholder tone guide. Edit before using this brand for real content.

## Tone
- TODO: describe this brand's voice.

## Banned words / phrases
- TODO

## Person
- Second person ("you") for content reels.
- First person plural ("we") when speaking as the brand in ads.
`;

const legalTemplate = (name: string) => `# Legal — ${name} brand

Placeholder. Edit before using this brand for real ads.

## Required disclaimers
None yet defined for this brand. Add each required disclaimer as its own \`-\` bullet here;
\`ad-compliance\`, the \`ad-reviewer\` agent, and the pipeline CLI's \`validate\` step all read this
section (bullets only, up to the next \`##\` heading) for every ad using this brand.

## Sponsored content disclosure
- When an ad is sponsored by or for a client, follow platform disclosure rules:
  - Instagram: "Paid partnership" label.
  - YouTube: "Includes paid promotion" label.

## Notes
- Every claim in an ad needs a proof note (source or substantiation). See \`ad-compliance\` skill.
`;

export const brandNew = (name: string): boolean => {
  const dir = brandDir(name);
  if (fs.existsSync(dir)) {
    console.log(`brand new ${name}: FAILED — brand already exists`);
    return false;
  }

  fs.mkdirSync(path.join(dir, "fonts"), { recursive: true });
  fs.writeFileSync(path.join(dir, "fonts", ".gitkeep"), "");
  fs.writeFileSync(path.join(dir, "tokens.ts"), tokensTemplate(name));
  fs.writeFileSync(path.join(dir, "voice.md"), voiceTemplate(name));
  fs.writeFileSync(path.join(dir, "legal.md"), legalTemplate(name));
  fs.writeFileSync(
    path.join(dir, "logo-light.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><text y="40">TODO logo</text></svg>\n',
  );
  fs.writeFileSync(
    path.join(dir, "logo-dark.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><text y="40" fill="white">TODO logo</text></svg>\n',
  );

  console.log(`brand new ${name}: created brands/${name}/`);
  return true;
};
