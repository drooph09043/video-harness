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

// Fictional placeholder brand for demo-ad. Replace with a real palette/logo before shipping anything public.
export const lumenBrand: BrandTokens = {
  name: "lumen",
  colors: {
    background: "#151007",
    foreground: "#FBF4E6",
    primary: "#FFB800",
    accent: "#FF6A3D",
    muted: "#9C8F74",
    captionHighlight: "#FFB800",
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

// Pipeline CLI convention: every brand's tokens.ts exports `brand` under this name.
export const brand = lumenBrand;
