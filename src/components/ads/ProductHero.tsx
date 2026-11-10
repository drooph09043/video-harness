import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { useBrand } from "../brand/BrandContext";
import { ThreeDStage } from "../three/ThreeDStage";

type Props = {
  shotType?: "hero" | "turntable" | "feature-callout";
  imageSrc?: string;
  title?: string;
  /** Turntable only: the product mesh/GLB primitive to render inside the 3D stage. */
  children?: React.ReactNode;
};

/** Parallax product image, or a GLB turntable (pass the loaded mesh as children). */
export const ProductHero: React.FC<Props> = ({
  shotType = "hero",
  imageSrc,
  title,
  children,
}) => {
  const frame = useCurrentFrame();
  const brand = useBrand();

  if (shotType === "turntable") {
    return (
      <ThreeDStage cameraPreset="orbit" lightingPreset="studio">
        {children}
      </ThreeDStage>
    );
  }

  const scale = interpolate(frame, [0, 150], [1, 1.08], {
    extrapolateRight: "clamp",
  });
  const translateX = interpolate(frame, [0, 150], [0, -20], {
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: brand.colors.background,
      }}
    >
      {imageSrc ? (
        <Img
          src={staticFile(imageSrc)}
          style={{
            width: "80%",
            transform: `scale(${scale}) translateX(${translateX}px)`,
          }}
        />
      ) : null}
      {title ? (
        <div
          style={{
            position: "absolute",
            bottom: brand.spacing.xl,
            fontFamily: brand.fonts.heading,
            fontSize: 56,
            fontWeight: 700,
            color: brand.colors.foreground,
          }}
        >
          {title}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
