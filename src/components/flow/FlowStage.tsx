import React from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { useBrand } from "../brand/BrandContext";
import { getFormatByDimensions, getSafeContentBox } from "../../formats";
import { hashSeed } from "../motion/camera";
import { maxPulse } from "../motion/beatPulse";
import type { FlowEdge, FlowNode } from "../../schema/visual";
import { edgeControl, edgePath, nodeCentre, pointOnQuad, trimToNodes, packetTrailAt } from "./flowGeometry";

const NODE_STAGGER = 6;
const EDGE_DRAW_FRAMES = 12;
const PACKET_FRAMES = 20;
const AMBIENT_PERIOD = 54;

type Props = {
  nodes: FlowNode[];
  edges: FlowEdge[];
  status?: { code: string; label?: string };
  /** node id -> entrance frame, from `reveal node:<id>` beats. Missing ids fall back to their
   *  index * NODE_STAGGER slot. */
  nodeFrames?: Record<string, number>;
  /** edge id -> path draw-in frame, from `reveal edge:<id>`. Missing = drawn from frame 0. */
  edgeFrames?: Record<string, number>;
  /** edge id -> authored packet launch frames, from `move edge:<id>` beats. An edge with no
   *  entry here gets ambient traffic instead (see §2.8 of the spec). */
  packetFrames?: Record<string, number[]>;
  /** node id -> pulse frames, from `emphasize node:<id>`. */
  nodePulseFrames?: Record<string, number[]>;
  /** Deterministic — `${episodeSlug}:${sceneId}`, same value SceneVisual passes to CameraStage. */
  seed: string;
  sceneDurationInFrames: number;
};

/** Authored launches if any were given, else a deterministic ambient schedule — one packet
 *  every AMBIENT_PERIOD frames, phase-offset per edge so edges don't all fire in lockstep. */
const launchesFor = (
  edgeId: string,
  authored: number[] | undefined,
  seed: string,
  sceneDurationInFrames: number,
): number[] => {
  if (authored && authored.length) return authored;
  const phase = hashSeed(`${seed}:${edgeId}`) % AMBIENT_PERIOD;
  const launches: number[] = [];
  for (let f = phase; f < sceneDurationInFrames; f += AMBIENT_PERIOD) {
    launches.push(f);
  }
  return launches;
};

export const FlowStage: React.FC<Props> = ({
  nodes,
  edges,
  status,
  nodeFrames = {},
  edgeFrames = {},
  packetFrames = {},
  nodePulseFrames = {},
  seed,
  sceneDurationInFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const brand = useBrand();
  const format = getFormatByDimensions(width, height);
  const box = getSafeContentBox(format.id);
  const { safeArea } = format;

  const centres = new Map(nodes.map((n) => [n.id, nodeCentre(n, box)]));
  const toneColor = (tone: FlowNode["tone"]) =>
    tone === "primary"
      ? brand.colors.primary
      : tone === "accent"
        ? brand.colors.accent
        : brand.colors.muted;

  const allLaunches = edges.map((edge) => ({
    edge,
    launches: launchesFor(edge.id, packetFrames[edge.id], seed, sceneDurationInFrames),
  }));

  const statusArrivalFrame = status
    ? Math.min(
        ...allLaunches
          .filter(({ edge }) => edge.kind === "response")
          .flatMap(({ launches }) => launches.map((l) => l + PACKET_FRAMES)),
        Infinity,
      )
    : Infinity;

  return (
    <AbsoluteFill>
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        style={{ position: "absolute", inset: 0 }}
      >
        {edges.map((edge) => {
          const a = centres.get(edge.from);
          const b = centres.get(edge.to);
          if (!a || !b) return null;
          const aNode = nodes.find((n) => n.id === edge.from)!;
          const bNode = nodes.find((n) => n.id === edge.to)!;
          const control = edgeControl(a, b, edge.curve);
          const { start, end } = trimToNodes(a, aNode.shape, b, bNode.shape, control);
          const path = edgePath(start, control, end);
          const drawFrame = edgeFrames[edge.id] ?? 0;
          const drawProgress = interpolate(frame, [drawFrame, drawFrame + EDGE_DRAW_FRAMES], [0, 1], {
            easing: Easing.inOut(Easing.cubic),
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          const color = edge.kind === "response" ? brand.colors.accent : brand.colors.primary;
          const pathLength = 2000;
          // A drawn-in edge then marches: a faint continuous rail with dashes travelling along
          // it. The reference prototype's cheapest motion device, and the one that keeps a flow
          // scene off score.py's static/novelty flags between packet launches.
          const drawn = drawProgress >= 1;
          return (
            <g key={edge.id}>
              <path
                d={path}
                fill="none"
                stroke={color}
                strokeWidth={4}
                strokeDasharray={pathLength}
                strokeDashoffset={pathLength * (1 - drawProgress)}
                opacity={0.35}
              />
              {drawn && (
                <path
                  d={path}
                  fill="none"
                  stroke={color}
                  strokeWidth={4}
                  strokeLinecap="round"
                  strokeDasharray="14 26"
                  strokeDashoffset={-frame * 2.2}
                  opacity={0.9}
                />
              )}
            </g>
          );
        })}

        {allLaunches.map(({ edge, launches }) => {
          const a = centres.get(edge.from);
          const b = centres.get(edge.to);
          if (!a || !b) return null;
          const aNode = nodes.find((n) => n.id === edge.from)!;
          const bNode = nodes.find((n) => n.id === edge.to)!;
          const control = edgeControl(a, b, edge.curve);
          const { start, end } = trimToNodes(a, aNode.shape, b, bNode.shape, control);
          const isAmbient = !(packetFrames[edge.id] && packetFrames[edge.id].length);
          return launches.map((launch, i) => {
            if (frame < launch || frame > launch + PACKET_FRAMES) return null;
            const t = interpolate(frame, [launch, launch + PACKET_FRAMES], [0, 1], {
              easing: Easing.inOut(Easing.cubic),
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            });
            const p = pointOnQuad(start, control, end, t);
            const color = edge.kind === "response" ? brand.colors.accent : brand.colors.primary;
            const r = isAmbient ? 7 : 13;
            // The chip is what makes a packet readable as "this verb travelling", rather than
            // an anonymous dot — spec §2.4. Width is estimated from the label length because
            // SVG cannot measure text before layout; the label is capped at 16 chars.
            const label = isAmbient ? undefined : edge.packetLabel;
            const chipW = label ? label.length * 13 + 26 : 0;
            return (
              <g key={`${edge.id}-${i}`}>
                {packetTrailAt(t).map((ts, ti) => {
                  const tp = pointOnQuad(start, control, end, ts);
                  return (
                    <circle
                      key={ti}
                      cx={tp.x}
                      cy={tp.y}
                      r={r * (0.7 - ti * 0.15)}
                      fill={color}
                      opacity={(isAmbient ? 0.3 : 0.55) * (1 - ti * 0.3)}
                    />
                  );
                })}
                <circle cx={p.x} cy={p.y} r={r * 2.6} fill={color} opacity={isAmbient ? 0.14 : 0.26} />
                <circle cx={p.x} cy={p.y} r={r} fill={color} opacity={isAmbient ? 0.45 : 1} />
                {label && (
                  <>
                    <rect
                      x={p.x + 18}
                      y={p.y - 17}
                      width={chipW}
                      height={34}
                      rx={17}
                      fill={brand.colors.background}
                      stroke={color}
                      strokeWidth={2}
                      opacity={0.95}
                    />
                    <text
                      x={p.x + 18 + chipW / 2}
                      y={p.y + 6}
                      textAnchor="middle"
                      fill={color}
                      style={{
                        fontFamily: brand.fonts.body,
                        fontSize: 20,
                        fontWeight: 700,
                        letterSpacing: 1,
                      }}
                    >
                      {label}
                    </text>
                  </>
                )}
              </g>
            );
          });
        })}
      </svg>

      {nodes.map((node, i) => {
        const centre = centres.get(node.id)!;
        const entranceFrame = nodeFrames[node.id] ?? i * NODE_STAGGER;
        const entrance = spring({
          frame: frame - entranceFrame,
          fps,
          config: { damping: 14, mass: 0.6 },
        });
        const pulse = maxPulse(frame, nodePulseFrames[node.id] ?? [], fps);
        const breathPeriod = [150, 190, 230][i % 3];
        const breathPhase = (2 * Math.PI * (hashSeed(`${seed}:${node.id}:p`) % 1000)) / 1000;
        const breathe = 0.012 * Math.sin((2 * Math.PI * frame) / breathPeriod + breathPhase);
        const scale = interpolate(entrance, [0, 1], [0.7, 1]) * (1 + breathe + 0.1 * pulse);
        const opacity = interpolate(entrance, [0, 1], [0, 1]);
        return (
          <div
            key={node.id}
            style={{
              position: "absolute",
              left: centre.x,
              top: centre.y,
              translate: "-50% -50%",
              scale,
              opacity,
              minWidth: 200,
              padding: `${brand.spacing.sm}px ${brand.spacing.md}px`,
              borderRadius: node.shape === "box" ? 8 : node.shape === "cloud" ? 48 : 16,
              // A tinted fill rather than the page background: at score.py's 32x18 thumbnail an
              // outlined card on near-black is indistinguishable from an empty frame.
              backgroundColor: `${toneColor(node.tone)}26`,
              border: `3px solid ${toneColor(node.tone)}`,
              boxShadow: `0 0 ${24 + 36 * pulse}px ${toneColor(node.tone)}${pulse > 0.2 ? "99" : "55"}`,
              textAlign: "center",
            }}
          >
            <div
              style={{
                position: "absolute",
                inset: -6,
                borderRadius: "inherit",
                border: `2px solid ${toneColor(node.tone)}`,
                opacity: pulse,
              }}
            />
            <span
              style={{
                fontFamily: brand.fonts.heading,
                fontWeight: 700,
                fontSize: 24,
                color: brand.colors.foreground,
              }}
            >
              {node.label}
            </span>
          </div>
        );
      })}

      {status && frame >= statusArrivalFrame && (
        <div
          style={{
            position: "absolute",
            top: box.y,
            right: safeArea.right,
            backgroundColor: brand.colors.accent,
            color: brand.colors.background,
            fontFamily: brand.fonts.heading,
            fontWeight: 700,
            fontSize: 22,
            padding: `${brand.spacing.xs}px ${brand.spacing.sm}px`,
            borderRadius: 8,
            opacity: interpolate(
              frame,
              [statusArrivalFrame, statusArrivalFrame + 8],
              [0, 1],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
            ),
          }}
        >
          {status.code}
          {status.label ? ` ${status.label}` : ""}
        </div>
      )}
    </AbsoluteFill>
  );
};
