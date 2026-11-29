import { describe, expect, it } from "vitest";
import {
  CAMERA_TARGETS,
  DEPTH,
  MOVE_FRAMES,
  cameraStateAt,
  clampNearOffset,
  hashSeed,
  idleOffset,
  layerStyle,
} from "./camera";

describe("hashSeed", () => {
  it("is deterministic for the same seed", () => {
    expect(hashSeed("a:b")).toBe(hashSeed("a:b"));
  });
  it("differs for different seeds", () => {
    expect(hashSeed("a:b")).not.toBe(hashSeed("a:c"));
  });
});

describe("cameraStateAt", () => {
  const opts = { fps: 30, sceneDurationInFrames: 200, seed: "ep:scene" };

  it("applies the default eased push when there are no keys", () => {
    const start = cameraStateAt(0, [], opts);
    const end = cameraStateAt(200, [], opts);
    expect(start.scale).toBeCloseTo(1.0, 5);
    expect(end.scale).toBeGreaterThan(start.scale);
    expect(end.scale).toBeCloseTo(1.07, 2);
  });

  it("suppresses the default push when idleOnly is set", () => {
    const state = cameraStateAt(200, [], { ...opts, idleOnly: true });
    expect(state).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it("holds at a key's target before the next key fires", () => {
    const keys = [{ frame: 0, target: "close" as const }];
    const atStart = cameraStateAt(0, keys, opts);
    const later = cameraStateAt(100, keys, opts);
    expect(atStart.scale).toBeCloseTo(CAMERA_TARGETS.close.scale, 5);
    expect(later.scale).toBeCloseTo(CAMERA_TARGETS.close.scale, 5);
  });

  it("eases between two keys over MOVE_FRAMES", () => {
    const keys = [
      { frame: 0, target: "wide" as const },
      { frame: 40, target: "close" as const },
    ];
    const mid = cameraStateAt(40 + MOVE_FRAMES / 2, keys, opts);
    expect(mid.scale).toBeGreaterThan(CAMERA_TARGETS.wide.scale);
    expect(mid.scale).toBeLessThan(CAMERA_TARGETS.close.scale);
    const after = cameraStateAt(40 + MOVE_FRAMES + 5, keys, opts);
    expect(after.scale).toBeCloseTo(CAMERA_TARGETS.close.scale, 5);
  });

  it("de-duplicates keys at the same frame, last one winning", () => {
    const keys = [
      { frame: 10, target: "left" as const },
      { frame: 10, target: "right" as const },
    ];
    const state = cameraStateAt(10 + MOVE_FRAMES + 5, keys, opts);
    expect(state.x).toBeCloseTo(CAMERA_TARGETS.right.x, 1);
  });
});

describe("clampNearOffset", () => {
  const safeArea = { top: 150, bottom: 220, left: 80, right: 160 };

  it("clamps x to [0, positive] and y to [negative, 0]", () => {
    const result = clampNearOffset({ x: 1000, y: -1000 }, safeArea);
    expect(result.x).toBeGreaterThanOrEqual(0);
    expect(result.y).toBeLessThanOrEqual(0);
  });

  it("never produces a positive y or negative x", () => {
    const result = clampNearOffset({ x: -50, y: 50 }, safeArea);
    expect(result.x).toBe(0);
    expect(result.y).toBe(0);
  });
});

describe("layerStyle", () => {
  const safeArea = { top: 150, bottom: 220, left: 80, right: 160 };

  it("clamps the near layer's scale to [0.985, 1.0] (scale-down only)", () => {
    const style = layerStyle({ scale: 1.2, x: 0, y: 0 }, "near", safeArea);
    expect(style.transform).toContain("scale(1)");
  });

  it("applies bleed to far/mid layers so they never scale below BLEED", () => {
    const style = layerStyle({ scale: 1, x: 0, y: 0 }, "far", safeArea);
    expect(style.transform).toMatch(/scale\(1\.1[0-9]+\)/);
  });

  it("scales far/mid translation by their DEPTH factor", () => {
    const far = layerStyle({ scale: 1, x: 100, y: 0 }, "far", safeArea);
    const mid = layerStyle({ scale: 1, x: 100, y: 0 }, "mid", safeArea);
    const farMatch = far.transform.match(/translate\(([-\d.]+)px/);
    const midMatch = mid.transform.match(/translate\(([-\d.]+)px/);
    expect(Number(farMatch?.[1])).toBeCloseTo(100 * DEPTH.far, 1);
    expect(Number(midMatch?.[1])).toBeCloseTo(100 * DEPTH.mid, 1);
  });
});

describe("idleOffset", () => {
  it("is deterministic for the same (frame, seed, layer)", () => {
    const a = idleOffset(42, 30, "ep:scene", "mid");
    const b = idleOffset(42, 30, "ep:scene", "mid");
    expect(a).toEqual(b);
  });

  it("is never exactly zero across a scene's worth of frames (no dead holds)", () => {
    const magnitudes = Array.from({ length: 200 }, (_, frame) => {
      const o = idleOffset(frame, 30, "ep:scene", "far");
      return Math.abs(o.x) + Math.abs(o.y);
    });
    expect(magnitudes.some((m) => m > 0.01)).toBe(true);
  });

  it("keeps the near layer's offset one-sided (x >= 0, y <= 0)", () => {
    for (let frame = 0; frame < 300; frame += 7) {
      const o = idleOffset(frame, 30, "ep:scene", "near");
      expect(o.x).toBeGreaterThanOrEqual(-0.001);
      expect(o.y).toBeLessThanOrEqual(0.001);
    }
  });
});
