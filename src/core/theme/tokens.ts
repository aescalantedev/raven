/**
 * Centralized Material 3 design tokens for Raven (NectarLink Bloom-inspired).
 * Single source of truth in TypeScript for programmatic color and typography references.
 */
export const RAVEN_TOKENS = {
  colors: {
    background: "#121318",
    surface: "#1C1D25",
    elevated: "#252630",
    border: "#3D3B44",
    accent: "#D0BCFF",
    primaryContainer: "#4F378B",
    onPrimaryContainer: "#EADDFF",
    gold: "#F6C87A",
    textPrimary: "#E6E1E5",
    textSecondary: "#CAC4D0",
    success: "#7DD896",
    warning: "#F6C87A",
    error: "#F2B8B5",
  },
  shapes: {
    cardRadius: "24px",
    controlRadius: "16px",
    pillRadius: "9999px",
  },
  typography: {
    fontFamilySans: '"Inter Variable", "Inter", system-ui, -apple-system, sans-serif',
    fontFamilyMono: 'ui-monospace, "Cascadia Code", "Consolas", monospace',
  },
} as const;

export type RavenColorToken = keyof typeof RAVEN_TOKENS.colors;
