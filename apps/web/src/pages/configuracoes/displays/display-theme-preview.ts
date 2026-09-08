import type { DisplayTheme } from "./types";

export type DisplayThemePreviewTokens = {
  id: DisplayTheme;
  title: string;
  decorativeSymbol: string;
  headerImageUrl: string;
  background: string;
  surface: string;
  surfaceAlternate: string;
  header: string;
  headerAccent: string;
  accent: string;
  accentSoft: string;
  border: string;
  primaryText: string;
  secondaryText: string;
  headerText: string;
  footer: string;
  footerText: string;
};

export const DISPLAY_THEME_PREVIEW_TOKENS: Record<
  DisplayTheme,
  DisplayThemePreviewTokens
> = {
  DEFAULT: {
    id: "DEFAULT",
    title: "OFERTAS DO DIA",
    decorativeSymbol: "PDT",
    headerImageUrl: "/display-theme-headers/default.jpg",
    background: "#F4F2EC",
    surface: "#FFFFFF",
    surfaceAlternate: "#E8EAE7",
    header: "#173F34",
    headerAccent: "#B54828",
    accent: "#00553B",
    accentSoft: "#DCE9E4",
    border: "#C7CEC9",
    primaryText: "#17201D",
    secondaryText: "#52605B",
    headerText: "#FFFFFF",
    footer: "#1F1F1C",
    footerText: "#FFFFFF",
  },
  BAKERY: {
    id: "BAKERY",
    title: "PADARIA",
    decorativeSymbol: "🥖",
    headerImageUrl: "/display-theme-headers/bakery.jpg",
    background: "#FFF8E9",
    surface: "#FFFDF7",
    surfaceAlternate: "#F2E4C9",
    header: "#5B3924",
    headerAccent: "#D6A24B",
    accent: "#9A5C23",
    accentSoft: "#F7E7C5",
    border: "#D7C39E",
    primaryText: "#342116",
    secondaryText: "#735A43",
    headerText: "#FFF8E9",
    footer: "#43291B",
    footerText: "#FFF7E6",
  },
  ROTISSERIE: {
    id: "ROTISSERIE",
    title: "ROTISSERIA",
    decorativeSymbol: "🍲",
    headerImageUrl: "/display-theme-headers/rotisserie.jpg",
    background: "#FFF4E8",
    surface: "#FFFCF7",
    surfaceAlternate: "#F5DDC8",
    header: "#632C21",
    headerAccent: "#E17A31",
    accent: "#B54828",
    accentSoft: "#F8DCCC",
    border: "#D9B49D",
    primaryText: "#3B211A",
    secondaryText: "#795549",
    headerText: "#FFF8F3",
    footer: "#4C251E",
    footerText: "#FFF4EA",
  },
  PRODUCE: {
    id: "PRODUCE",
    title: "FLV",
    decorativeSymbol: "🥬",
    headerImageUrl: "/display-theme-headers/produce.jpg",
    background: "#F1F8ED",
    surface: "#FCFFF9",
    surfaceAlternate: "#DFEED8",
    header: "#245B32",
    headerAccent: "#8FBF4D",
    accent: "#3E7D3B",
    accentSoft: "#DCEED3",
    border: "#B8D0AE",
    primaryText: "#1D3521",
    secondaryText: "#53705A",
    headerText: "#F6FFF2",
    footer: "#1E4729",
    footerText: "#F3FFEF",
  },
  BUTCHERY: {
    id: "BUTCHERY",
    title: "AÇOUGUE",
    decorativeSymbol: "🥩",
    headerImageUrl: "/display-theme-headers/butchery.jpg",
    background: "#F5F1EF",
    surface: "#FFFFFF",
    surfaceAlternate: "#E6DEDB",
    header: "#241F1E",
    headerAccent: "#A82828",
    accent: "#B52222",
    accentSoft: "#F2D7D4",
    border: "#CCB8B3",
    primaryText: "#291D1B",
    secondaryText: "#65514D",
    headerText: "#FFFFFF",
    footer: "#201B1A",
    footerText: "#FFFFFF",
  },
};

export function displayThemePreviewTokens(
  theme: DisplayTheme,
): DisplayThemePreviewTokens {
  return (
    DISPLAY_THEME_PREVIEW_TOKENS[theme] ?? DISPLAY_THEME_PREVIEW_TOKENS.DEFAULT
  );
}

export function displayPreviewMode(promotionalOnly: boolean) {
  return promotionalOnly ? "MEDIA_ONLY" : "PRODUCTS";
}

export const DISPLAY_PRODUCT_PREVIEW_PRODUCTS = [
  ["Produto selecionado 01", "19,90", "17,90"],
  ["Produto selecionado 02", "24,50", "21,99"],
  ["Produto selecionado 03", "8,75", "7,49"],
  ["Produto selecionado 04", "32,90", "29,90"],
  ["Produto selecionado 05", "12,49", "10,99"],
  ["Produto selecionado 06", "16,80", "14,90"],
  ["Produto selecionado 07", "9,99", "8,49"],
] as const;

export function buildDisplayThemePreviewPresentation(input: {
  theme: DisplayTheme;
  showLogo: boolean;
  footerText: string;
  verticalLayout: boolean;
  promotionalOnly: boolean;
}) {
  return {
    tokens: displayThemePreviewTokens(input.theme),
    mode: displayPreviewMode(input.promotionalOnly),
    showLogo: input.showLogo,
    footerText: input.footerText.trim() || "Bem-vindo ao seu supermercado",
    verticalLayout: input.verticalLayout,
  };
}
