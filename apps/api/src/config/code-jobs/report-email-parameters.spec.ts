import { BadRequestException } from "@nestjs/common";
import { ReportScheduleParameterMode } from "@prisma/client";
import { resolveScheduledParameters } from "./report-email-parameters";

describe("resolveScheduledParameters", () => {
  const definitions = [
    { name: "data", type: "date" },
    { name: "loja", type: "integer" },
  ];

  it("resolves typed relative dates in the schedule timezone", () => {
    const result = resolveScheduledParameters(
      definitions,
      {
        data: { mode: ReportScheduleParameterMode.YESTERDAY },
        loja: { mode: ReportScheduleParameterMode.STATIC, value: 1 },
      },
      new Date("2026-09-20T02:00:00.000Z"),
      "America/Sao_Paulo",
    );
    expect(result).toEqual({ data: "2026-09-18", loja: 1 });
  });

  it("supports start/end of month and DAYS_AGO without magic strings", () => {
    const now = new Date("2026-03-01T12:00:00.000Z");
    expect(
      resolveScheduledParameters(
        [{ name: "start", type: "date" }, { name: "end", type: "date" }],
        {
          start: { mode: ReportScheduleParameterMode.START_OF_MONTH },
          end: { mode: ReportScheduleParameterMode.DAYS_AGO, days: 1 },
        },
        now,
        "America/Sao_Paulo",
      ),
    ).toEqual({ start: "2026-03-01", end: "2026-02-28" });
  });

  it("rejects relative date modes for non-date parameters", () => {
    expect(() =>
      resolveScheduledParameters(
        [{ name: "loja", type: "integer" }],
        { loja: { mode: ReportScheduleParameterMode.TODAY } },
        new Date(),
        "America/Sao_Paulo",
      ),
    ).toThrow(BadRequestException);
  });
});
