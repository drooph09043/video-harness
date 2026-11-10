import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { useBrand } from "../brand/BrandContext";

type Props = {
  logoSrc?: string;
  ctaText: string;
  url?: string;
  /** Pre-generated QR code image, if the offer includes one. */
  qrCodeSrc?: string;
};

export const CTAEndCard: React.FC<Props> = ({
  logoSrc,
  ctaText,
  url,
  qrCodeSrc,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();

  const entrance = spring({ frame, fps, config: { damping: 16 } });
  const opacity = interpolate(entrance, [0, 1], [0, 1]);
  const translateY = interpolate(entrance, [0, 1], [30, 0]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: brand.colors.background,
        justifyContent: "center",
        alignItems: "center",
        gap: brand.spacing.md,
      }}
    >
      <div
        style={{
          opacity,
          transform: `translateY(${translateY}px)`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: brand.spacing.md,
        }}
      >
        {logoSrc ? <Img src={staticFile(logoSrc)} style={{ height: 80 }} /> : null}
        <div
          style={{
            fontFamily: brand.fonts.heading,
            fontWeight: 700,
            fontSize: 56,
            color: brand.colors.foreground,
          }}
        >
          {ctaText}
        </div>
        {url ? (
          <div
            style={{
              fontFamily: brand.fonts.body,
              fontSize: 32,
              color: brand.colors.primary,
            }}
          >
            {url}
          </div>
        ) : null}
        {qrCodeSrc ? (
          <Img
            src={staticFile(qrCodeSrc)}
            style={{ height: 160, marginTop: brand.spacing.sm }}
          />
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
