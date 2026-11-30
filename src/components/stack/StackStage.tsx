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
import type { StackLayer } from "../../schema/visual";
import { liftOffset, slabFaces, stackLayout } from "./stackGeometry";

/** Strip at the top of the safe box left clear for the kicker line and a CountPlate. */
const RESERVE_TOP = 250;
const LAYER_STAGGER = 9;
/** How far a slab starts below its resting place when it slides in. */
const SLIDE_IN = 170;
/** How far the un-emphasized slabs dim when one is lifted. */
const DIM_TO = 0.42;

type Props = {
  layers: StackLayer[];
  projection: "oblique" | "flat";
  /** layer id -> entrance frame, from `reveal layer:<id>`. Missing ids fall back to their
   *  index * LAYER_STAGGER slot, so a beat-less stack still assembles itself. */
  layerFrames?: Record<string, number>;
  /** layer id -> lift frames, from `emphasize layer:<id>`. */
  layerPulseFrames?: Record<string, number[]>;
  seed: string;
};

/**
 * Two to five labelled slabs read top-down as an architecture diagram — Phase 3 §6.1.
 *
 * `reveal layer:<id>` slides its slab up into the stack and it settles; `emphasize layer:<id>`
 * pulls that slab out along the depth axis and dims the rest. Geometry is in stackGeometry.ts,
 * tested there; this file is presentation only.
 *
 * What §6.1 deferred was *camera push between layers*, which needs CAMERA_TARGETS to gain an
 * element vocabulary — a change to a contract three storyboards depend on. That is still not
 * done, and is still out of scope: the lift substitutes for it, and reads as "this layer" with
 * no change to the camera contract.
 *
 * On amplitude: a slab is ~790x200px, so a slide-in or a lift moves several percent of the
 * frame and is visible to score.py in a way a thin-stroke diagram is not. There is no
 * terminal-style backdrop here; the slabs themselves are the large-area device, and `stack` is
 * deliberately *not* in rules.ts's DEPTH_EXEMPT_MODES so `depthField: "off"` still warns.
 */
export const StackStage: React.FC<Props> = ({
  layers,
  projection,
  layerFrames = {},
  layerPulseFrames = {},
  seed,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const brand = useBrand();
  const format = getFormatByDimensions(width, height);
  const box = getSafeContentBox(format.id);

  const layout = stackLayout(layers.length, box, projection, RESERVE_TOP);

  const toneColor = (tone: StackLayer["tone"]) =>
    tone === "primary"
      ? brand.colors.primary
      : tone === "accent"
        ? brand.colors.accent
        : brand.colors.muted;

  const pulses = layers.map((l) => maxPulse(frame, layerPulseFrames[l.id] ?? [], fps));
  const anyLifted = Math.max(0, ...pulses);

  const states = layers.map((layer, i) => {
    const entranceFrame = layerFrames[layer.id] ?? i * LAYER_STAGGER;
    const entrance = spring({
      frame: frame - entranceFrame,
      fps,
      config: { damping: 15, mass: 0.7 },
    });
    const pulse = pulses[i];
    const lift = liftOffset(pulse);
    // Each slab breathes on its own phase so a settled stack is never perfectly still.
    const breathPhase = (2 * Math.PI * (hashSeed(`${seed}:${layer.id}`) % 1000)) / 1000;
    const breathe = 3.5 * Math.sin((2 * Math.PI * frame) / (170 + 23 * i) + breathPhase);
    return {
      layer,
      slab: layout.slabs[i],
      opacity:
        interpolate(entrance, [0, 1], [0, 1]) *
        interpolate(anyLifted - pulse, [0, 1], [1, DIM_TO], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        }),
      offsetX: lift.x + breathe,
      offsetY: lift.y + interpolate(entrance, [0, 1], [SLIDE_IN, 0], { easing: Easing.out(Easing.cubic) }),
      pulse,
    };
  });

  return (
    <AbsoluteFill>
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        style={{ position: "absolute", inset: 0 }}
      >
        {states.map(({ layer, slab, opacity, offsetX, offsetY, pulse }) => {
          const faces = slabFaces(slab, layout);
          if (!faces.top.length) return null;
          const color = toneColor(layer.tone);
          const points = (ps: { x: number; y: number }[]) =>
            ps.map((p) => `${p.x + offsetX},${p.y + offsetY}`).join(" ");
          return (
            <g key={layer.id} opacity={opacity}>
              {/* Lid is lighter than the front face and the right-hand face darker, which is
                  the whole of the shading model — enough to read as a solid, cheap enough to
                  stay a flat fill at every brand. */}
              <polygon
                points={points(faces.top)}
                fill={brand.colors.background}
                opacity={0.85}
              />
              <polygon points={points(faces.top)} fill={color} opacity={0.45 + 0.3 * pulse} />
              <polygon
                points={points(faces.side)}
                fill={brand.colors.background}
                opacity={0.92}
              />
              <polygon points={points(faces.side)} fill={color} opacity={0.26 + 0.2 * pulse} />
            </g>
          );
        })}
      </svg>

      {states.map(({ layer, slab, opacity, offsetX, offsetY, pulse }) => {
        const color = toneColor(layer.tone);
        return (
          <div
            key={layer.id}
            style={{
              position: "absolute",
              left: slab.x + offsetX,
              top: slab.y + offsetY,
              width: layout.width,
              height: layout.slabHeight,
              boxSizing: "border-box",
              opacity,
              padding: `0 ${brand.spacing.md}px`,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              // An opaque dark base *under* the tone tint, not a bare translucent tint. The
              // first stack render measured well and read badly: over BeatSweepBackdrop's lit
              // washes a `${color}2E` fill let the neutral slabs disappear into the backdrop.
              // Same fix, same reason, as the terminal card's own near-opaque fill.
              backgroundColor: `${brand.colors.background}E6`,
              border: `3px solid ${color}`,
              boxShadow: `0 0 ${20 + 54 * pulse}px ${color}${pulse > 0.2 ? "99" : "44"}`,
            }}
          >
            {/* The tone tint rides on top of the dark base rather than replacing it. */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                backgroundColor: `${color}2E`,
                pointerEvents: "none",
              }}
            />
            <span
              style={{
                position: "relative",
                fontFamily: brand.fonts.heading,
                fontWeight: 700,
                fontSize: 44,
                color: brand.colors.foreground,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {layer.label}
            </span>
            {layer.sublabel && (
              <span
                style={{
                  position: "relative",
                  marginTop: brand.spacing.xs,
                  fontFamily: brand.fonts.body,
                  fontSize: 26,
                  color: brand.colors.muted,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {layer.sublabel}
              </span>
            )}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
