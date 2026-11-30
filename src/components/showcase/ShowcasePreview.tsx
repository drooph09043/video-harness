import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { defaultBrand } from "../../../brands/default/tokens";
import { getFormat, getSafeContentBox } from "../../formats";
import { BrandProvider } from "../brand/BrandContext";
import { ProductCard } from "./ProductCard";
import { StatusStamp } from "./StatusStamp";
import { LatencyBar } from "./LatencyBar";
import type { LatencySegment } from "./latencySegments";

/**
 * A standalone harness for eyeballing the showcase components, deliberately *not* reachable
 * from `src/Root.tsx` — it has its own `registerRoot`, so the real `Episode` render path is
 * untouched. Point Remotion's CLI at this file to use it:
 *
 *   npx remotion still src/components/showcase/ShowcasePreview.tsx ShowcaseAll out.png --frame=70
 *   npx remotion studio src/components/showcase/ShowcasePreview.tsx
 */

const FORMAT = getFormat("9:16");
const BOX = getSafeContentBox("9:16");

const TRIP: LatencySegment[] = [
  { label: "DNS", ms: 20 },
  { label: "Connect", ms: 30 },
  { label: "Server", ms: 100 },
  { label: "Back", ms: 50 },
];

const Backdrop: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <BrandProvider brand={defaultBrand}>
    <AbsoluteFill style={{ backgroundColor: defaultBrand.colors.background }}>
      {children}
    </AbsoluteFill>
  </BrandProvider>
);

/** The card alone, running the full Buy -> … -> Ordered ✓ progression. */
const ProductCardPreview: React.FC = () => (
  <Backdrop>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <ProductCard
        name="Sneakers"
        price="₹4,999"
        entranceFrame={0}
        stateFrames={{ pressed: 30, ordered: 60 }}
        width={520}
      />
    </AbsoluteFill>
  </Backdrop>
);

const StatusStampPreview: React.FC = () => (
  <Backdrop>
    <AbsoluteFill
      style={{
        alignItems: "center",
        justifyContent: "center",
        gap: defaultBrand.spacing.xl,
      }}
    >
      <StatusStamp code="200" label="OK" entranceFrame={0} />
      <StatusStamp code="500" tone="danger" entranceFrame={12} rotation={6} fontSize={96} />
    </AbsoluteFill>
  </Backdrop>
);

const LatencyBarPreview: React.FC = () => (
  <Backdrop>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <LatencyBar segments={TRIP} entranceFrame={0} width={BOX.width} />
    </AbsoluteFill>
  </Backdrop>
);

/** All three in one 9:16 frame, inside the safe content box, in the reference's stacking
 *  order: stamp over the card, latency panel beneath. */
const ShowcaseAll: React.FC = () => (
  <Backdrop>
    <AbsoluteFill
      style={{
        paddingTop: FORMAT.safeArea.top,
        paddingBottom: FORMAT.safeArea.bottom,
        paddingLeft: FORMAT.safeArea.left,
        paddingRight: FORMAT.safeArea.right,
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <StatusStamp code="200" label="OK" entranceFrame={18} fontSize={110} />
      <ProductCard
        name="Sneakers"
        price="₹4,999"
        entranceFrame={0}
        stateFrames={{ pressed: 8, ordered: 20 }}
        width={400}
      />
      <LatencyBar segments={TRIP} entranceFrame={36} width={BOX.width} />
    </AbsoluteFill>
  </Backdrop>
);

const PreviewRoot: React.FC = () => (
  <>
    <Composition
      id="ShowcaseProductCard"
      component={ProductCardPreview}
      durationInFrames={120}
      fps={FORMAT.fps}
      width={FORMAT.width}
      height={FORMAT.height}
    />
    <Composition
      id="ShowcaseStatusStamp"
      component={StatusStampPreview}
      durationInFrames={120}
      fps={FORMAT.fps}
      width={FORMAT.width}
      height={FORMAT.height}
    />
    <Composition
      id="ShowcaseLatencyBar"
      component={LatencyBarPreview}
      durationInFrames={120}
      fps={FORMAT.fps}
      width={FORMAT.width}
      height={FORMAT.height}
    />
    <Composition
      id="ShowcaseAll"
      component={ShowcaseAll}
      durationInFrames={150}
      fps={FORMAT.fps}
      width={FORMAT.width}
      height={FORMAT.height}
    />
  </>
);

registerRoot(PreviewRoot);
