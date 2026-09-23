export type DisplayPlaylistScheduleTypeValue = "SPECIFIC_PERIOD" | "WEEKLY" | "WEEKLY_WITH_DATE_RANGE";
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
export declare function isPlaylistActive(schedule: DisplayPlaylistSchedule, dateTime: Date, timeZone: string): boolean;
