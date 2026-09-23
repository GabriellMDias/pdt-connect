import { BadRequestException } from "@nestjs/common";
import { ReportScheduleParameterMode } from "@prisma/client";

export type ScheduledParameterValue = {
  mode: ReportScheduleParameterMode;
  value?: unknown;
  days?: number;
};

export function resolveScheduledParameters(
  definitions: Array<{ name: string; type?: string; required?: boolean }>,
  raw: Record<string, ScheduledParameterValue>,
  now: Date,
  timezone: string,
) {
  const known = new Set(definitions.map((item) => item.name));
  const unknown = Object.keys(raw).filter((name) => !known.has(name));
  if (unknown.length)
    throw new BadRequestException(
      `Parâmetro(s) inexistente(s): ${unknown.join(", ")}.`,
    );

  const values: Record<string, unknown> = {};
  for (const definition of definitions) {
    const configured = raw[definition.name];
    if (!configured) continue;
    if (!Object.values(ReportScheduleParameterMode).includes(configured.mode))
      throw new BadRequestException(
        `Modo inválido para o parâmetro ${definition.name}.`,
      );
    if (
      configured.mode !== ReportScheduleParameterMode.STATIC &&
      !["date", "datetime"].includes(String(definition.type ?? ""))
    )
      throw new BadRequestException(
        `O parâmetro ${definition.name} não aceita valor relativo de data.`,
      );
    values[definition.name] = resolveValue(configured, now, timezone);
  }
  return values;
}

function resolveValue(
  configured: ScheduledParameterValue,
  now: Date,
  timezone: string,
) {
  if (configured.mode === ReportScheduleParameterMode.STATIC)
    return configured.value;

  const local = localCalendarDate(now, timezone);
  switch (configured.mode) {
    case ReportScheduleParameterMode.TODAY:
      return formatYmd(local);
    case ReportScheduleParameterMode.YESTERDAY:
      return formatYmd(addDays(local, -1));
    case ReportScheduleParameterMode.START_OF_MONTH:
      return formatYmd(new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1)));
    case ReportScheduleParameterMode.END_OF_MONTH:
      return formatYmd(new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 0)));
    case ReportScheduleParameterMode.DAYS_AGO: {
      const days = configured.days;
      if (!Number.isInteger(days) || Number(days) < 0 || Number(days) > 3650)
        throw new BadRequestException("DAYS_AGO exige days entre 0 e 3650.");
      return formatYmd(addDays(local, -Number(days)));
    }
    default:
      throw new BadRequestException("Modo relativo de parâmetro inválido.");
  }
}

function localCalendarDate(now: Date, timezone: string) {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
  } catch {
    throw new BadRequestException("Timezone inválido.");
  }
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return new Date(Date.UTC(read("year"), read("month") - 1, read("day")));
}

function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * 86_400_000);
}

function formatYmd(date: Date) {
  return date.toISOString().slice(0, 10);
}
