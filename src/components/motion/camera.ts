import { Easing, interpolate } from "remotion";
import type { SafeArea } from "../../formats";
import type { CameraTarget } from "../../schema/camera";

export type { CameraTarget };

/** Normalised camera state. x/y are in real composition pixels at the far plane. */
export type CameraState = { scale: number; x: number; y: number };

export const CAMERA_TARGETS: Record<CameraTarget, CameraState> = {
  reset: { scale: 1.0, x: 0, y: 0 },
  wide: { scale: 1.0, x: 0, y: 0 },
  close: { scale: 1.14, x: 0, y: 0 },
  left: { scale: 1.06, x: 56, y: 0 }, // camera trucks left => content moves right
  right: { scale: 1.06, x: -56, y: 0 },
  up: { scale: 1.06, x: 0, y: 48 },
  down: { scale: 1.06, x: 0, y: -48 },
};

export type CameraKey = { frame: number; target: CameraTarget };

/** Frames a move takes to complete once its key fires. 0.6s at 30fps. */
export const MOVE_FRAMES = 18;

/** FNV-1a over the seed string. The only source of "randomness" in this phase; same seed
 *  always yields the same number, so renders are reproducible frame-for-frame. */
export const hashSeed = (seed: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

const CAMERA_EASING = Easing.inOut(Easing.cubic);

const stateBetween = (
  frame: number,
  fromFrame: number,
  from: CameraState,
  to: CameraState,
): CameraState => {
  const opts = { easing: CAMERA_EASING, extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
  return {
    scale: interpolate(frame, [fromFrame, fromFrame + MOVE_FRAMES], [from.scale, to.scale], opts),
    x: interpolate(frame, [fromFrame, fromFrame + MOVE_FRAMES], [from.x, to.x], opts),
    y: interpolate(frame, [fromFrame, fromFrame + MOVE_FRAMES], [from.y, to.y], opts),
  };
};

export type CameraStateOpts = {
  fps: number;
  sceneDurationInFrames: number;
  /** Deterministic seed — `${episodeSlug}:${sceneId}`. Drives idle phase only. */
  seed: string;
  /** Suppresses the default move when the scene's own backdrop already owns the drift. */
  idleOnly?: boolean;
};

/**
 * The camera's far-plane state at a scene-local frame. Pure: (frame, keys, opts) -> state.
 * Between keys the camera holds; across a key it eases with Easing.inOut(Easing.cubic) over
 * MOVE_FRAMES. Idle secondary motion is handled separately by idleOffset and added on top by
 * the caller (CameraStage) — this function only returns the base/key-driven track.
 */
export const cameraStateAt = (
  frame: number,
  keys: CameraKey[],
  opts: CameraStateOpts,
): CameraState => {
  const sorted = [...keys].sort((a, b) => a.frame - b.frame);
  // De-duplicate: last key at a given frame wins.
  const deduped: CameraKey[] = [];
  for (const key of sorted) {
    if (deduped.length && deduped[deduped.length - 1].frame === key.frame) {
      deduped[deduped.length - 1] = key;
    } else {
      deduped.push(key);
    }
  }

  if (deduped.length > 0) {
    const track: CameraKey[] = deduped[0].frame <= 0 ? deduped : [{ frame: 0, target: "wide" }, ...deduped];
    // Each key's own frame is when its move *starts* (arriving MOVE_FRAMES later at its own
    // target); the camera holds at the previous key's target until then.
    let prevTarget = track[0].target;
    for (let i = 0; i < track.length; i++) {
      const key = track[i];
      if (frame < key.frame) {
        return CAMERA_TARGETS[prevTarget];
      }
      if (frame < key.frame + MOVE_FRAMES) {
        return stateBetween(frame, key.frame, CAMERA_TARGETS[prevTarget], CAMERA_TARGETS[key.target]);
      }
      prevTarget = key.target;
    }
    return CAMERA_TARGETS[prevTarget];
  }

  if (opts.idleOnly) {
    return { scale: 1, x: 0, y: 0 };
  }

  // Default move: a generalised, eased replacement for the old linear Ken Burns — a single
  // eased push over the scene's own duration, direction seeded so scenes don't all push the
  // same way.
  const dirX = hashSeed(opts.seed) % 2 ? 1 : -1;
  const pushOpts = { easing: Easing.out(Easing.quad), extrapolateRight: "clamp" } as const;
  return {
    scale: interpolate(frame, [0, opts.sceneDurationInFrames], [1.0, 1.07], pushOpts),
    x: interpolate(frame, [0, opts.sceneDurationInFrames], [0, dirX * 34], pushOpts),
    y: 0,
  };
};

export type DepthLayer = "far" | "mid" | "near";
export const DEPTH: Record<DepthLayer, number> = { far: 1, mid: 0.55, near: 0.12 };

/** Scale applied to far/mid layers so translation never reveals the composition edge. */
export const BLEED = 1.14;

/** CLAUDE.md's hard minimums for 9:16, independent of the format's own (larger) safeArea. */
const BASE_MARGIN = { top: 150, bottom: 150, left: 80, right: 80 };

/**
 * Per-axis clamp so an anchored element keeps >= BASE_MARGIN clearance on every edge. The near
 * layer sits at the safe-area box already, so this clamp is deliberately asymmetric: an element
 * resting on its left/top safe margin can only move further inward (right/down), and one
 * resting on its right/bottom margin can only move further inward (left/up).
 */
export const clampNearOffset = (
  offset: { x: number; y: number },
  safeArea: SafeArea,
): { x: number; y: number } => ({
  x: Math.min(Math.max(offset.x, 0), Math.max(0, safeArea.left - BASE_MARGIN.left + 80)),
  y: Math.min(Math.max(offset.y, -Math.max(0, safeArea.bottom - BASE_MARGIN.bottom + 80)), 0),
});

export type LayerCss = { transform: string; transformOrigin: string };

/**
 * Turns a camera state (already including idle offset) into the CSS for one depth layer.
 * far/mid are decorative and may clip — rendered with BLEED so translation never exposes the
 * composition edge. near is clamped to stay inside CLAUDE.md's base safe margins.
 */
export const layerStyle = (
  state: CameraState,
  layer: DepthLayer,
  safeArea: SafeArea,
): LayerCss => {
  if (layer === "near") {
    const scale = Math.min(Math.max(state.scale, 0.985), 1.0);
    const { x, y } = clampNearOffset({ x: state.x, y: state.y }, safeArea);
    return {
      transform: `scale(${scale}) translate(${x}px, ${y}px)`,
      transformOrigin: "center",
    };
  }
  const depth = DEPTH[layer];
  const scale = BLEED * (1 + (state.scale - 1) * depth);
  const x = state.x * depth;
  const y = state.y * depth;
  return {
    transform: `scale(${scale}) translate(${x}px, ${y}px)`,
    transformOrigin: "center",
  };
};

export type IdleOffset = { x: number; y: number; scale: number };

type IdleComponent = { period: number; ax: number; ay: number; ascale: number; phaseKey: string };

const IDLE_COMPONENTS: IdleComponent[] = [
  { period: 180, ax: 40, ay: 14, ascale: 0, phaseKey: ":a" },
  { period: 255, ax: 22, ay: 26, ascale: 0, phaseKey: ":b" },
  { period: 330, ax: 12, ay: 10, ascale: 0.012, phaseKey: ":c" },
];

/**
 * The worst-case camera excursion a scene can reach: the largest scale and |x|/|y| over the
 * targets its own keys actually use, plus the full idle amplitude at `layer`.
 *
 * A mode that frames its own content (vector-space's orthographic rig) needs this to reserve
 * exactly the headroom its camera will use — no more, so the content is not shrunk for a truck
 * that never happens, and no less, so a `close` key cannot push the content past the frame.
 */
export const cameraBounds = (
  keys: CameraKey[],
  layer: DepthLayer,
): { scale: number; x: number; y: number } => {
  const targets: CameraTarget[] = ["wide", ...keys.map((k) => k.target)];
  const depth = DEPTH[layer];
  const sum = (pick: (c: IdleComponent) => number) =>
    IDLE_COMPONENTS.reduce((total, c) => total + pick(c), 0) * depth;
  return {
    scale: Math.max(...targets.map((t) => CAMERA_TARGETS[t].scale)) + sum((c) => c.ascale),
    x: Math.max(...targets.map((t) => Math.abs(CAMERA_TARGETS[t].x))) + sum((c) => c.ax),
    y: Math.max(...targets.map((t) => Math.abs(CAMERA_TARGETS[t].y))) + sum((c) => c.ay),
  };
};

/** Scene-local, layer-specific idle offset. Added to the camera state before layerStyle(). */
export const idleOffset = (
  frame: number,
  _fps: number,
  seed: string,
  layer: DepthLayer,
): IdleOffset => {
  const depth = DEPTH[layer];
  let x = 0;
  let y = 0;
  let scale = 0;
  for (const c of IDLE_COMPONENTS) {
    const phase = (2 * Math.PI * (hashSeed(seed + c.phaseKey) % 1000)) / 1000;
    const theta = (2 * Math.PI * frame) / c.period + phase;
    x += c.ax * Math.sin(theta);
    y += c.ay * Math.sin(theta);
    scale += c.ascale * Math.sin(theta);
  }

  if (layer === "near") {
    // One-sided oscillation — range [0, A] rather than [-A, +A] — so the near layer's "locked
    // subject" reading holds: it drifts, it never swings past its rest position.
    const oneSided = (v: number, a: number) => (a === 0 ? 0 : (a + v) / 2);
    const ax = IDLE_COMPONENTS.reduce((sum, c) => sum + c.ax, 0) * depth;
    const ay = IDLE_COMPONENTS.reduce((sum, c) => sum + c.ay, 0) * depth;
    return {
      x: oneSided(x * depth, ax),
      y: -oneSided(-y * depth, ay),
      scale: scale * depth,
    };
  }

  return { x: x * depth, y: y * depth, scale: scale * depth };
};
