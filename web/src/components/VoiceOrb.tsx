"use client";

import { MeshGradient } from "@paper-design/shaders-react";
import { useImperativeHandle, useRef, type ComponentRef, type Ref } from "react";
import type { Tier } from "@/lib/tier";
import { BRAND } from "@/lib/palette";

export type OrbHandle = { setLevel(level: number): void };
// The div Paper renders carries its ShaderMount; setSpeed changes speed without a React render.
type PaperDiv = ComponentRef<typeof MeshGradient>;

const COLORS = [BRAND.accent, BRAND.amber, BRAND.rose, BRAND.ember];

/** The voice orb. Its speed follows the microphone level, set from outside without a re-render.
 *  One small WebGL context; on the low tier a CSS gradient that scales instead. */
export function VoiceOrb({ tier, ref }: { tier: Tier; ref: Ref<OrbHandle> }) {
  const shader = useRef<PaperDiv>(null);
  const flat = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => ({
    setLevel(level: number) {
      shader.current?.paperShaderMount?.setSpeed(0.25 + level * 3);
      if (flat.current) flat.current.style.transform = `scale(${1 + level * 0.25})`;
    },
  }));

  if (tier === "low") {
    return (
      <div
        ref={flat}
        className="size-full rounded-full transition-transform duration-100"
        style={{ background: `radial-gradient(circle at 35% 30%, ${COLORS[1]}, ${COLORS[0]} 55%, ${COLORS[3]})` }}
      />
    );
  }
  return (
    <MeshGradient
      ref={shader}
      className="size-full overflow-hidden rounded-full"
      colors={COLORS}
      distortion={0.8}
      swirl={0.35}
      speed={0.25}
      maxPixelCount={240 * 240} // a phone renders a small orb, not a full-screen shader
    />
  );
}
