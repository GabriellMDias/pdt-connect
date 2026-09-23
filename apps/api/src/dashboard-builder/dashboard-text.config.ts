export const DASHBOARD_TEXT_FONTS = [
  "Inter",
  "Arial",
  "Georgia",
  "Times New Roman",
  "Courier New",
] as const;
export const DASHBOARD_TEXT_ALIGNMENTS = [
  "left",
  "center",
  "right",
  "justify",
] as const;
export const DASHBOARD_TEXT_BORDER_STYLES = [
  "solid",
  "dashed",
  "dotted",
  "double",
] as const;

export type DashboardTextConfig = {
  fontFamily: (typeof DASHBOARD_TEXT_FONTS)[number];
  fontSize: number;
  bold: boolean;
  italic: boolean;
  color: string;
  alignment: (typeof DASHBOARD_TEXT_ALIGNMENTS)[number];
  background: string;
  borderWidth: number;
  borderStyle: (typeof DASHBOARD_TEXT_BORDER_STYLES)[number];
  borderColor: string;
  borderRadius: number;
  padding: number;
};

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
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]{0,79}$/;
const PARAMETER_TOKEN = /\$P\{([A-Za-z_][A-Za-z0-9_]{0,79})\}/g;

const record = (value: unknown): Record<string, unknown> => {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value))
    throw new Error("Configuração do texto inválida.");
  return value as Record<string, unknown>;
};
const enumValue = <T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T => {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !allowed.includes(value as T))
    throw new Error("Configuração do texto inválida.");
  return value as T;
};
const numberValue = (
  value: unknown,
  fallback: number,
  min: number,
  max: number,
) => {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || Number(value) < min || Number(value) > max)
    throw new Error("Configuração do texto inválida.");
  return Number(value);
};
const booleanValue = (value: unknown, fallback: boolean) => {
  if (value === undefined) return fallback;
  if (typeof value !== "boolean")
    throw new Error("Configuração do texto inválida.");
  return value;
};
const colorValue = (value: unknown, fallback: string, transparent = false) => {
  if (value === undefined) return fallback;
  if (
    typeof value !== "string" ||
    (!HEX_COLOR.test(value) && !(transparent && value === "transparent"))
  )
    throw new Error("Cor do texto inválida.");
  return value.toLowerCase();
};

export function dashboardTextConfig(value: unknown): DashboardTextConfig {
  const input = record(value);
  return {
    fontFamily: enumValue(
      input.fontFamily,
      DASHBOARD_TEXT_FONTS,
      DEFAULT_DASHBOARD_TEXT_CONFIG.fontFamily,
    ),
    fontSize: numberValue(
      input.fontSize,
      DEFAULT_DASHBOARD_TEXT_CONFIG.fontSize,
      8,
      96,
    ),
    bold: booleanValue(input.bold, DEFAULT_DASHBOARD_TEXT_CONFIG.bold),
    italic: booleanValue(input.italic, DEFAULT_DASHBOARD_TEXT_CONFIG.italic),
    color: colorValue(input.color, DEFAULT_DASHBOARD_TEXT_CONFIG.color),
    alignment: enumValue(
      input.alignment,
      DASHBOARD_TEXT_ALIGNMENTS,
      DEFAULT_DASHBOARD_TEXT_CONFIG.alignment,
    ),
    background: colorValue(
      input.background,
      DEFAULT_DASHBOARD_TEXT_CONFIG.background,
      true,
    ),
    borderWidth: numberValue(
      input.borderWidth,
      DEFAULT_DASHBOARD_TEXT_CONFIG.borderWidth,
      0,
      8,
    ),
    borderStyle: enumValue(
      input.borderStyle,
      DASHBOARD_TEXT_BORDER_STYLES,
      DEFAULT_DASHBOARD_TEXT_CONFIG.borderStyle,
    ),
    borderColor: colorValue(
      input.borderColor,
      DEFAULT_DASHBOARD_TEXT_CONFIG.borderColor,
    ),
    borderRadius: numberValue(
      input.borderRadius,
      DEFAULT_DASHBOARD_TEXT_CONFIG.borderRadius,
      0,
      64,
    ),
    padding: numberValue(
      input.padding,
      DEFAULT_DASHBOARD_TEXT_CONFIG.padding,
      0,
      64,
    ),
  };
}

export function dashboardTextParameterNames(text: string): string[] {
  if (typeof text !== "string") throw new Error("Conteúdo do texto inválido.");
  const names = [...text.matchAll(PARAMETER_TOKEN)].map((match) => match[1]);
  const unmatched = text.replace(PARAMETER_TOKEN, "");
  if (/\$[A-Za-z]+\{/.test(unmatched))
    throw new Error(
      "Expressão de texto inválida. Use somente $P{nome_do_parametro}.",
    );
  if (names.some((name) => !IDENTIFIER.test(name)))
    throw new Error("Nome de parâmetro inválido no texto.");
  return [...new Set(names)];
}

function parameterText(value: unknown): string {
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
}

export function renderDashboardText(
  text: string,
  parameters: Record<string, unknown>,
): string {
  dashboardTextParameterNames(text);
  return text.replace(PARAMETER_TOKEN, (_token, name: string) =>
    Object.prototype.hasOwnProperty.call(parameters, name)
      ? parameterText(parameters[name])
      : "",
  );
}
