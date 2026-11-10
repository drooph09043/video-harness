import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../brand/BrandContext";

export type CameraPreset = "orbit" | "dolly" | "push-in";
export type LightingPreset = "studio" | "dramatic" | "flat";

type Props = {
  cameraPreset?: CameraPreset;
  lightingPreset?: LightingPreset;
  /** The 3D scene content: meshes, groups, or a loaded GLB model. */
  children: React.ReactNode;
};

const CameraRig: React.FC<{ preset: CameraPreset }> = ({ preset }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const { camera } = useThree();
  const t = frame / Math.max(durationInFrames - 1, 1);

  if (preset === "orbit") {
    const angle = t * Math.PI * 2;
    camera.position.set(Math.sin(angle) * 5, 2, Math.cos(angle) * 5);
  } else if (preset === "dolly") {
    camera.position.set(interpolate(t, [0, 1], [-4, 4]), 1.5, 5);
  } else {
    camera.position.set(0, 1, interpolate(t, [0, 1], [8, 3]));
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
      <CameraRig preset={cameraPreset} />
      <Lighting preset={lightingPreset} />
      {children}
    </ThreeCanvas>
  );
};
