/**
 * Centralized design tokens for Raven.
 * Single source of truth in TypeScript for programmatic color and typography references.
 */
export const RAVEN_TOKENS = {
  colors: {
    background: "#0A0A0D",
    surface: "#17171E",
    elevated: "#20202A",
    border: "#292932",
    accent: "#9B83F5",
    gold: "#D9B37A",
    textPrimary: "#EAEAF0",
    textSecondary: "#A0A0B3",
    success: "#4ADE80",
    warning: "#F5AE60",
    error: "#F87171",
  },
  typography: {
    fontFamilySans: '"Inter Variable", "Inter", system-ui, -apple-system, sans-serif',
    fontFamilyMono: 'ui-monospace, "Cascadia Code", "Consolas", monospace',
  },
} as const;

export type RavenColorToken = keyof typeof RAVEN_TOKENS.colors;
