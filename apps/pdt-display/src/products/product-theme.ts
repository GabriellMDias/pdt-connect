import type { DisplayConfiguration, DisplayTheme } from "../display/types";

export type ProductHeaderImage =
  | "default"
  | "bakery"
  | "rotisserie"
  | "produce"
  | "butchery";

export type ProductViewTheme = {
  id: DisplayTheme;
  title: string;
  decorativeSymbol: string;
  headerImage: ProductHeaderImage;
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

export const PRODUCT_HEADER_VISUAL = {
  heightPercent: "13.6%",
  photoToneOpacity: 0.14,
  gradientSolidUntil: 0.38,
  gradientTransparentAt: 0.72,
} as const;

export function productHeaderGradientColors(
  headerColor: string,
): [string, string, string, string] {
  const transparentHeader = `${headerColor}00`;
  return [headerColor, headerColor, transparentHeader, transparentHeader];
}

export const PRODUCT_HEADER_GRADIENT_LOCATIONS: [
  number,
  number,
  number,
  number,
] = [
  0,
  PRODUCT_HEADER_VISUAL.gradientSolidUntil,
  PRODUCT_HEADER_VISUAL.gradientTransparentAt,
  1,
];

export const PRODUCT_VIEW_THEMES: Record<DisplayTheme, ProductViewTheme> = {
  DEFAULT: {
    id: "DEFAULT",
    title: "OFERTAS DO DIA",
    decorativeSymbol: "PDT",
    headerImage: "default",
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
    headerImage: "bakery",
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
    headerImage: "rotisserie",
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
    headerImage: "produce",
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
    headerImage: "butchery",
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

export function productViewTheme(theme: DisplayTheme): ProductViewTheme {
  return PRODUCT_VIEW_THEMES[theme] ?? PRODUCT_VIEW_THEMES.DEFAULT;
}

export function buildProductViewPresentation(
  configuration: Pick<
    DisplayConfiguration,
    "theme" | "showLogo" | "footerText" | "verticalLayout"
  >,
) {
  return {
    theme: productViewTheme(configuration.theme),
    showLogo: configuration.showLogo,
    footerText:
      configuration.footerText?.trim() || "Bem-vindo ao seu supermercado",
    verticalLayout: configuration.verticalLayout,
  };
}
