import { Easing, interpolate } from "remotion";
import { hashSeed } from "../motion/camera";
import type { Vec3 } from "./orthoCamera";

/** Deterministic [0, 1) from a seed string. */
const rand01 = (seed: string): number => (hashSeed(seed) % 10_000) / 10_000;

const CLUSTER_RADIUS = 2.2;
const POINT_OFFSET = 0.9;

/** Seeded cluster centroid in [-2.2, 2.2]^3, then per-point offset in a +-0.9 cube.
 *  Deterministic: (seed, cluster, id) -> the same Vec3 on every render and every worker. */
export const pointPosition = (seed: string, cluster: string, id: string): Vec3 => {
  const centroid: Vec3 = {
    x: (rand01(`${seed}:${cluster}:cx`) * 2 - 1) * CLUSTER_RADIUS,
    y: (rand01(`${seed}:${cluster}:cy`) * 2 - 1) * CLUSTER_RADIUS,
    z: (rand01(`${seed}:${cluster}:cz`) * 2 - 1) * CLUSTER_RADIUS,
  };
  return {
    x: centroid.x + (rand01(`${seed}:${cluster}:${id}:x`) * 2 - 1) * POINT_OFFSET,
    y: centroid.y + (rand01(`${seed}:${cluster}:${id}:y`) * 2 - 1) * POINT_OFFSET,
    z: centroid.z + (rand01(`${seed}:${cluster}:${id}:z`) * 2 - 1) * POINT_OFFSET,
  };
};

/** How far filler dust spreads around its cluster centroid. Wider than POINT_OFFSET on
 *  purpose: with two centroids separated mostly in x/z, a +-0.9 ball makes the cloud a flat
 *  slab that a width-binding fit squeezes into a thin horizontal band on a 9:16 frame —
 *  measured at 352px of 1920. Only the decorative dust spreads; the named points keep their
 *  tighter offset so cluster membership, and therefore kNearest, still means something. */
const FILLER_OFFSET = 2.1;

/** Filler is stretched on y so the cloud reads as a volume in a portrait frame rather than a
 *  horizon line. x/z are already spread by the centroid separation. */
const FILLER_Y_GAIN = 1.5;

/** The procedural filler: `count` positions spread over the same cluster centroids as the
 *  named points, so filler and named points share one space. Deterministic, never mutated. */
export const fillerPositions = (
  seed: string,
  count: number,
  clusters: string[],
): Float32Array => {
  const pool = clusters.length ? clusters : ["default"];
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const cluster = pool[i % pool.length];
    const id = `filler-${i}`;
    const centroid: Vec3 = {
      x: (rand01(`${seed}:${cluster}:cx`) * 2 - 1) * CLUSTER_RADIUS,
      y: (rand01(`${seed}:${cluster}:cy`) * 2 - 1) * CLUSTER_RADIUS,
      z: (rand01(`${seed}:${cluster}:cz`) * 2 - 1) * CLUSTER_RADIUS,
    };
    out[i * 3] = centroid.x + (rand01(`${seed}:${cluster}:${id}:x`) * 2 - 1) * FILLER_OFFSET;
    out[i * 3 + 1] =
      centroid.y + (rand01(`${seed}:${cluster}:${id}:y`) * 2 - 1) * FILLER_OFFSET * FILLER_Y_GAIN;
    out[i * 3 + 2] = centroid.z + (rand01(`${seed}:${cluster}:${id}:z`) * 2 - 1) * FILLER_OFFSET;
  }
  return out;
};

export type OrbKey = { frame: number; target: Vec3 };

export const ORB_FRAMES = 24;

const ORB_IDLE_COMPONENTS = [
  { period: 190, amp: 0.35, phaseKey: ":oa" },
  { period: 250, amp: 0.35, phaseKey: ":ob" },
  { period: 310, amp: 0.35, phaseKey: ":oc" },
];

const orbIdlePath = (frame: number, seed: string): Vec3 => {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const c of ORB_IDLE_COMPONENTS) {
    const phase = (2 * Math.PI * (hashSeed(seed + c.phaseKey) % 1000)) / 1000;
    const theta = (2 * Math.PI * frame) / c.period + phase;
    x += c.amp * Math.sin(theta);
    y += c.amp * Math.sin(theta + 1.3);
    z += c.amp * Math.sin(theta + 2.6);
  }
  return { x, y, z };
};

const lerpVec3 = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: interpolate(t, [0, 1], [a.x, b.x]),
  y: interpolate(t, [0, 1], [a.y, b.y]),
  z: interpolate(t, [0, 1], [a.z, b.z]),
});

/** The query orb's world position: the same keyframe-and-ease shape as cameraStateAt, over
 *  world-space targets instead of CameraTargets. Between keys it holds; across a key it eases
 *  Easing.inOut(Easing.cubic) over ORB_FRAMES. With no keys at all, a seeded idle drift. */
export const orbStateAt = (
  frame: number,
  keys: OrbKey[],
  opts: { seed: string; sceneDurationInFrames: number },
): Vec3 => {
  if (!keys.length) return orbIdlePath(frame, opts.seed);

  const sorted = [...keys].sort((a, b) => a.frame - b.frame);
  const deduped: OrbKey[] = [];
  for (const key of sorted) {
    if (deduped.length && deduped[deduped.length - 1].frame === key.frame) {
      deduped[deduped.length - 1] = key;
    } else {
      deduped.push(key);
    }
  }

  const origin: Vec3 = orbIdlePath(0, opts.seed);
  let prevTarget = origin;
  for (let i = 0; i < deduped.length; i++) {
    const key = deduped[i];
    if (frame < key.frame) return prevTarget;
    if (frame < key.frame + ORB_FRAMES) {
      const t = Easing.inOut(Easing.cubic)(
        Math.min(Math.max((frame - key.frame) / ORB_FRAMES, 0), 1),
      );
      return lerpVec3(prevTarget, key.target, t);
    }
    prevTarget = key.target;
  }
  return prevTarget;
};

export type PositionedPoint = { id: string; position: Vec3 };

/** The k named points nearest `orb`, by plain Euclidean distance. */
export const kNearest = (orb: Vec3, points: PositionedPoint[], k: number): string[] => {
  const withDist = points.map((p) => ({
    id: p.id,
    d2:
      (p.position.x - orb.x) ** 2 + (p.position.y - orb.y) ** 2 + (p.position.z - orb.z) ** 2,
  }));
  withDist.sort((a, b) => a.d2 - b.d2);
  return withDist.slice(0, k).map((p) => p.id);
};
