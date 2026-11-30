import { describe, expect, it } from "vitest";
import {
  MAX_SLAB_HEIGHT,
  MIN_SLAB_HEIGHT,
  SLAB_GAP,
  STACK_DEPTH,
  liftOffset,
  slabFaces,
  stackLayout,
} from "./stackGeometry";

// The 9:16 safe content box.
const box = { x: 80, y: 150, width: 840, height: 1550 };
const reserve = 240;

describe("stackLayout", () => {
  it("stacks slabs top to bottom on a constant pitch", () => {
    const layout = stackLayout(4, box, "oblique", reserve);
    const ys = layout.slabs.map((s) => s.y);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
    const pitches = ys.slice(1).map((y, i) => y - ys[i]);
    for (const p of pitches) expect(p).toBeCloseTo(layout.slabHeight + SLAB_GAP, 6);
  });

  it("returns one slab per layer", () => {
    expect(stackLayout(2, box, "oblique", reserve).slabs).toHaveLength(2);
    expect(stackLayout(5, box, "oblique", reserve).slabs).toHaveLength(5);
  });

  it("keeps the whole stack — including the oblique overshoot — inside the safe box", () => {
    for (const count of [2, 3, 4, 5]) {
      const layout = stackLayout(count, box, "oblique", reserve);
      for (const slab of layout.slabs) {
        const faces = slabFaces(slab, layout);
        const xs = [...faces.top, ...faces.side].map((p) => p.x).concat(slab.x, slab.x + layout.width);
        const ys = [...faces.top, ...faces.side]
          .map((p) => p.y)
          .concat(slab.y, slab.y + layout.slabHeight);
        expect(Math.min(...xs)).toBeGreaterThanOrEqual(box.x - 0.001);
        expect(Math.max(...xs)).toBeLessThanOrEqual(box.x + box.width + 0.001);
        expect(Math.min(...ys)).toBeGreaterThanOrEqual(box.y + reserve - 0.001);
        expect(Math.max(...ys)).toBeLessThanOrEqual(box.y + box.height + 0.001);
      }
    }
  });

  it("leaves the reserved strip at the top of the box clear for the kicker and count plate", () => {
    const layout = stackLayout(5, box, "oblique", reserve);
    expect(layout.slabs[0].y).toBeGreaterThanOrEqual(box.y + reserve);
  });

  it("keeps the slab height inside its legibility bounds", () => {
    for (const count of [2, 3, 4, 5]) {
      const { slabHeight } = stackLayout(count, box, "oblique", reserve);
      expect(slabHeight).toBeGreaterThanOrEqual(MIN_SLAB_HEIGHT);
      expect(slabHeight).toBeLessThanOrEqual(MAX_SLAB_HEIGHT);
    }
  });

  it("gives more slabs shorter slabs", () => {
    const two = stackLayout(2, box, "oblique", reserve).slabHeight;
    const five = stackLayout(5, box, "oblique", reserve).slabHeight;
    expect(five).toBeLessThanOrEqual(two);
  });

  it("centres the stack in the space below the reserved strip", () => {
    const layout = stackLayout(2, box, "oblique", reserve);
    const top = layout.slabs[0].y;
    const bottom = layout.slabs[1].y + layout.slabHeight;
    const above = top - (box.y + reserve);
    const below = box.y + box.height - bottom;
    expect(Math.abs(above - below)).toBeLessThanOrEqual(Math.abs(layout.dy) + 1);
  });

  it("flattens to plain rectangles in the flat projection", () => {
    const layout = stackLayout(3, box, "flat", reserve);
    expect(layout.dx).toBe(0);
    expect(layout.dy).toBe(0);
    expect(layout.width).toBe(box.width);
    const faces = slabFaces(layout.slabs[0], layout);
    expect(faces.top).toHaveLength(0);
    expect(faces.side).toHaveLength(0);
  });

  it("spends the oblique depth out of the slab width, not out of the box", () => {
    const layout = stackLayout(3, box, "oblique", reserve);
    expect(layout.width).toBeCloseTo(box.width - Math.abs(layout.dx), 6);
    expect(Math.hypot(layout.dx, layout.dy)).toBeCloseTo(STACK_DEPTH, 6);
  });
});

describe("slabFaces", () => {
  const layout = stackLayout(3, box, "oblique", reserve);
  const faces = slabFaces(layout.slabs[0], layout);

  it("draws the top face as a parallelogram over the front face", () => {
    expect(faces.top).toHaveLength(4);
    // The lid is displaced by exactly the projection vector.
    expect(faces.top[3].x - faces.top[0].x).toBeCloseTo(layout.dx, 6);
    expect(faces.top[3].y - faces.top[0].y).toBeCloseTo(layout.dy, 6);
  });

  it("draws the side face down the right edge", () => {
    expect(faces.side).toHaveLength(4);
    for (const p of faces.side) {
      expect(p.x).toBeGreaterThanOrEqual(layout.slabs[0].x + layout.width - 0.001);
    }
  });
});

describe("liftOffset", () => {
  it("is zero with no emphasis", () => {
    expect(liftOffset(0).x).toBeCloseTo(0, 9);
    expect(liftOffset(0).y).toBeCloseTo(0, 9);
  });

  it("pulls the slab out along the projection axis as emphasis rises", () => {
    const lifted = liftOffset(1);
    expect(lifted.x).toBeGreaterThan(0);
    expect(lifted.y).toBeLessThan(0);
  });

  it("scales linearly with the emphasis amount", () => {
    const half = liftOffset(0.5);
    const full = liftOffset(1);
    expect(half.x).toBeCloseTo(full.x / 2, 6);
    expect(half.y).toBeCloseTo(full.y / 2, 6);
  });
});
