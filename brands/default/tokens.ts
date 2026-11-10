export type BrandTokens = {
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

// Placeholder palette/fonts for the default (my own channel) brand.
// Swap these for real brand colors/fonts/logo before shipping anything public.
export const defaultBrand: BrandTokens = {
  name: "default",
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

// Pipeline CLI convention: every brand's tokens.ts exports `brand` under this name,
// so `brand new <name>` scaffolds match and the CLI can load any brand the same way.
export const brand = defaultBrand;
