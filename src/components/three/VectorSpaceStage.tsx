import React, { useMemo } from "react";
import * as THREE from "three";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";
import { cameraBounds, cameraStateAt, idleOffset, type CameraKey } from "../motion/camera";
import { getFormatByDimensions } from "../../formats";
import { maxPulse } from "../motion/beatPulse";
import { EYE, fitContent, orthoCameraFrom, projectToScreen, type Vec3 } from "./orthoCamera";
import {
  fillerPositions,
  kNearest,
  orbStateAt,
  pointPosition,
  type OrbKey,
  type PositionedPoint,
} from "./vectorCloud";
import type { VectorPoint } from "../../schema/visual";

type Props = {
  points: VectorPoint[];
  cloudCount: number;
  k: number;
  queryLabel?: string;
  cameraKeys: CameraKey[];
  orbKeys: OrbKey[];
  /** point id -> reveal frame, from `reveal point:<id>` beats. Missing = visible from frame 0. */
  pointRevealFrames?: Record<string, number>;
  /** point id -> pulse frames, from `emphasize point:<id>` beats. */
  pointPulseFrames?: Record<string, number[]>;
  allBeatFrames?: number[];
  seed: string;
  sceneDurationInFrames: number;
};

/** Where the camera is this frame. Computed once and shared by the R3F rig and the DOM label
 *  overlay — two independent camera tracks is how a label drifts off the point it names. */
type Rig = { zoom: number; camPos: Vec3 };

type SceneProps = Props & {
  rig: Rig;
  positioned: PositionedPoint[];
  filler: Float32Array;
};

const Scene: React.FC<SceneProps> = ({
  k,
  orbKeys,
  pointRevealFrames = {},
  pointPulseFrames = {},
  allBeatFrames = [],
  seed,
  sceneDurationInFrames,
  rig,
  positioned,
  filler,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();
  const { camera } = useThree();

  camera.position.set(rig.camPos.x, rig.camPos.y, rig.camPos.z);
  // The view *direction* is the constant that makes projectToScreen() analytic: keeping
  // position - target equal to EYE preserves it under any fit or truck.
  camera.lookAt(rig.camPos.x - EYE.x, rig.camPos.y - EYE.y, rig.camPos.z - EYE.z);
  if ("zoom" in camera) {
    (camera as THREE.OrthographicCamera).zoom = rig.zoom;
    camera.updateProjectionMatrix();
  }

  const orb = orbStateAt(frame, orbKeys, { seed, sceneDurationInFrames });
  const nearest = new Set(kNearest(orb, positioned, Math.min(k, positioned.length)));
  const orbPulse = maxPulse(frame, allBeatFrames, fps);

  return (
    <>
      <ambientLight intensity={1} />
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[filler, 3]} />
        </bufferGeometry>
        <pointsMaterial
          size={11}
          sizeAttenuation={false}
          color={brand.colors.muted}
          transparent
          opacity={0.78}
        />
      </points>

      {positioned.map((p) => {
        const isNear = nearest.has(p.id);
        const pulse = maxPulse(frame, pointPulseFrames[p.id] ?? [], fps);
        const revealFrame = pointRevealFrames[p.id];
        const revealed = revealFrame === undefined || frame >= revealFrame;
        const scale = (isNear ? 1.6 : 1) * (1 + 0.5 * pulse);
        return (
          <mesh
            key={p.id}
            position={[p.position.x, p.position.y, p.position.z]}
            scale={scale}
            visible={revealed}
          >
            <sphereGeometry args={[0.11, 16, 16]} />
            <meshBasicMaterial color={isNear ? brand.colors.accent : brand.colors.muted} />
          </mesh>
        );
      })}

      {positioned
        .filter((p) => nearest.has(p.id))
        .map((p) => {
          const dir = new THREE.Vector3(
            p.position.x - orb.x,
            p.position.y - orb.y,
            p.position.z - orb.z,
          );
          const dist = dir.length() || 0.001;
          dir.normalize();
          const quat = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(1, 0, 0),
            dir,
          );
          const mid: [number, number, number] = [
            (orb.x + p.position.x) / 2,
            (orb.y + p.position.y) / 2,
            (orb.z + p.position.z) / 2,
          ];
          return (
            <mesh key={`conn-${p.id}`} position={mid} quaternion={quat}>
              <boxGeometry args={[dist, 0.015, 0.015]} />
              <meshBasicMaterial color={brand.colors.accent} transparent opacity={0.5} />
            </mesh>
          );
        })}

      <mesh position={[orb.x, orb.y, orb.z]}>
        <sphereGeometry args={[0.16, 16, 16]} />
        <meshBasicMaterial color={brand.colors.primary} />
      </mesh>
      <mesh position={[orb.x, orb.y, orb.z]}>
        <sphereGeometry args={[0.34, 16, 16]} />
        <meshBasicMaterial
          color={brand.colors.primary}
          transparent
          opacity={0.18 * (1 + 0.6 * orbPulse)}
          depthWrite={false}
        />
      </mesh>
    </>
  );
};

/**
 * A live R3F point cloud for `vector-space` scenes. Not a refactor of ThreeDStage (see
 * docs/specs/phase3-grammar-pack.md §3.3): this needs an orthographic camera, no lighting
 * model, and a transparent canvas so far/mid ParallaxField layers show through underneath it.
 */
export const VectorSpaceStage: React.FC<Props> = (props) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const brand = useBrand();
  const { points, cloudCount, seed } = props;

  // The cloud is generated once and measured once: the fit has to see the same positions the
  // rig draws, or the frame is fitted to content that isn't there.
  const cloud = useMemo(() => {
    const clusters = Array.from(new Set(points.map((p) => p.cluster)));
    const positioned: PositionedPoint[] = points.map((p) => ({
      id: p.id,
      position: pointPosition(seed, p.cluster, p.id),
    }));
    const filler = fillerPositions(seed, cloudCount, clusters);
    const named: Vec3[] = positioned.map((p) => p.position);
    return { positioned, filler, named };
  }, [points, cloudCount, seed]);

  // The fit must survive everything applied after it: the format's safe area (9:16's is
  // asymmetric for the platform rail) and the camera excursion this scene's own keys allow.
  const { safeArea } = getFormatByDimensions(width, height);
  // Fit the *named* points — they are the subject and the only things that carry meaning or a
  // label. The filler is dust: letting it overflow the frame is what makes the cloud read as a
  // space that continues past the edges, and keeps the subject from being shrunk to
  // accommodate decoration.
  const fit = useMemo(
    () =>
      fitContent(cloud.named, { width, height }, {
        box: safeArea,
        headroom: cameraBounds(props.cameraKeys, "mid"),
      }),
    [cloud.named, width, height, safeArea, props.cameraKeys],
  );

  const base = cameraStateAt(frame, props.cameraKeys, {
    fps,
    sceneDurationInFrames: props.sceneDurationInFrames,
    seed,
  });
  const idle = idleOffset(frame, fps, seed, "mid");
  const state = { scale: base.scale + idle.scale, x: base.x + idle.x, y: base.y + idle.y };
  const { zoom, camPos } = orthoCameraFrom(state, { width, height }, fit);
  const rig: Rig = { zoom, camPos };

  return (
    <AbsoluteFill>
      <ThreeCanvas
        width={width}
        height={height}
        orthographic
        camera={{ near: 0.1, far: 100, position: [EYE.x, EYE.y, EYE.z] }}
        gl={{ alpha: true, antialias: true }}
        style={{ backgroundColor: "transparent" }}
      >
        <Scene
          {...props}
          rig={rig}
          positioned={cloud.positioned}
          filler={cloud.filler}
        />
      </ThreeCanvas>
      {cloud.positioned
        .filter((p) => points.find((q) => q.id === p.id)?.label)
        .map((p) => {
          const label = points.find((q) => q.id === p.id)?.label;
          const { sx, sy } = projectToScreen(p.position, camPos, zoom, { width, height });
          if (sx < 0 || sx > width || sy < 0 || sy > height) return null;
          // The fit keeps the *point* inside the safe area, but a label is far wider than the
          // point it names, so a point sitting on the safe edge pushes its label past it.
          // Width is estimated from the character count; SVG/DOM text cannot be measured here.
          const halfLabel = ((label?.length ?? 0) * 11.5) / 2;
          const clampedX = Math.min(
            Math.max(sx, safeArea.left + halfLabel),
            width - safeArea.right - halfLabel,
          );
          return (
            <div
              key={p.id}
              style={{
                position: "absolute",
                left: clampedX,
                top: sy,
                translate: "-50% 12px",
                fontFamily: brand.fonts.body,
                fontSize: 18,
                color: brand.colors.foreground,
                textShadow: "0 1px 4px rgba(0,0,0,0.8)",
                whiteSpace: "nowrap",
              }}
            >
              {label}
            </div>
          );
        })}
    </AbsoluteFill>
  );
};
