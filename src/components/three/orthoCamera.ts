import type { CameraState } from "../motion/camera";

export type Vec3 = { x: number; y: number; z: number };

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const length = (a: Vec3): number => Math.sqrt(dot(a, a));
const normalize = (a: Vec3): Vec3 => {
  const len = length(a) || 1;
  return { x: a.x / len, y: a.y / len, z: a.z / len };
};

/** World units visible from the centre to the top edge of the frame at scale 1. Sets the
 *  cloud's apparent size: the cloud generator fills roughly [-3, 3]^3. */
export const WORLD_HALF_HEIGHT = 3.6;

/** Fixed 3/4 view direction. Constant, which is what makes projectToScreen() possible without
 *  reading three's matrices. */
export const EYE: Vec3 = { x: 4.2, y: 2.6, z: 5.0 };

const WORLD_UP: Vec3 = { x: 0, y: 1, z: 0 };
const FORWARD = normalize({ x: -EYE.x, y: -EYE.y, z: -EYE.z });

/** Right and up basis vectors of the view plane, derived from EYE and world up, normalised.
 *  Shared by the rig and the label overlay. */
export const VIEW_RIGHT: Vec3 = normalize(cross(FORWARD, WORLD_UP));
export const VIEW_UP: Vec3 = normalize(cross(VIEW_RIGHT, FORWARD));

export type ContentFit = { zoom: number; center: Vec3 };

const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const scale = (a: Vec3, k: number): Vec3 => ({ x: a.x * k, y: a.y * k, z: a.z * k });

/** The fit used when a caller has no content to measure: the frame's short axis covers
 *  2 * WORLD_HALF_HEIGHT world units, centred on the world origin. */
export const DEFAULT_FIT = (view: { width: number; height: number }): ContentFit => ({
  zoom: Math.min(view.width, view.height) / (2 * WORLD_HALF_HEIGHT),
  center: { x: 0, y: 0, z: 0 },
});

/** Pixel insets describing the region of the frame the content may occupy. */
export type FitBox = { left: number; top: number; right: number; bottom: number };

/** The most the camera will scale and truck once the fit is applied, so the fit can reserve
 *  room for it. Produced by cameraBounds() from the scene's own keys. */
export type FitHeadroom = { scale: number; x: number; y: number };

/**
 * Fits `points` into the usable region of the frame.
 *
 * Three things have to be honoured together, and leaving any one out puts content off-frame:
 *
 * 1. **Both axes.** Fitting the *height* alone — the obvious reading of WORLD_HALF_HEIGHT —
 *    silently overflows a 9:16 composition, where height is the long axis: at
 *    zoom = height / (2 * 3.6) the visible half-*width* is only ~1.9 world units while the
 *    cloud generator spreads content over +-3.1 in every axis, and VIEW_RIGHT mixes x and z so
 *    the projected horizontal extent reaches further still. Measured on how-rag-works/beat-3,
 *    that put all five named points outside the frame.
 * 2. **The safe area.** 9:16's is asymmetric (160px on the right for the platform rail), so the
 *    usable box is not centred on the frame and the content must not be either.
 * 3. **Headroom.** The camera's scale and truck are applied *on top of* this fit, so a `close`
 *    key pushes a frame-tight fit straight back out again.
 *
 * Returns the zoom to use at scale 1, and the world-space point to centre on.
 */
export const fitContent = (
  points: Vec3[],
  view: { width: number; height: number },
  opts: { box?: FitBox; headroom?: FitHeadroom } = {},
): ContentFit => {
  if (!points.length) return DEFAULT_FIT(view);

  const box: FitBox = opts.box ?? {
    left: view.width * 0.06,
    right: view.width * 0.06,
    top: view.height * 0.06,
    bottom: view.height * 0.06,
  };
  const headroom: FitHeadroom = opts.headroom ?? { scale: 1, x: 0, y: 0 };

  const us = points.map((p) => dot(p, VIEW_RIGHT));
  const vs = points.map((p) => dot(p, VIEW_UP));
  const minU = Math.min(...us);
  const maxU = Math.max(...us);
  const minV = Math.min(...vs);
  const maxV = Math.max(...vs);
  const spanU = maxU - minU;
  const spanV = maxV - minV;

  // The box the content must sit inside even at the camera's furthest excursion.
  const boxW = Math.max(1, view.width - box.left - box.right - 2 * headroom.x);
  const boxH = Math.max(1, view.height - box.top - box.bottom - 2 * headroom.y);

  // A degenerate span on either axis must not drive the zoom to Infinity.
  const zoomU = spanU > 1e-6 ? boxW / spanU : Infinity;
  const zoomV = spanV > 1e-6 ? boxH / spanV : Infinity;
  const fitted = Math.min(zoomU, zoomV) / Math.max(headroom.scale, 1e-6);
  const zoom = Number.isFinite(fitted) ? fitted : DEFAULT_FIT(view).zoom;

  // Rebuild the bounding box centre as a world point on the view plane. Depth along the view
  // direction is irrelevant under an orthographic projection, so it is left at zero.
  const bboxCenter = add(
    scale(VIEW_RIGHT, (minU + maxU) / 2),
    scale(VIEW_UP, (minV + maxV) / 2),
  );

  // projectToScreen puts the camera's centre at the *frame* centre, so shift the camera to
  // land the content's centre on the usable box's centre instead. Moving the camera +u along
  // VIEW_RIGHT moves content left; moving it +v along VIEW_UP moves content down.
  const dx = box.left + (view.width - box.left - box.right) / 2 - view.width / 2;
  const dy = box.top + (view.height - box.top - box.bottom) / 2 - view.height / 2;
  const center = add(
    bboxCenter,
    add(scale(VIEW_RIGHT, -dx / zoom), scale(VIEW_UP, dy / zoom)),
  );

  return { zoom, center };
};

/**
 * Maps a 2D CameraState onto an orthographic camera, against a content fit.
 *
 * `scale` multiplies the fit's zoom. `x`/`y` become a camera *position offset* in the view
 * plane, converted from composition pixels to world units at that zoom, and negated on x --
 * CameraState's x/y describe how the *content* moves ("camera trucks left => content moves
 * right"), and a camera moving left makes content move right, so the camera offset is the
 * opposite sign. y does NOT flip twice: CSS y grows downward and three's grows upward, and
 * CAMERA_TARGETS.up is +48 ("content moves down"), which is the camera moving up, i.e. +y.
 *
 * `offset` is reported in view-plane units for callers that reason about truck direction;
 * `camPos` is the authoritative camera position and the one both the R3F rig and the label
 * overlay must use, so a label cannot drift from the point it names.
 */
export const orthoCameraFrom = (
  state: CameraState,
  view: { width: number; height: number },
  fit?: ContentFit,
): { zoom: number; offset: { x: number; y: number }; camPos: Vec3 } => {
  const base = fit ?? DEFAULT_FIT(view);
  const zoom = base.zoom * state.scale;
  const offset = { x: -state.x / zoom, y: state.y / zoom };
  const camPos = add(
    add(base.center, EYE),
    add(scale(VIEW_RIGHT, offset.x), scale(VIEW_UP, offset.y)),
  );
  return { zoom, offset, camPos };
};

/**
 * Analytic world -> screen projection. Only valid because the projection is orthographic
 * (affine) and the view direction is a constant: there is no perspective divide and no matrix
 * to read, so a DOM overlay can position point labels without crossing the React/three boundary.
 */
export const projectToScreen = (
  p: Vec3,
  camPos: Vec3,
  zoom: number,
  view: { width: number; height: number },
): { sx: number; sy: number } => ({
  sx: view.width / 2 + dot(sub(p, camPos), VIEW_RIGHT) * zoom,
  sy: view.height / 2 - dot(sub(p, camPos), VIEW_UP) * zoom,
});
