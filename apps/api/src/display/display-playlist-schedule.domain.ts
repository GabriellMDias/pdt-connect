export type DisplayPlaylistScheduleTypeValue =
  | "SPECIFIC_PERIOD"
  | "WEEKLY"
  | "WEEKLY_WITH_DATE_RANGE";

export type DisplayPlaylistSchedule = {
  type: DisplayPlaylistScheduleTypeValue;
  specificStartLocal?: string | null;
  specificEndLocal?: string | null;
  weekdays?: number[];
  dailyStartTime?: string | null;
  dailyEndTime?: string | null;
  validFromLocalDate?: string | null;
  validUntilLocalDate?: string | null;
};

type LocalDateTime = {
  date: string;
  dateTime: string;
  minutes: number;
  weekday: number;
  year: number;
  month: number;
  day: number;
};

export function isPlaylistActive(
  schedule: DisplayPlaylistSchedule,
  dateTime: Date,
  timeZone: string,
): boolean {
  if (!(dateTime instanceof Date) || Number.isNaN(dateTime.getTime())) {
    throw new RangeError("dateTime must be a valid Date.");
  }
  const local = toLocalDateTime(dateTime, timeZone);

  if (schedule.type === "SPECIFIC_PERIOD") {
    if (!schedule.specificStartLocal || !schedule.specificEndLocal)
      return false;
    return (
      local.dateTime >= schedule.specificStartLocal &&
      local.dateTime < schedule.specificEndLocal
    );
  }

  const weekdays = new Set(schedule.weekdays ?? []);
  if (weekdays.size === 0) return false;

  const hasStart = Boolean(schedule.dailyStartTime);
  const hasEnd = Boolean(schedule.dailyEndTime);
  if (hasStart !== hasEnd) return false;

  let occurrenceDate = local.date;
  let occurrenceWeekday = local.weekday;
  let matchesTime = true;

  if (hasStart && hasEnd) {
    const start = minutesFromTime(schedule.dailyStartTime!);
    const end = minutesFromTime(schedule.dailyEndTime!);
    if (start === null || end === null || start === end) return false;

    if (start < end) {
      matchesTime = local.minutes >= start && local.minutes < end;
    } else if (local.minutes >= start) {
      matchesTime = true;
    } else if (local.minutes < end) {
      const previous = addLocalDays(local, -1);
      occurrenceDate = previous.date;
      occurrenceWeekday = previous.weekday;
      matchesTime = true;
    } else {
      matchesTime = false;
    }
  }

  if (!matchesTime || !weekdays.has(occurrenceWeekday)) return false;

  if (schedule.type === "WEEKLY_WITH_DATE_RANGE") {
    if (!schedule.validFromLocalDate || !schedule.validUntilLocalDate) {
      return false;
    }
    return (
      occurrenceDate >= schedule.validFromLocalDate &&
      occurrenceDate <= schedule.validUntilLocalDate
    );
  }

  return schedule.type === "WEEKLY";
}

function toLocalDateTime(dateTime: Date, timeZone: string): LocalDateTime {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(dateTime);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  const year = read("year");
  const month = read("month");
  const day = read("day");
  const hour = read("hour");
  const minute = read("minute");
  const date = `${pad(year, 4)}-${pad(month)}-${pad(day)}`;

  return {
    date,
    dateTime: `${date}T${pad(hour)}:${pad(minute)}`,
    minutes: hour * 60 + minute,
    weekday: isoWeekday(year, month, day),
    year,
    month,
    day,
  };
}

function addLocalDays(local: LocalDateTime, amount: number) {
  const date = new Date(
    Date.UTC(local.year, local.month - 1, local.day + amount),
  );
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  return {
    date: `${pad(year, 4)}-${pad(month)}-${pad(day)}`,
    weekday: isoWeekday(year, month, day),
  };
}

function isoWeekday(year: number, month: number, day: number) {
  const sundayBased = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return sundayBased === 0 ? 7 : sundayBased;
}

function minutesFromTime(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function pad(value: number, length = 2) {
  return String(value).padStart(length, "0");
}
