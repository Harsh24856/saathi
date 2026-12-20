"use client";

import { LiquidMetal } from "@paper-design/shaders-react";
import { ShaderGradient, ShaderGradientCanvas } from "@shadergradient/react";
import { ShaderChunk } from "three";
import { BRAND } from "@/lib/palette";

// ponytail: ShaderGradient 2.4 was built for three 0.169. Since then one chunk was dropped (cube-UV env maps,
// unused with lightType "3d") and one renamed. Drop this shim when ShaderGradient supports current three.
const chunks = ShaderChunk as unknown as Record<string, string>;
chunks.cube_uv_reflection_fragment ??= "";
chunks.encodings_fragment ??= chunks.colorspace_fragment;

/** Warm moving gradient behind the hero. */
export function HeroGradient({ dense }: { dense: boolean }) {
  return (
    <ShaderGradientCanvas style={{ position: "absolute", inset: 0 }} pixelDensity={dense ? 1.5 : 1} fov={45} pointerEvents="none" lazyLoad={false}>
      <ShaderGradient
        control="props"
        type="waterPlane"
        animate="on"
        uSpeed={0.18}
        uStrength={2.6}
        uDensity={1.3}
        uFrequency={4}
        uAmplitude={0}
        color1={BRAND.accent}
        color2={BRAND.amber}
        color3={BRAND.blush}
        cAzimuthAngle={180}
        cPolarAngle={80}
        cDistance={3.6}
        positionX={0}
        positionY={0.9}
        rotationX={50}
        rotationZ={-60}
        lightType="3d"
        brightness={1.2}
        grain="off"
      />
    </ShaderGradientCanvas>
  );
}

/** Saathi mark: a small liquid-metal disc tinted terracotta. */
export function LogoMark() {
  return <LiquidMetal className="size-9 rounded-full" colorBack="#00000000" colorTint={BRAND.amber} shape="circle" repetition={3} softness={0.4} distortion={0.1} speed={0.6} />;
}
