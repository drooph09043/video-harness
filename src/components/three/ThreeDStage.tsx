import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";

export type CameraPreset = "orbit" | "dolly" | "push-in";
export type LightingPreset = "studio" | "dramatic" | "flat";

type Props = {
  cameraPreset?: CameraPreset;
  lightingPreset?: LightingPreset;
  /** The *scene's* duration, not the composition's — see EnvironmentBackdrop's identical fix.
   *  Not exercised by any current benchmark episode (none uses mode: "3d"). */
  sceneDurationInFrames?: number;
  /** The 3D scene content: meshes, groups, or a loaded GLB model. */
  children: React.ReactNode;
};

const CameraRig: React.FC<{ preset: CameraPreset; sceneDurationInFrames?: number }> = ({
  preset,
  sceneDurationInFrames,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const { camera } = useThree();
  const span = sceneDurationInFrames ?? durationInFrames;
  const t = frame / Math.max(span - 1, 1);

  if (preset === "orbit") {
    // Constant angular velocity is correct for a full-revolution orbit — no easing.
    const angle = t * Math.PI * 2;
    camera.position.set(Math.sin(angle) * 5, 2, Math.cos(angle) * 5);
  } else if (preset === "dolly") {
    const eased = Easing.inOut(Easing.cubic)(Math.min(Math.max(t, 0), 1));
    camera.position.set(interpolate(eased, [0, 1], [-4, 4]), 1.5, 5);
  } else {
    const eased = Easing.inOut(Easing.cubic)(Math.min(Math.max(t, 0), 1));
    camera.position.set(0, 1, interpolate(eased, [0, 1], [8, 3]));
  }
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  return null;
};

const Lighting: React.FC<{ preset: LightingPreset }> = ({ preset }) => {
  if (preset === "dramatic") {
    return (
      <>
        <ambientLight intensity={0.15} />
        <spotLight position={[4, 6, 4]} angle={0.3} intensity={2} />
      </>
    );
  }
  if (preset === "flat") {
    return <ambientLight intensity={1.2} />;
  }
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 3]} intensity={1.2} />
      <directionalLight position={[-3, 2, -3]} intensity={0.4} />
    </>
  );
};

/** Live @remotion/three scene with camera + lighting presets. Keep live previews cheap; pre-render heavy 3D in Blender. */
export const ThreeDStage: React.FC<Props> = ({
  cameraPreset = "orbit",
  lightingPreset = "studio",
  sceneDurationInFrames,
  children,
}) => {
  const { width, height } = useVideoConfig();
  const brand = useBrand();

  return (
    <ThreeCanvas
      width={width}
      height={height}
      style={{ backgroundColor: brand.colors.background }}
    >
      <CameraRig preset={cameraPreset} sceneDurationInFrames={sceneDurationInFrames} />
      <Lighting preset={lightingPreset} />
      {children}
    </ThreeCanvas>
  );
};
