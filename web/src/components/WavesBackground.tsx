"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/** Vanta WAVES behind a section. THREE is passed in; Vanta never reads it from window. */
export function WavesBackground({ color = 0x7c2d12 }: { color?: number }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let effect: { destroy(): void } | undefined;
    let cancelled = false;
    import("vanta/src/vanta.waves.js").then(({ default: WAVES }) => {
      if (cancelled || !el.current) return;
      effect = WAVES({
        el: el.current, THREE, color, shininess: 24, waveHeight: 12, waveSpeed: 0.55, zoom: 0.9,
        mouseControls: false, touchControls: false, gyroControls: false, scale: 1, scaleMobile: 1,
      });
    });
    return () => {
      cancelled = true;
      effect?.destroy();
    };
  }, [color]);
  return <div ref={el} aria-hidden className="absolute inset-0" />;
}
