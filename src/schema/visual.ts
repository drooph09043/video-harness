import { z } from "zod";

export const visualModeSchema = z.enum([
  "character",
  "dialogue",
  "motion",
  "chart",
  "3d",
  "diagram",
  "product",
  "broll",
  "text",
  "flow",
  "vector-space",
  "stack",
  "isometric",
  "terminal",
]);
export type VisualMode = z.infer<typeof visualModeSchema>;

/** Shared id shape for every addressable element the grammar-pack modes introduce. Lowercase
 *  so a beat address is case-insensitive in practice, hyphenated so ids read in a diff. */
const elementIdSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]*$/)
  .max(24);

// Optional illustrated environment plate behind the subject — see the `visual-world` skill
// and `/gemini-asset` command. A generated image or short looping clip, never required:
// omit it and the scene falls back to a flat brand-color background like before.
const generatedBackground = {
  backgroundAssetPath: z.string().optional(),
  backgroundTreatment: z.enum(["still", "ken-burns", "loop"]).default("still"),
  /** "auto" renders the procedural depth/parallax field behind this scene's content (see
   *  src/components/motion/ParallaxField.tsx); "off" leaves far/mid empty. */
  depthField: z.enum(["auto", "off"]).default("auto"),
};

const characterVisual = z.object({
  mode: z.literal("character"),
  framing: z.enum(["full", "medium", "closeup"]).default("medium"),
  ...generatedBackground,
});

const dialogueVisual = z.object({
  mode: z.literal("dialogue"),
  shot: z.enum(["two-shot", "reverse-shot", "reaction"]).default("two-shot"),
  ...generatedBackground,
});

const motionVisual = z.object({
  mode: z.literal("motion"),
  template: z.enum([
    "kinetic-title",
    "title-card",
    "lower-third",
    "icon-stack",
  ]),
  ...generatedBackground,
});

const chartVisual = z.object({
  mode: z.literal("chart"),
  chartType: z.enum(["bar", "line", "counter"]),
  data: z.array(z.object({ label: z.string(), value: z.number() })).optional(),
  csvPath: z.string().optional(),
  annotations: z.array(z.string()).default([]),
  depthField: z.enum(["auto", "off"]).default("auto"),
});

const threeDVisual = z.object({
  mode: z.literal("3d"),
  source: z.enum(["live", "prerendered"]),
  assetPath: z.string().optional(),
  cameraPreset: z.enum(["orbit", "dolly", "push-in"]).default("orbit"),
  lightingPreset: z.string().default("studio"),
});

const diagramVisual = z.object({
  mode: z.literal("diagram"),
  manimScript: z.string(),
});

const productVisual = z.object({
  mode: z.literal("product"),
  assetPath: z.string(),
  shotType: z.enum(["hero", "turntable", "feature-callout"]).default("hero"),
});

const brollVisual = z.object({
  mode: z.literal("broll"),
  assetPath: z.string(),
  treatment: z.enum(["cut", "ken-burns"]).default("cut"),
});

const textVisual = z.object({
  mode: z.literal("text"),
  background: z.enum(["solid", "gradient", "image"]).default("solid"),
  backgroundAssetPath: z.string().optional(),
  depthField: z.enum(["auto", "off"]).default("auto"),
});

export const flowShapeSchema = z.enum(["box", "rounded", "cylinder", "cloud"]);
export type FlowShape = z.infer<typeof flowShapeSchema>;

const flowNodeSchema = z.object({
  id: elementIdSchema,
  label: z.string().max(24),
  /** Normalised position in the format's safe content box: 0 = left/top edge of the box,
   *  1 = right/bottom edge. Inset by half the node's own size so a node at 0 or 1 is fully
   *  inside (see flowGeometry.ts). Never pixels — the same storyboard must lay out at every
   *  aspect ratio. */
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  shape: flowShapeSchema.default("rounded"),
  /** Brand token role, never a hex colour. */
  tone: z.enum(["neutral", "primary", "accent"]).default("neutral"),
});
export type FlowNode = z.infer<typeof flowNodeSchema>;

const flowEdgeSchema = z.object({
  id: elementIdSchema,
  from: elementIdSchema,
  to: elementIdSchema,
  /** Signed perpendicular bow of the quadratic bezier, as a fraction of the chord length. 0 is
   *  a straight line; sign picks which side it bows to. */
  curve: z.number().min(-1).max(1).default(0.25),
  /** Rides with the packet, e.g. "GET", "200 OK". Short by construction. */
  packetLabel: z.string().max(16).optional(),
  /** Colour + resting line style only; direction is always from -> to. A response is authored
   *  as its own edge with from/to reversed. */
  kind: z.enum(["request", "response"]).default("request"),
});
export type FlowEdge = z.infer<typeof flowEdgeSchema>;

const flowVisual = z.object({
  mode: z.literal("flow"),
  nodes: z.array(flowNodeSchema).min(2).max(6),
  edges: z.array(flowEdgeSchema).min(1).max(6),
  /** Optional status pill. Appears on the arrival of a packet on any kind: "response" edge and
   *  holds to the end of the scene. */
  status: z
    .object({ code: z.string().max(8), label: z.string().max(20).optional() })
    .optional(),
  ...generatedBackground,
});

const vectorPointSchema = z.object({
  id: elementIdSchema,
  /** Optional. An unlabelled point is just a neighbour in the cloud. */
  label: z.string().max(24).optional(),
  /** Points sharing a cluster get positions near a common seeded centroid. */
  cluster: z.string().max(24).default("default"),
});
export type VectorPoint = z.infer<typeof vectorPointSchema>;

const vectorSpaceVisual = z.object({
  mode: z.literal("vector-space"),
  /** The addressable points. Everything else in the cloud is procedural filler. */
  points: z.array(vectorPointSchema).max(8).default([]),
  /** Procedural filler points, so the cloud reads as a space and not as four dots. */
  cloudCount: z.number().int().min(60).max(600).default(260),
  /** How many of the named points glow as the query's nearest neighbours. */
  k: z.number().int().min(1).max(5).default(3),
  query: z.object({ label: z.string().max(24).optional() }).default({}),
  depthField: z.enum(["auto", "off"]).default("auto"),
});

// --- The three modes the Phase 3 spec deferred (§6), built in the §6 follow-up. Each one now
// has a renderer case in SceneVisual.tsx; the shared "no renderer yet" error is gone from
// rules.ts and replaced by per-mode structural checks.

const stackLayerSchema = z.object({
  id: elementIdSchema,
  label: z.string().max(28),
  sublabel: z.string().max(40).optional(),
  tone: z.enum(["neutral", "primary", "accent"]).default("neutral"),
});
export type StackLayer = z.infer<typeof stackLayerSchema>;

const stackVisual = z.object({
  mode: z.literal("stack"),
  layers: z.array(stackLayerSchema).min(2).max(5),
  projection: z.enum(["oblique", "flat"]).default("oblique"),
  ...generatedBackground,
});

export const isoUnitKindSchema = z.enum([
  "server",
  "database",
  "queue",
  "client",
  "cache",
  "worker",
]);
export type IsoUnitKind = z.infer<typeof isoUnitKindSchema>;

const isoUnitSchema = z.object({
  id: elementIdSchema,
  label: z.string().max(24).optional(),
  kind: isoUnitKindSchema,
  /** Cell on the isometric floor plan. */
  col: z.number().int().min(0).max(5),
  row: z.number().int().min(0).max(5),
});
export type IsoUnit = z.infer<typeof isoUnitSchema>;

const isoLinkSchema = z.object({
  id: elementIdSchema,
  from: elementIdSchema,
  to: elementIdSchema,
});
export type IsoLink = z.infer<typeof isoLinkSchema>;

const isometricVisual = z.object({
  mode: z.literal("isometric"),
  units: z.array(isoUnitSchema).min(2).max(8),
  links: z.array(isoLinkSchema).max(10).default([]),
  ...generatedBackground,
});

export const terminalLineKindSchema = z.enum(["prompt", "output", "comment", "error"]);
export type TerminalLineKind = z.infer<typeof terminalLineKindSchema>;

const terminalLineSchema = z.object({
  id: elementIdSchema,
  /** Capped so a line fits the card's monospace column at 9:16 without wrapping — the
   *  highlight boxes are positioned by character index, which only holds on one visual line. */
  text: z.string().max(72),
  kind: terminalLineKindSchema.default("output"),
});
export type TerminalLine = z.infer<typeof terminalLineSchema>;

const terminalHighlightSchema = z.object({
  id: elementIdSchema,
  line: elementIdSchema,
  /** Character range within that line, [from, to). */
  from: z.number().int().min(0),
  to: z.number().int().min(1),
});
export type TerminalHighlight = z.infer<typeof terminalHighlightSchema>;

const terminalVisual = z.object({
  mode: z.literal("terminal"),
  lines: z.array(terminalLineSchema).min(1).max(12),
  highlights: z.array(terminalHighlightSchema).max(6).default([]),
  typeSpeedCps: z.number().min(8).max(80).default(28),
  /** The window-chrome label beside the traffic lights, e.g. "request", "server". */
  title: z.string().max(24).default("request"),
  ...generatedBackground,
});

export const visualSchema = z.discriminatedUnion("mode", [
  characterVisual,
  dialogueVisual,
  motionVisual,
  chartVisual,
  threeDVisual,
  diagramVisual,
  productVisual,
  brollVisual,
  textVisual,
  flowVisual,
  vectorSpaceVisual,
  stackVisual,
  isometricVisual,
  terminalVisual,
]);
export type Visual = z.infer<typeof visualSchema>;
