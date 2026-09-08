import type { DisplayPlaylistSchedule } from "./types";

const WEEKDAY_LABELS: Record<number, string> = {
  1: "Seg",
  2: "Ter",
  3: "Qua",
  4: "Qui",
  5: "Sex",
  6: "Sáb",
  7: "Dom",
};

export function formatScheduleSummary(schedule: DisplayPlaylistSchedule) {
  if (schedule.type === "SPECIFIC_PERIOD") {
    return `${formatLocalDateTime(schedule.specificStartLocal)} → ${formatLocalDateTime(schedule.specificEndLocal)}`;
  }

  const days = formatWeekdays(schedule.weekdays);
  const time =
    schedule.dailyStartTime && schedule.dailyEndTime
      ? `${schedule.dailyStartTime}–${schedule.dailyEndTime}`
      : "Dia inteiro";

  if (schedule.type === "WEEKLY_WITH_DATE_RANGE") {
    return `${formatLocalDate(schedule.validFromLocalDate)}–${formatLocalDate(schedule.validUntilLocalDate)} • ${days} • ${time}`;
  }
  return `${days} • ${time}`;
}

export function formatWeekdays(values: number[]) {
  const days = [...new Set(values)].sort((left, right) => left - right);
  if (
    days.length >= 3 &&
    days.every((day, index) => index === 0 || day === days[index - 1]! + 1)
  ) {
    return `${WEEKDAY_LABELS[days[0]!] ?? "-"}–${WEEKDAY_LABELS[days.at(-1)!] ?? "-"}`;
  }
  return days.map((day) => WEEKDAY_LABELS[day] ?? String(day)).join(", ");
}

function formatLocalDateTime(value: string | null) {
  if (!value) return "-";
  const [date, time] = value.split("T");
  return `${formatLocalDate(date ?? null)} ${time ?? ""}`.trim();
}

function formatLocalDate(value: string | null) {
  if (!value) return "-";
  const [year, month, day] = value.split("-");
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}
