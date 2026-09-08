const WESTERN_AMAZONAS_CITY_CODES = new Set([
  1300060, // Amaturá
  1300201, // Atalaia do Norte
  1300607, // Benjamin Constant
  1301407, // Eirunepé
  1301506, // Envira
  1301654, // Guajará
  1301803, // Ipixuna
  1301951, // Itamarati
  1302306, // Jutaí
  1303908, // São Paulo de Olivença
  1304062, // Tabatinga
]);

const BRAZIL_STATE_TIME_ZONES: Readonly<Record<string, string>> = Object.freeze(
  {
    AC: "America/Rio_Branco",
    AL: "America/Maceio",
    AP: "America/Belem",
    AM: "America/Manaus",
    BA: "America/Bahia",
    CE: "America/Fortaleza",
    DF: "America/Sao_Paulo",
    ES: "America/Sao_Paulo",
    GO: "America/Sao_Paulo",
    MA: "America/Fortaleza",
    MT: "America/Cuiaba",
    MS: "America/Campo_Grande",
    MG: "America/Sao_Paulo",
    PA: "America/Belem",
    PB: "America/Fortaleza",
    PR: "America/Sao_Paulo",
    PE: "America/Recife",
    PI: "America/Fortaleza",
    RJ: "America/Sao_Paulo",
    RN: "America/Fortaleza",
    RS: "America/Sao_Paulo",
    RO: "America/Porto_Velho",
    RR: "America/Boa_Vista",
    SC: "America/Sao_Paulo",
    SP: "America/Sao_Paulo",
    SE: "America/Maceio",
    TO: "America/Araguaina",
  },
);

export function resolveBrazilTimeZone(
  stateCode?: string | null,
  cityCode?: number | null,
): string | null {
  if (!stateCode) return null;
  const normalizedState = stateCode.trim().toUpperCase();
  if (
    normalizedState === "AM" &&
    cityCode != null &&
    WESTERN_AMAZONAS_CITY_CODES.has(cityCode)
  ) {
    return "America/Eirunepe";
  }
  return BRAZIL_STATE_TIME_ZONES[normalizedState] ?? null;
}

export function isValidIanaTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}
