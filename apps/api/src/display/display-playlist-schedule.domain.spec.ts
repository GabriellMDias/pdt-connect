import {
  DisplayPlaylistSchedule,
  isPlaylistActive,
} from "./display-playlist-schedule.domain";
import { resolveBrazilTimeZone } from "./display-timezone";

const saoPaulo = "America/Sao_Paulo";
const weekly: DisplayPlaylistSchedule = {
  type: "WEEKLY",
  weekdays: [1, 3, 5],
  dailyStartTime: "08:00",
  dailyEndTime: "18:00",
};

describe("isPlaylistActive", () => {
  it("avalia período específico dentro e fora, com início inclusivo e fim exclusivo", () => {
    const schedule: DisplayPlaylistSchedule = {
      type: "SPECIFIC_PERIOD",
      specificStartLocal: "2026-09-06T12:00",
      specificEndLocal: "2026-09-09T15:00",
    };

    expect(
      isPlaylistActive(schedule, new Date("2026-09-06T15:00:00Z"), saoPaulo),
    ).toBe(true);
    expect(
      isPlaylistActive(schedule, new Date("2026-09-09T17:59:59Z"), saoPaulo),
    ).toBe(true);
    expect(
      isPlaylistActive(schedule, new Date("2026-09-09T18:00:00Z"), saoPaulo),
    ).toBe(false);
    expect(
      isPlaylistActive(schedule, new Date("2026-09-06T14:59:59Z"), saoPaulo),
    ).toBe(false);
  });

  it("avalia recorrência semanal no dia e horário selecionados", () => {
    expect(
      isPlaylistActive(weekly, new Date("2026-09-07T12:00:00Z"), saoPaulo),
    ).toBe(true);
    expect(
      isPlaylistActive(weekly, new Date("2026-09-07T22:00:00Z"), saoPaulo),
    ).toBe(false);
  });

  it("rejeita dia da semana não selecionado", () => {
    expect(
      isPlaylistActive(weekly, new Date("2026-09-08T12:00:00Z"), saoPaulo),
    ).toBe(false);
  });

  it("considera o dia inteiro quando não há horários", () => {
    const schedule: DisplayPlaylistSchedule = {
      type: "WEEKLY",
      weekdays: [2],
    };
    expect(
      isPlaylistActive(schedule, new Date("2026-09-08T03:00:00Z"), saoPaulo),
    ).toBe(true);
    expect(
      isPlaylistActive(schedule, new Date("2026-09-09T02:59:59Z"), saoPaulo),
    ).toBe(true);
  });

  it("respeita início e fim inclusivos da validade semanal", () => {
    const schedule: DisplayPlaylistSchedule = {
      type: "WEEKLY_WITH_DATE_RANGE",
      weekdays: [1, 2, 3, 4, 5],
      dailyStartTime: "08:00",
      dailyEndTime: "18:00",
      validFromLocalDate: "2026-09-06",
      validUntilLocalDate: "2026-09-30",
    };
    expect(
      isPlaylistActive(schedule, new Date("2026-09-07T12:00:00Z"), saoPaulo),
    ).toBe(true);
    expect(
      isPlaylistActive(schedule, new Date("2026-10-01T12:00:00Z"), saoPaulo),
    ).toBe(false);
  });

  it("atribui a madrugada ao dia anterior em intervalo que atravessa meia-noite", () => {
    const schedule: DisplayPlaylistSchedule = {
      type: "WEEKLY",
      weekdays: [1],
      dailyStartTime: "22:00",
      dailyEndTime: "02:00",
    };
    expect(
      isPlaylistActive(schedule, new Date("2026-09-08T01:00:00Z"), saoPaulo),
    ).toBe(true);
    expect(
      isPlaylistActive(schedule, new Date("2026-09-08T04:00:00Z"), saoPaulo),
    ).toBe(true);
    expect(
      isPlaylistActive(schedule, new Date("2026-09-08T05:00:00Z"), saoPaulo),
    ).toBe(false);
  });

  it("interpreta o mesmo instante conforme o timezone informado", () => {
    const schedule: DisplayPlaylistSchedule = {
      type: "WEEKLY",
      weekdays: [7],
      dailyStartTime: "22:00",
      dailyEndTime: "23:00",
    };
    const instant = new Date("2026-09-07T01:30:00Z");
    expect(isPlaylistActive(schedule, instant, saoPaulo)).toBe(true);
    expect(isPlaylistActive(schedule, instant, "America/Manaus")).toBe(false);
  });

  it("trata exatamente o início como ativo e exatamente o fim como inativo", () => {
    const schedule: DisplayPlaylistSchedule = {
      type: "WEEKLY",
      weekdays: [1],
      dailyStartTime: "08:00",
      dailyEndTime: "18:00",
    };
    expect(
      isPlaylistActive(schedule, new Date("2026-09-07T11:00:00Z"), saoPaulo),
    ).toBe(true);
    expect(
      isPlaylistActive(schedule, new Date("2026-09-07T21:00:00Z"), saoPaulo),
    ).toBe(false);
  });
});

describe("resolveBrazilTimeZone", () => {
  it("usa o município para distinguir o oeste do Amazonas", () => {
    expect(resolveBrazilTimeZone("AM", 1301407)).toBe("America/Eirunepe");
    expect(resolveBrazilTimeZone("AM", 1302603)).toBe("America/Manaus");
  });

  it("resolve as demais localidades pelo timezone IANA da UF", () => {
    expect(resolveBrazilTimeZone("SP", 3550308)).toBe("America/Sao_Paulo");
    expect(resolveBrazilTimeZone("AC", 1200401)).toBe("America/Rio_Branco");
  });
});
