"use client";

import { useEffect, useRef, useState } from "react";
import { pageUrl, type Citation, type Lang } from "@/lib/api";
import { t } from "@/lib/strings";
import { BRAND } from "@/lib/palette";

type Box = { x: number; y: number; w: number; h: number };

/** The cited guideline page, with a glass lens over the passage. The page is an image (DOM),
 *  so liquid-glass-js can clone and refract it; it would show nothing over a canvas. */
export function GuidelineReader({ citation, lang, onClose }: { citation: Citation; lang: Lang; onClose: () => void }) {
  const frame = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [loaded, setLoaded] = useState(false);
  const box: Box | null = citation.box ? { x: citation.box[0], y: citation.box[1], w: citation.box[2], h: citation.box[3] } : null;

  // Keyboard: focus Close, Escape closes, page behind does not scroll.
  useEffect(() => {
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = overflow;
    };
  }, [onClose]);

  useEffect(() => {
    if (!loaded || !box || !frame.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let glass: { destroy(): void; moveTo(x: number, y: number): unknown } | undefined;
    let cancelled = false;
    const el = frame.current;
    const place = () => {
      const r = el.getBoundingClientRect();
      const w = Math.min(box.w * r.width + 24, 360, r.width);
      const h = Math.min(box.h * r.height + 24, 150);
      return { w, h, x: r.left + box.x * r.width - 12, y: r.top + box.y * r.height - 12 };
    };
    import("liquid-glass-js").then(({ LiquidGlass }) => {
      if (cancelled) return;
      const p = place();
      glass = new LiquidGlass({
        background: el, width: p.w, height: p.h, x: p.x, y: p.y,
        radius: 18, scale: 38, depth: 28, chroma: 0.06, tint: 0.06, tintColor: BRAND.accent, zIndex: 60,
      });
    });
    const onResize = () => {
      const p = place();
      glass?.moveTo(p.x, p.y);
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelled = true;
      window.removeEventListener("resize", onResize);
      glass?.destroy();
    };
  }, [loaded, box?.x, box?.y, box?.w, box?.h]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div role="dialog" aria-modal="true" aria-label={`${citation.title}, ${t("page", lang)} ${citation.page}`} className="fixed inset-0 z-50 flex flex-col bg-zinc-950/90 backdrop-blur-sm">
      <div className="flex items-center justify-between gap-4 px-4 py-3 text-white">
        <p className="min-w-0 truncate text-sm">
          {citation.title}, {t("page", lang)} {citation.page}
        </p>
        <button ref={closeBtn} onClick={onClose} className="shrink-0 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold active:scale-[0.98]">
          {t("close", lang)}
        </button>
      </div>
      <div className="flex flex-1 items-start justify-center overflow-hidden px-3 pb-4">
        <div ref={frame} className="relative inline-block bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element -- rendered by the API, cached by the service worker */}
          <img
            src={pageUrl(citation)}
            alt={citation.text}
            onLoad={() => setLoaded(true)}
            className="block h-auto max-h-[calc(100dvh-5.5rem)] w-auto max-w-full"
          />
          {box && (
            <div
              aria-hidden
              className="pointer-events-none absolute rounded-md bg-accent/15 outline-2 outline-offset-2 outline-accent"
              style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }}
            />
          )}
          {!loaded && <div className="aspect-[1/1.41] w-[min(90vw,560px)] animate-pulse bg-line" />}
        </div>
      </div>
    </div>
  );
}
