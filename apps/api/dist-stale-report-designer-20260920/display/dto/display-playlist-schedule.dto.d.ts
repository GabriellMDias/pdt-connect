import { DisplayPlaylistScheduleType } from "@prisma/client";
export declare class DisplayPlaylistScheduleDto {
    type: DisplayPlaylistScheduleType;
    specificStartLocal?: string;
    specificEndLocal?: string;
    weekdays?: number[];
    dailyStartTime?: string;
    dailyEndTime?: string;
    validFromLocalDate?: string;
    validUntilLocalDate?: string;
}
