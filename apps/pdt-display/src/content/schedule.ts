import type {
  ContentPlaylist,
  ContentSchedule,
  DisplayContentManifest,
} from "./content-manifest";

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
  schedule: ContentSchedule,
  dateTime: Date,
  timeZone: string,
): boolean {
  if (!(dateTime instanceof Date) || Number.isNaN(dateTime.getTime())) {
    throw new RangeError("dateTime must be a valid Date.");
  }
  const local = toLocalDateTime(dateTime, timeZone);
  if (schedule.type === "SPECIFIC_PERIOD") {
    return Boolean(
      schedule.specificStartLocal &&
        schedule.specificEndLocal &&
        local.dateTime >= schedule.specificStartLocal &&
        local.dateTime < schedule.specificEndLocal,
    );
  }

  const weekdays = new Set(schedule.weekdays);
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
    } else {
      matchesTime = false;
    }
  }
  if (!matchesTime || !weekdays.has(occurrenceWeekday)) return false;
  if (schedule.type === "WEEKLY_WITH_DATE_RANGE") {
    return Boolean(
      schedule.validFromLocalDate &&
        schedule.validUntilLocalDate &&
        occurrenceDate >= schedule.validFromLocalDate &&
        occurrenceDate <= schedule.validUntilLocalDate,
    );
  }
  return schedule.type === "WEEKLY";
}

export function eligiblePlaylists(
  manifest: DisplayContentManifest,
  dateTime: Date,
): ContentPlaylist[] {
  return manifest.playlists
    .filter(
      (playlist) =>
        playlist.active &&
        isPlaylistActive(playlist.schedule, dateTime, manifest.timeZone),
    )
    .sort((left, right) => left.order - right.order);
}

export function findNextScheduleChange(
  manifest: DisplayContentManifest,
  now: Date,
): string | null {
  const baseline = eligiblePlaylists(manifest, now)
    .map((playlist) => playlist.playlistId)
    .join(",");
  const candidates = scheduleCandidates(manifest, now);
  for (const candidate of candidates) {
    const current = eligiblePlaylists(manifest, candidate)
      .map((playlist) => playlist.playlistId)
      .join(",");
    if (current !== baseline) return candidate.toISOString();
  }
  return null;
}

function scheduleCandidates(
  manifest: DisplayContentManifest,
  now: Date,
): Date[] {
  const localNow = toLocalDateTime(now, manifest.timeZone);
  const walls = new Set<string>();
  for (const playlist of manifest.playlists.filter((item) => item.active)) {
    const schedule = playlist.schedule;
    if (schedule.type === "SPECIFIC_PERIOD") {
      if (schedule.specificStartLocal) walls.add(schedule.specificStartLocal);
      if (schedule.specificEndLocal) walls.add(schedule.specificEndLocal);
      continue;
    }
    const starts = [localNow.date];
    if (
      schedule.type === "WEEKLY_WITH_DATE_RANGE" &&
      schedule.validFromLocalDate &&
      schedule.validFromLocalDate > localNow.date
    ) {
      starts.push(schedule.validFromLocalDate);
    }
    for (const startDate of starts) {
      const parts = parseDate(startDate);
      for (let offset = -1; offset <= 8; offset += 1) {
        const day = addDate(parts.year, parts.month, parts.day, offset);
        if (!schedule.weekdays.includes(day.weekday)) continue;
        if (schedule.dailyStartTime && schedule.dailyEndTime) {
          walls.add(`${day.date}T${schedule.dailyStartTime}`);
          const endDay =
            schedule.dailyEndTime < schedule.dailyStartTime
              ? addDate(day.year, day.month, day.day, 1)
              : day;
          walls.add(`${endDay.date}T${schedule.dailyEndTime}`);
        } else {
          walls.add(`${day.date}T00:00`);
          const next = addDate(day.year, day.month, day.day, 1);
          walls.add(`${next.date}T00:00`);
        }
      }
    }
  }
  return [...walls]
    .map((wall) => zonedWallTimeToDate(wall, manifest.timeZone))
    .filter((candidate) => candidate.getTime() > now.getTime())
    .sort((left, right) => left.getTime() - right.getTime());
}

function zonedWallTimeToDate(value: string, timeZone: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return new Date(Number.NaN);
  const target = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
  );
  let guess = target;
  for (let iteration = 0; iteration < 3; iteration += 1) {
    const local = toLocalDateTime(new Date(guess), timeZone);
    const represented = Date.UTC(
      local.year,
      local.month - 1,
      local.day,
      Math.floor(local.minutes / 60),
      local.minutes % 60,
    );
    guess += target - represented;
  }
  return new Date(guess);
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
  return addDate(local.year, local.month, local.day, amount);
}

function addDate(year: number, month: number, day: number, amount: number) {
  const date = new Date(Date.UTC(year, month - 1, day + amount));
  const nextYear = date.getUTCFullYear();
  const nextMonth = date.getUTCMonth() + 1;
  const nextDay = date.getUTCDate();
  return {
    year: nextYear,
    month: nextMonth,
    day: nextDay,
    date: `${pad(nextYear, 4)}-${pad(nextMonth)}-${pad(nextDay)}`,
    weekday: isoWeekday(nextYear, nextMonth, nextDay),
  };
}

function parseDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return { year, month, day };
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
