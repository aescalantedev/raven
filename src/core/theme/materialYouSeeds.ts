export type MaterialYouSeedId =
  | "bloom"
  | "honey"
  | "emerald"
  | "ocean"
  | "rose";

export interface MaterialYouSeed {
  id: MaterialYouSeedId;
  name: string;
  subtitle: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
}

export const MATERIAL_YOU_SEEDS: MaterialYouSeed[] = [
  {
    id: "bloom",
    name: "Bloom Lavender",
    subtitle: "Material You clásico suave",
    primary: "#D0BCFF",
    onPrimary: "#381E72",
    primaryContainer: "#4F378B",
    onPrimaryContainer: "#EADDFF",
    secondaryContainer: "#4A4458",
    onSecondaryContainer: "#E8DEF8",
    tertiary: "#F6C87A",
    tertiaryContainer: "#5C4318",
    onTertiaryContainer: "#FFE0A6",
  },
  {
    id: "honey",
    name: "Honey Amber",
    subtitle: "Inspirado en NectarLink",
    primary: "#F6C87A",
    onPrimary: "#432C00",
    primaryContainer: "#604100",
    onPrimaryContainer: "#FFDEA8",
    secondaryContainer: "#4E4539",
    onSecondaryContainer: "#EDE0D0",
    tertiary: "#A8DAB5",
    tertiaryContainer: "#294F37",
    onTertiaryContainer: "#C4F6D0",
  },
  {
    id: "emerald",
    name: "Emerald Mint",
    subtitle: "Tonal verde Android",
    primary: "#8CE0A8",
    onPrimary: "#00391D",
    primaryContainer: "#155231",
    onPrimaryContainer: "#A8FDBE",
    secondaryContainer: "#3A4B40",
    onSecondaryContainer: "#D4E8DA",
    tertiary: "#A8C8FF",
    tertiaryContainer: "#254577",
    onTertiaryContainer: "#D5E3FF",
  },
  {
    id: "ocean",
    name: "Ocean Cyan",
    subtitle: "Azul técnico de alto contraste",
    primary: "#9ECAFF",
    onPrimary: "#003258",
    primaryContainer: "#194975",
    onPrimaryContainer: "#D1E4FF",
    secondaryContainer: "#3B4858",
    onSecondaryContainer: "#D7E3F7",
    tertiary: "#D6BEE4",
    tertiaryContainer: "#523F5F",
    onTertiaryContainer: "#F2DAFF",
  },
  {
    id: "rose",
    name: "Rose Coral",
    subtitle: "Cálido expresivo",
    primary: "#FFB3B8",
    onPrimary: "#5F121D",
    primaryContainer: "#7D2932",
    onPrimaryContainer: "#FFDADC",
    secondaryContainer: "#544244",
    onSecondaryContainer: "#F4DDDF",
    tertiary: "#E5C18D",
    tertiaryContainer: "#5B421A",
    onTertiaryContainer: "#FFDEA8",
  },
];

const SEED_STORAGE_KEY = "raven_m3_seed";

export function getSavedMaterialYouSeed(): MaterialYouSeedId {
  try {
    const raw = localStorage.getItem(SEED_STORAGE_KEY) as MaterialYouSeedId | null;
    if (raw && MATERIAL_YOU_SEEDS.some((s) => s.id === raw)) {
      return raw;
    }
  } catch {
    // Ignore storage read errors
  }
  return "bloom";
}

export function applyMaterialYouSeed(seedId: MaterialYouSeedId): MaterialYouSeed {
  const seed =
    MATERIAL_YOU_SEEDS.find((s) => s.id === seedId) ?? MATERIAL_YOU_SEEDS[0];
  const root = document.documentElement;
  root.style.setProperty("--color-m3-primary", seed.primary);
  root.style.setProperty("--color-m3-on-primary", seed.onPrimary);
  root.style.setProperty("--color-m3-primary-container", seed.primaryContainer);
  root.style.setProperty("--color-m3-on-primary-container", seed.onPrimaryContainer);
  root.style.setProperty("--color-m3-secondary-container", seed.secondaryContainer);
  root.style.setProperty("--color-m3-on-secondary-container", seed.onSecondaryContainer);
  root.style.setProperty("--color-m3-tertiary", seed.tertiary);
  root.style.setProperty("--color-m3-tertiary-container", seed.tertiaryContainer);
  root.style.setProperty("--color-m3-on-tertiary-container", seed.onTertiaryContainer);

  try {
    localStorage.setItem(SEED_STORAGE_KEY, seed.id);
  } catch {
    // Ignore storage write errors
  }
  return seed;
}
