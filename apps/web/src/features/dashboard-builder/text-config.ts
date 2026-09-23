import type { Component, DashboardTextConfig } from "./api";

export const DASHBOARD_TEXT_FONTS: DashboardTextConfig["fontFamily"][] = [
  "Inter",
  "Arial",
  "Georgia",
  "Times New Roman",
  "Courier New",
];
export const DASHBOARD_TEXT_ALIGNMENTS: DashboardTextConfig["alignment"][] = [
  "left",
  "center",
  "right",
  "justify",
];
export const DASHBOARD_TEXT_BORDER_STYLES: DashboardTextConfig["borderStyle"][] =
  ["solid", "dashed", "dotted", "double"];
export const DEFAULT_DASHBOARD_TEXT_CONFIG: DashboardTextConfig = {
  fontFamily: "Inter",
  fontSize: 16,
  bold: false,
  italic: false,
  color: "#171717",
  alignment: "left",
  background: "transparent",
  borderWidth: 0,
  borderStyle: "solid",
  borderColor: "#d4d4d4",
  borderRadius: 0,
  padding: 8,
};

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const PARAMETER_TOKEN = /\$P\{([A-Za-z_][A-Za-z0-9_]{0,79})\}/g;
const integer = (value: unknown, fallback: number, min: number, max: number) =>
  Number.isInteger(value) && Number(value) >= min && Number(value) <= max
    ? Number(value)
    : fallback;
const allowed = <T extends string>(
  value: unknown,
  options: readonly T[],
  fallback: T,
) =>
  typeof value === "string" && options.includes(value as T)
    ? (value as T)
    : fallback;
const color = (value: unknown, fallback: string, transparent = false) =>
  typeof value === "string" &&
  (HEX_COLOR.test(value) || (transparent && value === "transparent"))
    ? value.toLowerCase()
    : fallback;

export function dashboardTextConfig(
  component: Pick<Component, "textConfig">,
): DashboardTextConfig {
  const input = component.textConfig ?? {};
  return {
    fontFamily: allowed(
      input.fontFamily,
      DASHBOARD_TEXT_FONTS,
      DEFAULT_DASHBOARD_TEXT_CONFIG.fontFamily,
    ),
    fontSize: integer(
      input.fontSize,
      DEFAULT_DASHBOARD_TEXT_CONFIG.fontSize,
      8,
      96,
    ),
    bold:
      typeof input.bold === "boolean"
        ? input.bold
        : DEFAULT_DASHBOARD_TEXT_CONFIG.bold,
    italic:
      typeof input.italic === "boolean"
        ? input.italic
        : DEFAULT_DASHBOARD_TEXT_CONFIG.italic,
    color: color(input.color, DEFAULT_DASHBOARD_TEXT_CONFIG.color),
    alignment: allowed(
      input.alignment,
      DASHBOARD_TEXT_ALIGNMENTS,
      DEFAULT_DASHBOARD_TEXT_CONFIG.alignment,
    ),
    background: color(
      input.background,
      DEFAULT_DASHBOARD_TEXT_CONFIG.background,
      true,
    ),
    borderWidth: integer(
      input.borderWidth,
      DEFAULT_DASHBOARD_TEXT_CONFIG.borderWidth,
      0,
      8,
    ),
    borderStyle: allowed(
      input.borderStyle,
      DASHBOARD_TEXT_BORDER_STYLES,
      DEFAULT_DASHBOARD_TEXT_CONFIG.borderStyle,
    ),
    borderColor: color(
      input.borderColor,
      DEFAULT_DASHBOARD_TEXT_CONFIG.borderColor,
    ),
    borderRadius: integer(
      input.borderRadius,
      DEFAULT_DASHBOARD_TEXT_CONFIG.borderRadius,
      0,
      64,
    ),
    padding: integer(
      input.padding,
      DEFAULT_DASHBOARD_TEXT_CONFIG.padding,
      0,
      64,
    ),
  };
}

const parameterText = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(parameterText).join(", ");
  if (value && typeof value === "object") {
    const range = value as Record<string, unknown>;
    if (typeof range.start === "string" && typeof range.end === "string")
      return `${range.start} – ${range.end}`;
  }
  if (["string", "number", "boolean", "bigint"].includes(typeof value))
    return String(value);
  return "";
};

export function renderDashboardText(
  content: string,
  parameters: Record<string, unknown>,
) {
  return content.replace(PARAMETER_TOKEN, (_token, name: string) =>
    Object.prototype.hasOwnProperty.call(parameters, name)
      ? parameterText(parameters[name])
      : "",
  );
}
