import { useSyncExternalStore } from "react";

// Device tier, decided before loading any WebGL. Never from hardwareConcurrency (iOS always says 2).
export type Tier = "low" | "mid" | "high";

export function deviceTier(): Tier {
  if (typeof window === "undefined") return "low";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return "low";
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } };
  if (nav.connection?.saveData || /(^|-)2g$/.test(nav.connection?.effectiveType ?? "")) return "low";
  const gl = document.createElement("canvas").getContext("webgl");
  if (!gl) return "low";
  const memory = nav.deviceMemory; // Chrome only; undefined on Safari and Firefox
  if (memory !== undefined && memory <= 2) return "low";
  const small = Math.min(screen.width, screen.height) < 500;
  return memory !== undefined && memory >= 8 && !small ? "high" : "mid";
}

let cached: Tier | undefined;
const noSubscribe = () => () => {};

/** The tier, "low" during server render; read once on the client. */
export function useTier(): Tier {
  return useSyncExternalStore(noSubscribe, () => (cached ??= deviceTier()), () => "low");
}
