"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBrazilTimeZone = resolveBrazilTimeZone;
exports.isValidIanaTimeZone = isValidIanaTimeZone;
const WESTERN_AMAZONAS_CITY_CODES = new Set([
    1300060,
    1300201,
    1300607,
    1301407,
    1301506,
    1301654,
    1301803,
    1301951,
    1302306,
    1303908,
    1304062,
]);
const BRAZIL_STATE_TIME_ZONES = Object.freeze({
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
});
function resolveBrazilTimeZone(stateCode, cityCode) {
    if (!stateCode)
        return null;
    const normalizedState = stateCode.trim().toUpperCase();
    if (normalizedState === "AM" &&
        cityCode != null &&
        WESTERN_AMAZONAS_CITY_CODES.has(cityCode)) {
        return "America/Eirunepe";
    }
    return BRAZIL_STATE_TIME_ZONES[normalizedState] ?? null;
}
function isValidIanaTimeZone(timeZone) {
    try {
        new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
        return true;
    }
    catch {
        return false;
    }
}
//# sourceMappingURL=display-timezone.js.map