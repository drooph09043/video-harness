import type { IsoUnit, IsoUnitKind } from "../../schema/visual";

/**
 * Pure projection and layout for the `isometric` visual mode — Phase 3 §6.2.
 *
 * Deviation from the spec, stated plainly: §6.2 describes an R3F diorama reusing
 * `orthoCameraFrom`/`projectToScreen` from §3.2. This is a 2D analytic isometric projection in
 * SVG instead. The reason is the one §6.2 itself gives for deferring the mode — "the expensive
 * part is not the camera, it is the modelling" — which is just as true in R3F, plus R3F brings
 * a per-frame WebGL pass whose render cost under Remotion's parallel workers is still the
 * phase's largest open risk (§8 open question 1). A 2:1 isometric prism is four polygons; it
 * costs nothing, renders identically on every worker, and is exactly testable. If the diorama
 * later needs real depth-of-field or lighting, that is the moment to move it to R3F.
 */

export type Point = { x: number; y: number };
export type Box = { x: number; y: number; width: number; height: number };

/** Classic 2:1 isometric: a tile is twice as wide as it is tall. */
export const TILE_ASPECT = 2;

/**
 * Extrusion height per unit kind, in tile-height units. This is the whole of the "art direction
 * per unit type" §6.2 flagged as expensive: silhouette (height) plus a top-face glyph, rather
 * than modelled geometry. A short wide slab reads as a client, a tall box as a server, a
 * stack of discs as a database. It is restrained on purpose and is the first thing to revisit
 * if the mode ever earns more investment.
 */
export const UNIT_HEIGHT: Record<IsoUnitKind, number> = {
  client: 0.55,
  queue: 0.7,
  cache: 0.9,
  worker: 1.15,
  database: 1.35,
  server: 1.6,
};

/** Cell centre in unit-tile space, before fitting. x grows right-and-down with col, left-and-down
 *  with row — the standard isometric basis. */
export const isoProject = (col: number, row: number, tileW: number, tileH: number): Point => ({
  x: ((col - row) * tileW) / 2,
  y: ((col + row) * tileH) / 2,
});

export type PrismFaces = { top: Point[]; left: Point[]; right: Point[] };

/**
 * The four-polygon prism standing on the cell centred at `base`.
 *
 * `height` is in pixels. The top face is the cell rhombus lifted by `height`; the left and
 * right faces are the two front edges extruded down to the floor. The two back edges are never
 * visible on a convex prism, so they are not emitted.
 */
export const prismFaces = (
  base: Point,
  tileW: number,
  tileH: number,
  height: number,
): PrismFaces => {
  const hw = tileW / 2;
  const hh = tileH / 2;
  const lift = (p: Point): Point => ({ x: p.x, y: p.y - height });

  const north = { x: base.x, y: base.y - hh };
  const east = { x: base.x + hw, y: base.y };
  const south = { x: base.x, y: base.y + hh };
  const west = { x: base.x - hw, y: base.y };

  return {
    top: [lift(north), lift(east), lift(south), lift(west)],
    left: [lift(west), lift(south), south, west],
    right: [lift(south), lift(east), east, south],
  };
};

export type IsoLayout = {
  tileW: number;
  tileH: number;
  /** Screen position of cell (0,0)'s centre. */
  origin: Point;
  /** Unit id -> floor-cell centre in screen pixels. */
  cells: Record<string, Point>;
  /** Unit id -> extrusion height in pixels. */
  heights: Record<string, number>;
  /** Painter's order: units sorted back-to-front, so a nearer prism overdraws a farther one. */
  order: IsoUnit[];
};

/**
 * Fits the whole diorama — including every prism's full height and the label band under the
 * lowest one — inside the safe content box below `reserveTop`.
 *
 * The scale is derived from the content's own bounds rather than from the 6x6 cell grid the
 * schema allows, so two units sitting in adjacent cells fill the frame instead of hiding in one
 * corner of an empty plan.
 */
export const isoLayout = (
  units: IsoUnit[],
  box: Box,
  reserveTop: number,
  labelBand: number,
): IsoLayout => {
  // Measure at unit scale first.
  const tw = 1;
  const th = tw / TILE_ASPECT;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const unit of units) {
    const p = isoProject(unit.col, unit.row, tw, th);
    const h = UNIT_HEIGHT[unit.kind] * th;
    minX = Math.min(minX, p.x - tw / 2);
    maxX = Math.max(maxX, p.x + tw / 2);
    minY = Math.min(minY, p.y - th / 2 - h);
    maxY = Math.max(maxY, p.y + th / 2);
  }
  const spanX = Math.max(maxX - minX, 1e-6);
  const spanY = Math.max(maxY - minY, 1e-6);

  const availableW = box.width;
  const availableH = box.height - reserveTop - labelBand;
  const scale = Math.min(availableW / spanX, availableH / spanY);

  const tileW = tw * scale;
  const tileH = th * scale;

  // Centre the scaled bounds in the available area.
  const originX = box.x + (availableW - spanX * scale) / 2 - minX * scale;
  const originY = box.y + reserveTop + (availableH - spanY * scale) / 2 - minY * scale;
  const origin = { x: originX, y: originY };

  const cells: Record<string, Point> = {};
  const heights: Record<string, number> = {};
  for (const unit of units) {
    const p = isoProject(unit.col, unit.row, tileW, tileH);
    cells[unit.id] = { x: origin.x + p.x, y: origin.y + p.y };
    heights[unit.id] = UNIT_HEIGHT[unit.kind] * tileH;
  }

  // Larger (col + row) is nearer the viewer and must draw last; ties break on col so the
  // ordering is total and therefore stable across renders.
  const order = [...units].sort(
    (a, b) => a.col + a.row - (b.col + b.row) || a.col - b.col || a.id.localeCompare(b.id),
  );

  return { tileW, tileH, origin, cells, heights, order };
};

/** Where a link attaches to a unit: the top-face centre, so a cable runs between the tops of
 *  two prisms rather than through the floor. */
export const linkAnchor = (cell: Point, height: number, tileH: number): Point => ({
  x: cell.x,
  y: cell.y - height - tileH / 2,
});

/** Point along a link at parameter t, used by the travelling pulse. Straight line — a diorama's
 *  cables are short and a bow would read as a mistake at this scale. */
export const pointOnLink = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
