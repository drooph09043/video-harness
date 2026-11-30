import { describe, expect, it } from "vitest";
import { fillerPositions, kNearest, orbStateAt, ORB_FRAMES, pointPosition } from "./vectorCloud";

describe("pointPosition", () => {
  it("is deterministic for the same (seed, cluster, id)", () => {
    const a = pointPosition("ep:scene", "near", "doc1");
    const b = pointPosition("ep:scene", "near", "doc1");
    expect(a).toEqual(b);
  });

  it("differs for different ids", () => {
    const a = pointPosition("ep:scene", "near", "doc1");
    const b = pointPosition("ep:scene", "near", "doc2");
    expect(a).not.toEqual(b);
  });

  it("places points in the same cluster closer together than points in different clusters, on average", () => {
    const near1 = pointPosition("ep:scene", "near", "n1");
    const near2 = pointPosition("ep:scene", "near", "n2");
    const far1 = pointPosition("ep:scene", "far", "f1");
    const dist = (a: typeof near1, b: typeof near1) =>
      Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    expect(dist(near1, near2)).toBeLessThan(dist(near1, far1));
  });
});

describe("fillerPositions", () => {
  it("returns count*3 floats", () => {
    const buf = fillerPositions("ep:scene", 50, ["near", "far"]);
    expect(buf.length).toBe(150);
  });

  it("is deterministic", () => {
    const a = fillerPositions("ep:scene", 20, ["near"]);
    const b = fillerPositions("ep:scene", 20, ["near"]);
    expect(Array.from(a)).toEqual(Array.from(b));
  });
});

describe("orbStateAt", () => {
  const opts = { seed: "ep:scene", sceneDurationInFrames: 200 };

  it("drifts (is never static) with no keys at all", () => {
    const a = orbStateAt(0, [], opts);
    const b = orbStateAt(100, [], opts);
    expect(a).not.toEqual(b);
  });

  it("holds at a key's target before it, then eases to it", () => {
    const keys = [{ frame: 40, target: { x: 1, y: 1, z: 1 } }];
    const before = orbStateAt(10, keys, opts);
    const after = orbStateAt(40 + ORB_FRAMES + 5, keys, opts);
    expect(after).toEqual({ x: 1, y: 1, z: 1 });
    expect(before).not.toEqual(after);
  });

  it("eases partway between two keys at the midpoint of the move window", () => {
    const keys = [
      { frame: 0, target: { x: 0, y: 0, z: 0 } },
      { frame: 40, target: { x: 2, y: 0, z: 0 } },
    ];
    const mid = orbStateAt(40 + ORB_FRAMES / 2, keys, opts);
    expect(mid.x).toBeGreaterThan(0);
    expect(mid.x).toBeLessThan(2);
  });
});

describe("kNearest", () => {
  it("returns the k closest points by euclidean distance, nearest first", () => {
    const points = [
      { id: "a", position: { x: 0, y: 0, z: 0 } },
      { id: "b", position: { x: 1, y: 0, z: 0 } },
      { id: "c", position: { x: 5, y: 0, z: 0 } },
    ];
    const result = kNearest({ x: 0, y: 0, z: 0 }, points, 2);
    expect(result).toEqual(["a", "b"]);
  });
});
