"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect } from "react";

gsap.registerPlugin(ScrollTrigger);

/** One Lenis instance, stepped by GSAP's ticker so ScrollTrigger and Lenis share a clock. */
export function SmoothScroll() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ autoRaf: false });
    lenis.on("scroll", ScrollTrigger.update);
    const step = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(step);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(step);
      lenis.destroy();
    };
  }, []);
  return null;
}
