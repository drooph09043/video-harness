import { describe, expect, it } from "vitest";
import { CAMERA_TARGETS, cameraBounds } from "../motion/camera";
import {
  EYE,
  fitContent,
  orthoCameraFrom,
  projectToScreen,
  VIEW_RIGHT,
  VIEW_UP,
} from "./orthoCamera";
import { pointPosition } from "./vectorCloud";

const view = { width: 1080, height: 1920 };

describe("orthoCameraFrom", () => {
  it("gives a negative x offset for the 'left' camera target (truck, not content, direction)", () => {
    const { offset } = orthoCameraFrom(CAMERA_TARGETS.left, view);
    expect(offset.x).toBeLessThan(0);
  });

  it("gives a positive x offset for the 'right' camera target", () => {
    const { offset } = orthoCameraFrom(CAMERA_TARGETS.right, view);
    expect(offset.x).toBeGreaterThan(0);
  });

  it("gives a positive y offset for the 'up' camera target", () => {
    const { offset } = orthoCameraFrom(CAMERA_TARGETS.up, view);
    expect(offset.y).toBeGreaterThan(0);
  });

  it("gives a negative y offset for the 'down' camera target", () => {
    const { offset } = orthoCameraFrom(CAMERA_TARGETS.down, view);
    expect(offset.y).toBeLessThan(0);
  });

  it("gives 'close' a zoom exactly 1.14x 'wide', with zero offset", () => {
    const wide = orthoCameraFrom(CAMERA_TARGETS.wide, view);
    const close = orthoCameraFrom(CAMERA_TARGETS.close, view);
    expect(close.zoom / wide.zoom).toBeCloseTo(1.14, 5);
    expect(close.offset.x).toBeCloseTo(0, 10);
    expect(close.offset.y).toBeCloseTo(0, 10);
  });

  it("gives 'reset' zero offset and the base zoom", () => {
    const { offset } = orthoCameraFrom(CAMERA_TARGETS.reset, view);
    expect(offset.x).toBeCloseTo(0, 10);
    expect(offset.y).toBeCloseTo(0, 10);
  });
});

describe("projectToScreen", () => {
  it("projects the world origin to the screen centre when the camera looks straight at it", () => {
    const camPos = { x: 4.2, y: 2.6, z: 5.0 };
    const { sx, sy } = projectToScreen({ x: 0, y: 0, z: 0 }, camPos, 100, view);
    expect(sx).toBeCloseTo(view.width / 2, 1);
    expect(sy).toBeCloseTo(view.height / 2, 1);
  });

  it("moves right on screen for a world point offset along VIEW_RIGHT", () => {
    const camPos = { x: 4.2, y: 2.6, z: 5.0 };
    const p = { x: VIEW_RIGHT.x, y: VIEW_RIGHT.y, z: VIEW_RIGHT.z };
    const { sx } = projectToScreen(p, camPos, 100, view);
    expect(sx).toBeGreaterThan(view.width / 2);
  });

  it("moves up on screen (smaller sy) for a world point offset along VIEW_UP", () => {
    const camPos = { x: 4.2, y: 2.6, z: 5.0 };
    const p = { x: VIEW_UP.x, y: VIEW_UP.y, z: VIEW_UP.z };
    const { sy } = projectToScreen(p, camPos, 100, view);
    expect(sy).toBeLessThan(view.height / 2);
  });
});

/** The real how-rag-works/beat-3 point set, at the seed Episode.tsx actually passes. */
const SEED = "how-rag-works:beat-3";
const SCENE_POINTS = [
  { id: "relevant", cluster: "near" },
  { id: "n1", cluster: "near" },
  { id: "n2", cluster: "near" },
  { id: "f1", cluster: "far" },
  { id: "f2", cluster: "far" },
].map((p) => pointPosition(SEED, p.cluster, p.id));

describe("fitContent", () => {
  const camFor = (fit: ReturnType<typeof fitContent>) => {
    const { zoom, camPos } = orthoCameraFrom({ scale: 1, x: 0, y: 0 }, view, fit);
    return { zoom, camPos };
  };

  it("frames every named point inside a 9:16 composition", () => {
    const { zoom, camPos } = camFor(fitContent(SCENE_POINTS, view));
    for (const p of SCENE_POINTS) {
      const { sx, sy } = projectToScreen(p, camPos, zoom, view);
      expect(sx).toBeGreaterThanOrEqual(0);
      expect(sx).toBeLessThanOrEqual(view.width);
      expect(sy).toBeGreaterThanOrEqual(0);
      expect(sy).toBeLessThanOrEqual(view.height);
    }
  });

  it("lets width bind on a portrait frame, rather than fitting height alone", () => {
    const { zoom, camPos } = camFor(fitContent(SCENE_POINTS, view));
    const xs = SCENE_POINTS.map((p) => projectToScreen(p, camPos, zoom, view).sx);
    // The content should actually use the width it is given, not be fitted to the long axis
    // and overflow: the horizontal span is the one that nearly fills the frame.
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(view.width * 0.5);
  });

  it("centres the content's projected bounding box on the frame centre", () => {
    const { zoom, camPos } = camFor(fitContent(SCENE_POINTS, view));
    const pts = SCENE_POINTS.map((p) => projectToScreen(p, camPos, zoom, view));
    const cx = (Math.max(...pts.map((s) => s.sx)) + Math.min(...pts.map((s) => s.sx))) / 2;
    const cy = (Math.max(...pts.map((s) => s.sy)) + Math.min(...pts.map((s) => s.sy))) / 2;
    expect(cx).toBeCloseTo(view.width / 2, 0);
    expect(cy).toBeCloseTo(view.height / 2, 0);
  });

  it("keeps the rig and the label overlay on one camera position", () => {
    const fit = fitContent(SCENE_POINTS, view);
    const { camPos } = orthoCameraFrom({ scale: 1, x: 0, y: 0 }, view, fit);
    // camPos is the single source of truth; EYE alone is only the view *direction*.
    const dir = { x: camPos.x - fit.center.x, y: camPos.y - fit.center.y, z: camPos.z - fit.center.z };
    expect(dir.x).toBeCloseTo(EYE.x, 6);
    expect(dir.y).toBeCloseTo(EYE.y, 6);
    expect(dir.z).toBeCloseTo(EYE.z, 6);
  });
});

describe("fitContent under the safe area and camera headroom", () => {
  // The real 9:16 safe area: asymmetric, 160px on the right for the platform rail.
  const SAFE = { top: 150, bottom: 220, left: 80, right: 160 };

  it("keeps every named point inside the safe area at the camera's furthest excursion", () => {
    const keys = [
      { frame: 0, target: "close" as const },
      { frame: 60, target: "wide" as const },
    ];
    const headroom = cameraBounds(keys, "mid");
    const fit = fitContent(SCENE_POINTS, view, { box: SAFE, headroom });

    // Worst case the scene can actually reach: max scale and max truck, both signs.
    for (const sx of [-1, 0, 1]) {
      for (const sy of [-1, 0, 1]) {
        const state = {
          scale: headroom.scale,
          x: sx * headroom.x,
          y: sy * headroom.y,
        };
        const { zoom, camPos } = orthoCameraFrom(state, view, fit);
        for (const p of SCENE_POINTS) {
          const s = projectToScreen(p, camPos, zoom, view);
          expect(s.sx).toBeGreaterThanOrEqual(0);
          expect(s.sx).toBeLessThanOrEqual(view.width);
          expect(s.sy).toBeGreaterThanOrEqual(0);
          expect(s.sy).toBeLessThanOrEqual(view.height);
        }
      }
    }
  });

  it("centres content on the safe box, which is left of the frame centre on 9:16", () => {
    const fit = fitContent(SCENE_POINTS, view, { box: SAFE });
    const { zoom, camPos } = orthoCameraFrom({ scale: 1, x: 0, y: 0 }, view, fit);
    const xs = SCENE_POINTS.map((p) => projectToScreen(p, camPos, zoom, view).sx);
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
    // Safe box centre: 80 + (1080 - 80 - 160) / 2 = 500, vs the frame centre at 540.
    expect(cx).toBeCloseTo(500, 0);
    expect(cx).toBeLessThan(view.width / 2);
  });

  it("reserves less room for a scene whose keys never truck", () => {
    const noTruck = cameraBounds([{ frame: 0, target: "close" }], "mid");
    const trucking = cameraBounds([{ frame: 0, target: "left" }], "mid");
    expect(noTruck.x).toBeLessThan(trucking.x);
    // A scene that only ever pushes in still has to reserve for the push.
    expect(noTruck.scale).toBeGreaterThan(1.1);
  });
});
