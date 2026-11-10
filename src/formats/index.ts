export type AspectRatioId = "9:16" | "4:5" | "1:1" | "16:9";

export type SafeArea = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};

export type FormatConfig = {
  id: AspectRatioId;
  width: number;
  height: number;
  fps: 30;
  /** Minimum distance from each edge where text/UI must not be placed. */
  safeArea: SafeArea;
};

// 9:16 safe area folds in CLAUDE.md's base rule (150px top/bottom, 80px sides)
// plus extra bottom/right margin for reels/shorts platform chrome
// (captions/username strip at the bottom, like/comment/share rail on the right).
export const FORMATS: Record<AspectRatioId, FormatConfig> = {
  "9:16": {
    id: "9:16",
    width: 1080,
    height: 1920,
    fps: 30,
    safeArea: { top: 150, bottom: 220, left: 80, right: 160 },
  },
  "4:5": {
    id: "4:5",
    width: 1080,
    height: 1350,
    fps: 30,
    safeArea: { top: 100, bottom: 100, left: 80, right: 80 },
  },
  "1:1": {
    id: "1:1",
    width: 1080,
    height: 1080,
    fps: 30,
    safeArea: { top: 80, bottom: 80, left: 80, right: 80 },
  },
  "16:9": {
    id: "16:9",
    width: 1920,
    height: 1080,
    fps: 30,
    safeArea: { top: 80, bottom: 80, left: 120, right: 120 },
  },
};

export const DEFAULT_FORMAT: AspectRatioId = "9:16";

export const getFormat = (id: AspectRatioId): FormatConfig => FORMATS[id];

/** Inner box (in px from top-left) where content is guaranteed clear of edges/platform UI. */
export const getSafeContentBox = (id: AspectRatioId) => {
  const { width, height, safeArea } = getFormat(id);
  return {
    x: safeArea.left,
    y: safeArea.top,
    width: width - safeArea.left - safeArea.right,
    height: height - safeArea.top - safeArea.bottom,
  };
};

/** Reverse-lookup a format from a composition's rendered width/height (e.g. from useVideoConfig()). */
export const getFormatByDimensions = (
  width: number,
  height: number,
): FormatConfig => {
  const match = Object.values(FORMATS).find(
    (f) => f.width === width && f.height === height,
  );
  return match ?? FORMATS[DEFAULT_FORMAT];
};
