// Brand colours for WebGL and inline gradients, which cannot read CSS variables.
// Keep in step with the tokens in app/globals.css.
export const BRAND = {
  accent: "#c2410c",
  amber: "#f59e0b",
  blush: "#fde6d8",
  deep: "#9a3412",
  ember: "#7c2d12",
  rose: "#fb7185",
  slate: "#94a3b8",
} as const;

export const WARM_GRADIENT = `radial-gradient(120% 90% at 20% 20%, ${BRAND.blush}, ${BRAND.amber} 45%, ${BRAND.accent} 80%)`;
