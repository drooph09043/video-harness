import type { FlowShape } from "../../schema/visual";

export type Point = { x: number; y: number };
export type Box = { x: number; y: number; width: number; height: number };

export const NODE_SIZE: Record<FlowShape, { w: number; h: number }> = {
  box: { w: 260, h: 120 },
  rounded: { w: 260, h: 120 },
  cylinder: { w: 200, h: 150 },
  cloud: { w: 300, h: 160 },
};

/** Normalised node position -> centre in composition pixels, inset by half the node so x=0
 *  and x=1 are both fully inside the safe content box. */
export const nodeCentre = (
  node: { x: number; y: number; shape: FlowShape },
  box: Box,
): Point => {
  const { w, h } = NODE_SIZE[node.shape];
  return {
    x: box.x + w / 2 + node.x * (box.width - w),
    y: box.y + h / 2 + node.y * (box.height - h),
  };
};

/** Quadratic bezier control point: the chord midpoint displaced along the chord's left-hand
 *  normal by `curve * |chord|`. */
export const edgeControl = (a: Point, b: Point, curve: number): Point => {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  // Left-hand normal of (dx, dy) is (-dy, dx), normalised.
  const nx = -dy / len;
  const ny = dx / len;
  const bow = curve * len;
  return { x: mx + nx * bow, y: my + ny * bow };
};

/** Where the curve leaves/enters each node's bounding box, so a path never runs under a label.
 *  Ray-box intersection from the node centre toward the control point. */
const intersectBox = (
  centre: Point,
  towards: Point,
  box: { w: number; h: number },
): Point => {
  const dx = towards.x - centre.x;
  const dy = towards.y - centre.y;
  if (dx === 0 && dy === 0) return centre;
  const halfW = box.w / 2;
  const halfH = box.h / 2;
  const tx = dx !== 0 ? halfW / Math.abs(dx) : Infinity;
  const ty = dy !== 0 ? halfH / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty);
  return { x: centre.x + dx * t, y: centre.y + dy * t };
};

export const trimToNodes = (
  aCentre: Point,
  aShape: FlowShape,
  bCentre: Point,
  bShape: FlowShape,
  control: Point,
): { start: Point; end: Point } => ({
  start: intersectBox(aCentre, control, NODE_SIZE[aShape]),
  end: intersectBox(bCentre, control, NODE_SIZE[bShape]),
});

/** De Casteljau at t: (1-t)^2*A + 2(1-t)t*C + t^2*B. Used for the packet position. */
export const pointOnQuad = (a: Point, c: Point, b: Point, t: number): Point => {
  const mt = 1 - t;
  return {
    x: mt * mt * a.x + 2 * mt * t * c.x + t * t * b.x,
    y: mt * mt * a.y + 2 * mt * t * c.y + t * t * b.y,
  };
};

/** SVG path string: `M ax,ay Q cx,cy bx,by`. */
export const edgePath = (start: Point, control: Point, end: Point): string =>
  `M ${start.x},${start.y} Q ${control.x},${control.y} ${end.x},${end.y}`;

/** How far behind the packet each trail dot sits, in path parameter units. */
export const PACKET_TRAIL = [0.05, 0.1, 0.16];

/**
 * Trail sample positions behind a packet at `t`, clamped at 0 so a just-launched packet's
 * trail bunches at the edge's start rather than running backwards off it.
 */
export const packetTrailAt = (t: number): number[] =>
  PACKET_TRAIL.map((d) => Math.max(0, t - d));
