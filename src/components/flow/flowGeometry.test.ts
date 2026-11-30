import { describe, expect, it } from "vitest";
import { edgeControl, edgePath, nodeCentre, pointOnQuad, trimToNodes, packetTrailAt } from "./flowGeometry";

const box = { x: 100, y: 200, width: 800, height: 1400 };

describe("nodeCentre", () => {
  it("places x=0,y=0 inset by half the node size from the box's top-left", () => {
    const { x, y } = nodeCentre({ x: 0, y: 0, shape: "rounded" }, box);
    expect(x).toBeCloseTo(box.x + 130, 5);
    expect(y).toBeCloseTo(box.y + 60, 5);
  });

  it("places x=1,y=1 inset by half the node size from the box's bottom-right", () => {
    const { x, y } = nodeCentre({ x: 1, y: 1, shape: "rounded" }, box);
    expect(x).toBeCloseTo(box.x + box.width - 130, 5);
    expect(y).toBeCloseTo(box.y + box.height - 60, 5);
  });

  it("centres at the box midpoint for x=0.5,y=0.5", () => {
    const { x, y } = nodeCentre({ x: 0.5, y: 0.5, shape: "rounded" }, box);
    expect(x).toBeCloseTo(box.x + box.width / 2, 5);
    expect(y).toBeCloseTo(box.y + box.height / 2, 5);
  });
});

describe("edgeControl", () => {
  it("returns the chord midpoint when curve is 0", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 100, y: 0 };
    const c = edgeControl(a, b, 0);
    expect(c).toEqual({ x: 50, y: 0 });
  });

  it("bows perpendicular to the chord, proportional to curve and chord length", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 100, y: 0 };
    const c = edgeControl(a, b, 0.5);
    expect(c.x).toBeCloseTo(50, 5);
    expect(Math.abs(c.y)).toBeCloseTo(50, 5);
  });

  it("bows the opposite way for the opposite sign", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 100, y: 0 };
    const pos = edgeControl(a, b, 0.3);
    const neg = edgeControl(a, b, -0.3);
    expect(pos.y).toBeCloseTo(-neg.y, 5);
  });
});

describe("pointOnQuad", () => {
  const a = { x: 0, y: 0 };
  const b = { x: 100, y: 0 };
  const c = { x: 50, y: 50 };

  it("is exactly the start point at t=0", () => {
    expect(pointOnQuad(a, c, b, 0)).toEqual(a);
  });

  it("is exactly the end point at t=1", () => {
    const p = pointOnQuad(a, c, b, 1);
    expect(p.x).toBeCloseTo(b.x, 5);
    expect(p.y).toBeCloseTo(b.y, 5);
  });

  it("is pulled toward the control point at t=0.5", () => {
    const p = pointOnQuad(a, c, b, 0.5);
    expect(p.y).toBeGreaterThan(0);
  });
});

describe("trimToNodes", () => {
  it("trims both endpoints to lie on the node boxes' edges, not their centres", () => {
    const aCentre = { x: 0, y: 0 };
    const bCentre = { x: 500, y: 0 };
    const control = { x: 250, y: 0 };
    const { start, end } = trimToNodes(aCentre, "rounded", bCentre, "rounded", control);
    expect(start.x).toBeGreaterThan(aCentre.x);
    expect(start.x).toBeLessThan(control.x);
    expect(end.x).toBeLessThan(bCentre.x);
    expect(end.x).toBeGreaterThan(control.x);
  });
});

describe("edgePath", () => {
  it("formats an SVG quadratic bezier path string", () => {
    const path = edgePath({ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 5, y: 6 });
    expect(path).toBe("M 1,2 Q 3,4 5,6");
  });
});

describe("packetTrailAt", () => {
  it("bunches the whole trail at the start on the launch frame", () => {
    expect(packetTrailAt(0)).toEqual([0, 0, 0]);
  });

  it("orders the trail behind the packet, nearest dot first", () => {
    const trail = packetTrailAt(0.5);
    expect(trail[0]).toBeLessThan(0.5);
    expect(trail[1]).toBeLessThan(trail[0]);
    expect(trail[2]).toBeLessThan(trail[1]);
  });

  it("never samples before the edge start", () => {
    for (const t of [0, 0.02, 0.08, 0.15, 1]) {
      for (const s of packetTrailAt(t)) expect(s).toBeGreaterThanOrEqual(0);
    }
  });
});
