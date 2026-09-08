import type { DisplayConfigurationResponse, DisplayTheme } from "./types";

const DISPLAY_THEMES = new Set<DisplayTheme>([
  "DEFAULT",
  "BAKERY",
  "ROTISSERIE",
  "PRODUCE",
  "BUTCHERY",
]);

const STATE_IBGE_PREFIXES: Readonly<Record<string, string>> = Object.freeze({
  AC: "12",
  AL: "27",
  AP: "16",
  AM: "13",
  BA: "29",
  CE: "23",
  DF: "53",
  ES: "32",
  GO: "52",
  MA: "21",
  MT: "51",
  MS: "50",
  MG: "31",
  PA: "15",
  PB: "25",
  PR: "41",
  PE: "26",
  PI: "22",
  RJ: "33",
  RN: "24",
  RS: "43",
  RO: "11",
  RR: "14",
  SC: "42",
  SP: "35",
  SE: "28",
  TO: "17",
});

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isBoundedString(
  value: unknown,
  minimum: number,
  maximum: number,
): value is string {
  return (
    typeof value === "string" &&
    value.trim().length >= minimum &&
    value.length <= maximum
  );
}

function isNullableBoundedString(
  value: unknown,
  maximum: number,
): value is string | null {
  return (
    value === null || (typeof value === "string" && value.length <= maximum)
  );
}

function hasValidLocation(configuration: Record<string, unknown>): boolean {
  if (
    configuration.locationState === null &&
    configuration.locationCityCode === null &&
    configuration.locationCityName === null
  ) {
    return true;
  }

  if (
    typeof configuration.locationState !== "string" ||
    !Object.hasOwn(STATE_IBGE_PREFIXES, configuration.locationState) ||
    !Number.isInteger(configuration.locationCityCode) ||
    !isBoundedString(configuration.locationCityName, 1, 120)
  ) {
    return false;
  }

  const cityCode = configuration.locationCityCode as number;
  return (
    cityCode >= 1_000_000 &&
    cityCode <= 9_999_999 &&
    String(cityCode).startsWith(
      STATE_IBGE_PREFIXES[configuration.locationState],
    )
  );
}

function hasValidStore(configuration: Record<string, unknown>): boolean {
  if (configuration.storeId === null && configuration.store === null) {
    return true;
  }
  if (
    !Number.isInteger(configuration.storeId) ||
    (configuration.storeId as number) < 1 ||
    !isObject(configuration.store) ||
    !Number.isInteger(configuration.store.id) ||
    configuration.store.id !== configuration.storeId ||
    !isBoundedString(configuration.store.name, 1, 160)
  ) {
    return false;
  }
  return true;
}

function hasValidTimeZone(configuration: Record<string, unknown>): boolean {
  const timeZone = configuration.timeZone;
  if (timeZone === undefined || timeZone === null) return true;
  if (typeof timeZone !== "string" || !timeZone.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function isDisplayConfigurationResponse(
  value: unknown,
): value is DisplayConfigurationResponse {
  if (!isObject(value) || !isObject(value.configuration)) return false;

  const configuration = value.configuration;
  return (
    typeof value.displayId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value.displayId,
    ) &&
    isBoundedString(value.name, 1, 120) &&
    Number.isInteger(value.configurationRevision) &&
    (value.configurationRevision as number) > 0 &&
    (value.contentRevision === undefined ||
      (Number.isInteger(value.contentRevision) &&
        (value.contentRevision as number) > 0)) &&
    (value.serverTime === undefined ||
      (typeof value.serverTime === "string" &&
        Number.isFinite(Date.parse(value.serverTime)))) &&
    typeof value.updatedAt === "string" &&
    Number.isFinite(Date.parse(value.updatedAt)) &&
    hasValidStore(configuration) &&
    hasValidLocation(configuration) &&
    hasValidTimeZone(configuration) &&
    Number.isInteger(configuration.listTransitionSeconds) &&
    (configuration.listTransitionSeconds as number) > 0 &&
    Number.isInteger(configuration.promoTransitionSeconds) &&
    (configuration.promoTransitionSeconds as number) > 0 &&
    typeof configuration.theme === "string" &&
    DISPLAY_THEMES.has(configuration.theme as DisplayTheme) &&
    isNullableBoundedString(configuration.footerText, 280) &&
    typeof configuration.verticalLayout === "boolean" &&
    typeof configuration.showLogo === "boolean" &&
    typeof configuration.promotionalOnly === "boolean" &&
    typeof configuration.showNews === "boolean"
  );
}
