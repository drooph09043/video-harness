import { describe, expect, it } from "vitest";
import type { IsoUnit } from "../../schema/visual";
import {
  TILE_ASPECT,
  UNIT_HEIGHT,
  isoLayout,
  isoProject,
  linkAnchor,
  pointOnLink,
  prismFaces,
} from "./isoGeometry";

// The 9:16 safe content box.
const box = { x: 80, y: 150, width: 840, height: 1550 };
const reserve = 250;
const labelBand = 120;

const unit = (id: string, col: number, row: number, kind: IsoUnit["kind"] = "server"): IsoUnit =>
  ({ id, col, row, kind }) as IsoUnit;

describe("isoProject", () => {
  it("puts cell (0,0) at the origin", () => {
    expect(isoProject(0, 0, 100, 50)).toEqual({ x: 0, y: 0 });
  });

  it("moves right and down as col grows", () => {
    const p = isoProject(1, 0, 100, 50);
    expect(p.x).toBeGreaterThan(0);
    expect(p.y).toBeGreaterThan(0);
  });

  it("moves left and down as row grows", () => {
    const p = isoProject(0, 1, 100, 50);
    expect(p.x).toBeLessThan(0);
    expect(p.y).toBeGreaterThan(0);
  });

  it("puts the diagonal cell directly below the origin", () => {
    const p = isoProject(1, 1, 100, 50);
    expect(p.x).toBeCloseTo(0, 9);
    expect(p.y).toBeCloseTo(50, 9);
  });

  it("keeps the 2:1 tile aspect: one col step is twice as wide as it is tall", () => {
    const p = isoProject(1, 0, TILE_ASPECT, 1);
    expect(Math.abs(p.x) / Math.abs(p.y)).toBeCloseTo(TILE_ASPECT, 9);
  });
});

describe("prismFaces", () => {
  const base = { x: 500, y: 900 };
  const faces = prismFaces(base, 200, 100, 140);

  it("emits a quad for each of the three visible faces", () => {
    expect(faces.top).toHaveLength(4);
    expect(faces.left).toHaveLength(4);
    expect(faces.right).toHaveLength(4);
  });

  it("lifts the whole top face by the extrusion height", () => {
    for (const p of faces.top) expect(p.y).toBeLessThanOrEqual(base.y - 140 + 50 + 1e-9);
    // The top face's own centre sits exactly `height` above the floor cell's centre.
    const cy = faces.top.reduce((s, p) => s + p.y, 0) / 4;
    expect(cy).toBeCloseTo(base.y - 140, 9);
  });

  it("stands the side faces on the floor", () => {
    const floor = [...faces.left, ...faces.right].filter((p) => p.y >= base.y - 1e-9);
    expect(floor.length).toBeGreaterThan(0);
    expect(Math.max(...floor.map((p) => p.y))).toBeCloseTo(base.y + 50, 9);
  });

  it("splits the two side faces at the near corner", () => {
    const south = { x: base.x, y: base.y + 50 };
    expect(faces.left.some((p) => Math.abs(p.x - south.x) < 1e-9 && Math.abs(p.y - south.y) < 1e-9)).toBe(true);
    expect(faces.right.some((p) => Math.abs(p.x - south.x) < 1e-9 && Math.abs(p.y - south.y) < 1e-9)).toBe(true);
  });

  it("gives a zero-height prism a degenerate body but a real top", () => {
    const flat = prismFaces(base, 200, 100, 0);
    const cy = flat.top.reduce((s, p) => s + p.y, 0) / 4;
    expect(cy).toBeCloseTo(base.y, 9);
  });
});

describe("isoLayout", () => {
  const units = [unit("api", 0, 0, "server"), unit("db", 2, 0, "database"), unit("app", 0, 2, "client")];

  it("keeps every prism, top face included, inside the safe box", () => {
    for (const set of [units, [unit("a", 0, 0), unit("b", 5, 5)], [unit("a", 1, 4, "client"), unit("b", 4, 1, "server")]]) {
      const layout = isoLayout(set, box, reserve, labelBand);
      for (const u of set) {
        const faces = prismFaces(layout.cells[u.id], layout.tileW, layout.tileH, layout.heights[u.id]);
        const pts = [...faces.top, ...faces.left, ...faces.right];
        expect(Math.min(...pts.map((p) => p.x))).toBeGreaterThanOrEqual(box.x - 0.001);
        expect(Math.max(...pts.map((p) => p.x))).toBeLessThanOrEqual(box.x + box.width + 0.001);
        expect(Math.min(...pts.map((p) => p.y))).toBeGreaterThanOrEqual(box.y + reserve - 0.001);
        expect(Math.max(...pts.map((p) => p.y))).toBeLessThanOrEqual(
          box.y + box.height - labelBand + 0.001,
        );
      }
    }
  });

  it("scales two adjacent cells up to fill the frame instead of leaving an empty 6x6 plan", () => {
    const tight = isoLayout([unit("a", 0, 0), unit("b", 1, 0)], box, reserve, labelBand);
    const sparse = isoLayout([unit("a", 0, 0), unit("b", 5, 5)], box, reserve, labelBand);
    expect(tight.tileW).toBeGreaterThan(sparse.tileW);
  });

  it("orders units back to front, so a nearer prism overdraws a farther one", () => {
    const layout = isoLayout(units, box, reserve, labelBand);
    const depths = layout.order.map((u) => u.col + u.row);
    expect(depths).toEqual([...depths].sort((a, b) => a - b));
  });

  it("breaks depth ties deterministically rather than by input order", () => {
    const a = isoLayout([unit("z", 0, 1), unit("a", 1, 0)], box, reserve, labelBand);
    const b = isoLayout([unit("a", 1, 0), unit("z", 0, 1)], box, reserve, labelBand);
    expect(a.order.map((u) => u.id)).toEqual(b.order.map((u) => u.id));
  });

  it("gives a taller kind a taller prism", () => {
    const layout = isoLayout([unit("c", 0, 0, "client"), unit("s", 1, 0, "server")], box, reserve, labelBand);
    expect(layout.heights.s).toBeGreaterThan(layout.heights.c);
    expect(UNIT_HEIGHT.server).toBeGreaterThan(UNIT_HEIGHT.client);
  });

  it("holds the 2:1 tile aspect after fitting", () => {
    const layout = isoLayout(units, box, reserve, labelBand);
    expect(layout.tileW / layout.tileH).toBeCloseTo(TILE_ASPECT, 9);
  });
});

describe("linkAnchor", () => {
  it("attaches above the prism, not at the floor", () => {
    const anchor = linkAnchor({ x: 100, y: 500 }, 120, 60);
    expect(anchor.y).toBeLessThan(500 - 120);
    expect(anchor.x).toBe(100);
  });
});

describe("pointOnLink", () => {
  const a = { x: 0, y: 0 };
  const b = { x: 100, y: 200 };

  it("starts at a and ends at b", () => {
    expect(pointOnLink(a, b, 0)).toEqual(a);
    expect(pointOnLink(a, b, 1)).toEqual(b);
  });

  it("is linear in t", () => {
    expect(pointOnLink(a, b, 0.5)).toEqual({ x: 50, y: 100 });
  });
});
