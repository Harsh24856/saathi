"use client";

import { gsap } from "gsap";
import { useEffect, useRef, useState } from "react";
import { BRAND } from "@/lib/palette";

/** A guideline page with a draggable glass lens. The page is an <img> (DOM), which the lens clones;
 *  it would refract nothing over a canvas. The lens is position:fixed, so it follows the page on scroll. */
export function LensDemo({ src, alt }: { src: string; alt: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!ready || !frame.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = frame.current;
    let glass: import("liquid-glass-js").LiquidGlass | undefined;
    let last = el.getBoundingClientRect();
    let cancelled = false;
    const follow = () => {
      const r = el.getBoundingClientRect();
      if (glass && (r.top !== last.top || r.left !== last.left)) glass.moveTo(glass.lensX + r.left - last.left, glass.lensY + r.top - last.top);
      last = r;
    };
    import("liquid-glass-js").then(({ LiquidGlass }) => {
      if (cancelled) return;
      const r = el.getBoundingClientRect();
      const size = Math.min(220, r.width * 0.5);
      glass = new LiquidGlass({
        background: el, width: size, height: size * 0.62, radius: 28, x: r.left + r.width * 0.3, y: r.top + r.height * 0.35,
        scale: 52, depth: 34, chroma: 0.08, edge: 0.6, tint: 0.04, tintColor: BRAND.accent, zIndex: 20,
      });
      gsap.ticker.add(follow);
    });
    return () => {
      cancelled = true;
      gsap.ticker.remove(follow);
      glass?.destroy();
    };
  }, [ready]);

  if (failed) return <p className="rounded-2xl border border-line bg-surface p-6 text-muted">The guideline page could not load. Reload to try again.</p>;
  return (
    <div ref={frame} className="relative overflow-hidden rounded-2xl border border-line bg-white">
      {/* eslint-disable-next-line @next/next/no-img-element -- rendered by the API */}
      <img src={src} alt={alt} onLoad={() => setReady(true)} onError={() => setFailed(true)} className="block h-auto w-full" />
    </div>
  );
}
