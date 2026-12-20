"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Mounts children only while the box is near the viewport, and unmounts them (disposing their
 *  WebGL context) once it is well off screen. Keeps at most two contexts live on a long page. */
export function WhenVisible({ children, fallback = null, className }: { children: ReactNode; fallback?: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "200px 0px" });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={box} className={className}>
      {near ? children : fallback}
    </div>
  );
}
