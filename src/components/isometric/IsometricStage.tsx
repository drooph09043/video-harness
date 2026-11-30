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
import type { IsoLink, IsoUnit, IsoUnitKind } from "../../schema/visual";
import {
  isoLayout,
  linkAnchor,
  pointOnLink,
  prismFaces,
  type Point,
} from "./isoGeometry";

/** Strip at the top of the safe box left clear for the kicker line and a CountPlate. */
const RESERVE_TOP = 250;
/** Room for the unit labels. Reserved *above* the diorama, because that is where the labels
 *  sit — see the label block at the bottom of this file. */
const LABEL_BAND = 130;
/** Gap between a prism's lid apex and the bottom of its label pill. */
const LABEL_LIFT = 26;
const UNIT_STAGGER = 7;
/** How far a unit drops in from above as it lands. */
const DROP_IN = 150;
const PULSE_PERIOD = 52;

type Props = {
  units: IsoUnit[];
  links: IsoLink[];
  /** unit id -> entrance frame, from `reveal unit:<id>`. */
  unitFrames?: Record<string, number>;
  /** link id -> draw-in frame, from `reveal link:<id>`. */
  linkFrames?: Record<string, number>;
  /** unit id -> pulse frames, from `emphasize unit:<id>`. */
  unitPulseFrames?: Record<string, number[]>;
  /** link id -> traffic launch frames, from `move link:<id>`. */
  linkPulseFrames?: Record<string, number[]>;
  seed: string;
  sceneDurationInFrames: number;
};

export const IsometricStage: React.FC<Props> = ({
  units,
  links,
  unitFrames = {},
  linkFrames = {},
  unitPulseFrames = {},
  linkPulseFrames = {},
  seed,
  sceneDurationInFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const brand = useBrand();
  const format = getFormatByDimensions(width, height);
  const box = getSafeContentBox(format.id);

  const layout = isoLayout(units, box, RESERVE_TOP + LABEL_BAND, 0);

  // Infrastructure reads as infrastructure when the moving parts are the ones that move: the
  // stores are neutral, the compute is primary, and what the narration points at is accent.
  const kindTone: Record<IsoUnitKind, string> = {
    client: brand.colors.muted,
    server: brand.colors.primary,
    worker: brand.colors.primary,
    queue: brand.colors.accent,
    cache: brand.colors.accent,
    database: brand.colors.muted,
  };

  const stateFor = (unit: IsoUnit, index: number) => {
    const entranceFrame = unitFrames[unit.id] ?? index * UNIT_STAGGER;
    const entrance = spring({
      frame: frame - entranceFrame,
      fps,
      config: { damping: 16, mass: 0.7 },
    });
    const pulse = maxPulse(frame, unitPulseFrames[unit.id] ?? [], fps);
    const phase = (2 * Math.PI * (hashSeed(`${seed}:${unit.id}`) % 1000)) / 1000;
    const hover = 3 * Math.sin((2 * Math.PI * frame) / (140 + 19 * index) + phase);
    return {
      opacity: interpolate(entrance, [0, 1], [0, 1]),
      dy:
        interpolate(entrance, [0, 1], [-DROP_IN, 0], { easing: Easing.out(Easing.cubic) }) +
        hover -
        14 * pulse,
      pulse,
    };
  };

  const states = new Map(layout.order.map((u, i) => [u.id, stateFor(u, i)]));

  const shift = (p: Point, dy: number): Point => ({ x: p.x, y: p.y + dy });
  const toPoints = (ps: Point[], dy: number) =>
    ps.map((p) => `${p.x},${p.y + dy}`).join(" ");

  return (
    <AbsoluteFill>
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        style={{ position: "absolute", inset: 0 }}
      >
        {/* Floor tiles under every occupied cell, so the units stand on a plan rather than
            float. Drawn first and dimly: this is the thing that says "isometric". */}
        {layout.order.map((unit) => {
          const state = states.get(unit.id)!;
          const cell = layout.cells[unit.id];
          const floor = prismFaces(cell, layout.tileW, layout.tileH, 0);
          return (
            <polygon
              key={`floor-${unit.id}`}
              points={toPoints(floor.top, 0)}
              fill="none"
              stroke={brand.colors.muted}
              strokeWidth={2}
              opacity={0.3 * state.opacity}
            />
          );
        })}

        {links.map((link) => {
          const fromCell = layout.cells[link.from];
          const toCell = layout.cells[link.to];
          if (!fromCell || !toCell) return null;
          const a = linkAnchor(fromCell, layout.heights[link.from], layout.tileH);
          const b = linkAnchor(toCell, layout.heights[link.to], layout.tileH);
          const drawFrame = linkFrames[link.id] ?? 0;
          const draw = interpolate(frame, [drawFrame, drawFrame + 12], [0, 1], {
            easing: Easing.inOut(Easing.cubic),
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          const tip = pointOnLink(a, b, draw);

          // Authored traffic if a `move link:<id>` beat said so, else a deterministic ambient
          // pulse — the flow lesson: a static topology is the slide this grammar replaces.
          const authored = linkPulseFrames[link.id];
          const launches =
            authored && authored.length
              ? authored
              : Array.from(
                  { length: Math.ceil(sceneDurationInFrames / PULSE_PERIOD) },
                  (_, i) => (hashSeed(`${seed}:${link.id}`) % PULSE_PERIOD) + i * PULSE_PERIOD,
                );

          return (
            <g key={link.id}>
              <line
                x1={a.x}
                y1={a.y}
                x2={tip.x}
                y2={tip.y}
                stroke={brand.colors.primary}
                strokeWidth={3}
                strokeLinecap="round"
                opacity={0.45}
              />
              {draw >= 1 &&
                launches.map((launch, i) => {
                  if (frame < launch || frame > launch + 22) return null;
                  const t = interpolate(frame, [launch, launch + 22], [0, 1], {
                    easing: Easing.inOut(Easing.cubic),
                    extrapolateLeft: "clamp",
                    extrapolateRight: "clamp",
                  });
                  const p = pointOnLink(a, b, t);
                  const strong = Boolean(authored && authored.length);
                  return (
                    <g key={`${link.id}-${i}`}>
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={strong ? 22 : 14}
                        fill={brand.colors.accent}
                        opacity={0.22}
                      />
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={strong ? 9 : 6}
                        fill={brand.colors.accent}
                        opacity={strong ? 1 : 0.6}
                      />
                    </g>
                  );
                })}
            </g>
          );
        })}

        {layout.order.map((unit) => {
          const state = states.get(unit.id)!;
          const cell = layout.cells[unit.id];
          const h = layout.heights[unit.id];
          const faces = prismFaces(cell, layout.tileW, layout.tileH, h);
          const tone = kindTone[unit.kind];
          const lit = 0.55 + 0.3 * state.pulse;

          return (
            <g key={unit.id} opacity={state.opacity}>
              {/* Opaque dark base under every face, then the tone on top — same lesson the
                  stack slabs learned: a bare translucent tint dissolves into a lit backdrop. */}
              <polygon points={toPoints(faces.left, state.dy)} fill={brand.colors.background} opacity={0.94} />
              <polygon points={toPoints(faces.right, state.dy)} fill={brand.colors.background} opacity={0.94} />
              <polygon points={toPoints(faces.top, state.dy)} fill={brand.colors.background} opacity={0.9} />

              <polygon points={toPoints(faces.left, state.dy)} fill={tone} opacity={0.26 + 0.2 * state.pulse} />
              <polygon points={toPoints(faces.right, state.dy)} fill={tone} opacity={0.4 + 0.2 * state.pulse} />
              <polygon points={toPoints(faces.top, state.dy)} fill={tone} opacity={lit} />

              <polygon
                points={toPoints(faces.top, state.dy)}
                fill="none"
                stroke={tone}
                strokeWidth={2 + 2 * state.pulse}
              />

              {/* Kind glyph on the lid: stacked rhombi for a store, bars for a queue, a single
                  inset rhombus for everything else. Silhouette carries most of the meaning
                  (UNIT_HEIGHT); this is the confirming detail. */}
              {unit.kind === "database" &&
                [0.34, 0.6].map((k) => {
                  const inset = prismFaces(
                    shift(cell, state.dy),
                    layout.tileW * 0.62,
                    layout.tileH * 0.62,
                    h * k,
                  );
                  return (
                    <polygon
                      key={k}
                      points={toPoints(inset.top, 0)}
                      fill="none"
                      stroke={brand.colors.foreground}
                      strokeWidth={2}
                      opacity={0.5}
                    />
                  );
                })}
              {unit.kind === "queue" &&
                [-0.3, 0, 0.3].map((k) => {
                  const bar = prismFaces(
                    { x: cell.x + k * layout.tileW * 0.5, y: cell.y + state.dy - h },
                    layout.tileW * 0.16,
                    layout.tileH * 0.16,
                    0,
                  );
                  return (
                    <polygon
                      key={k}
                      points={toPoints(bar.top, 0)}
                      fill={brand.colors.foreground}
                      opacity={0.6}
                    />
                  );
                })}
              {unit.kind !== "database" && unit.kind !== "queue" && (
                <polygon
                  points={toPoints(
                    prismFaces(shift(cell, state.dy), layout.tileW * 0.44, layout.tileH * 0.44, h)
                      .top,
                    0,
                  )}
                  fill="none"
                  stroke={brand.colors.foreground}
                  strokeWidth={2}
                  opacity={0.45}
                />
              )}
            </g>
          );
        })}
      </svg>

      {layout.order.map((unit) => {
        if (!unit.label) return null;
        const state = states.get(unit.id)!;
        const cell = layout.cells[unit.id];
        // Above the lid, not under the floor. A label at the base reads as belonging to
        // whichever prism is drawn in front of it: the first isometric render put the back
        // unit's "ASSISTANT" pill squarely on the database in front of it. Nearer prisms are
        // always *lower* on an isometric plan, so the space above a lid is the one place a
        // label can never be occluded by the units in front.
        return (
          <div
            key={`label-${unit.id}`}
            style={{
              position: "absolute",
              left: cell.x,
              top:
                cell.y +
                state.dy -
                layout.heights[unit.id] -
                layout.tileH / 2 -
                LABEL_LIFT,
              translate: "-50% -100%",
              opacity: state.opacity,
              padding: `${brand.spacing.xs / 2}px ${brand.spacing.sm}px`,
              borderRadius: 999,
              backgroundColor: `${brand.colors.background}E6`,
              border: `2px solid ${kindTone[unit.kind]}${state.pulse > 0.2 ? "FF" : "66"}`,
              fontFamily: brand.fonts.heading,
              fontWeight: 700,
              fontSize: 26,
              color: brand.colors.foreground,
              whiteSpace: "nowrap",
            }}
          >
            {unit.label}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
