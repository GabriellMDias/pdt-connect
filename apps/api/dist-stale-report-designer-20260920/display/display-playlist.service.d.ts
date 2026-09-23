import { PrismaService } from "src/db/prisma/prisma.service";
import { CreateDisplayPlaylistAssignmentDto } from "./dto/create-display-playlist-assignment.dto";
import { ReorderDisplayPlaylistAssignmentsDto } from "./dto/reorder-display-playlist-assignments.dto";
import { ToggleDisplayPlaylistAssignmentDto } from "./dto/toggle-display-playlist-assignment.dto";
import { UpdateDisplayPlaylistAssignmentDto } from "./dto/update-display-playlist-assignment.dto";
export declare class DisplayPlaylistService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    list(displayId: string): Promise<{
        displayId: string;
        configurationRevision: number;
        contentRevision: number;
        timeZone: string;
        locationState: string;
        locationCityCode: number;
        locationCityName: string;
        items: {
            id: string;
            position: number;
            active: boolean;
            createdAt: Date;
            updatedAt: Date;
            schedule: {
                type: import(".prisma/client").$Enums.DisplayPlaylistScheduleType;
                specificStartLocal: string;
                specificEndLocal: string;
                weekdays: number[];
                dailyStartTime: string;
                dailyEndTime: string;
                validFromLocalDate: string;
                validUntilLocalDate: string;
            };
            playlist: {
                id: string;
                title: string;
                defaultDisplaySeconds: number;
                mediaCount: number;
                totalSizeBytes: string;
            };
        }[];
    }>;
    create(displayId: string, dto: CreateDisplayPlaylistAssignmentDto): Promise<{
        displayId: string;
        configurationRevision: number;
        contentRevision: number;
        timeZone: string;
        locationState: string;
        locationCityCode: number;
        locationCityName: string;
        items: {
            id: string;
            position: number;
            active: boolean;
            createdAt: Date;
            updatedAt: Date;
            schedule: {
                type: import(".prisma/client").$Enums.DisplayPlaylistScheduleType;
                specificStartLocal: string;
                specificEndLocal: string;
                weekdays: number[];
                dailyStartTime: string;
                dailyEndTime: string;
                validFromLocalDate: string;
                validUntilLocalDate: string;
            };
            playlist: {
                id: string;
                title: string;
                defaultDisplaySeconds: number;
                mediaCount: number;
                totalSizeBytes: string;
            };
        }[];
    }>;
    update(displayId: string, assignmentId: string, dto: UpdateDisplayPlaylistAssignmentDto): Promise<{
        displayId: string;
        configurationRevision: number;
        contentRevision: number;
        timeZone: string;
        locationState: string;
        locationCityCode: number;
        locationCityName: string;
        items: {
            id: string;
            position: number;
            active: boolean;
            createdAt: Date;
            updatedAt: Date;
            schedule: {
                type: import(".prisma/client").$Enums.DisplayPlaylistScheduleType;
                specificStartLocal: string;
                specificEndLocal: string;
                weekdays: number[];
                dailyStartTime: string;
                dailyEndTime: string;
                validFromLocalDate: string;
                validUntilLocalDate: string;
            };
            playlist: {
                id: string;
                title: string;
                defaultDisplaySeconds: number;
                mediaCount: number;
                totalSizeBytes: string;
            };
        }[];
    }>;
    toggle(displayId: string, assignmentId: string, dto: ToggleDisplayPlaylistAssignmentDto): Promise<{
        displayId: string;
        configurationRevision: number;
        contentRevision: number;
        timeZone: string;
        locationState: string;
        locationCityCode: number;
        locationCityName: string;
        items: {
            id: string;
            position: number;
            active: boolean;
            createdAt: Date;
            updatedAt: Date;
            schedule: {
                type: import(".prisma/client").$Enums.DisplayPlaylistScheduleType;
                specificStartLocal: string;
                specificEndLocal: string;
                weekdays: number[];
                dailyStartTime: string;
                dailyEndTime: string;
                validFromLocalDate: string;
                validUntilLocalDate: string;
            };
            playlist: {
                id: string;
                title: string;
                defaultDisplaySeconds: number;
                mediaCount: number;
                totalSizeBytes: string;
            };
        }[];
    }>;
    remove(displayId: string, assignmentId: string): Promise<{
        displayId: string;
        configurationRevision: number;
        contentRevision: number;
        timeZone: string;
        locationState: string;
        locationCityCode: number;
        locationCityName: string;
        items: {
            id: string;
            position: number;
            active: boolean;
            createdAt: Date;
            updatedAt: Date;
            schedule: {
                type: import(".prisma/client").$Enums.DisplayPlaylistScheduleType;
                specificStartLocal: string;
                specificEndLocal: string;
                weekdays: number[];
                dailyStartTime: string;
                dailyEndTime: string;
                validFromLocalDate: string;
                validUntilLocalDate: string;
            };
            playlist: {
                id: string;
                title: string;
                defaultDisplaySeconds: number;
                mediaCount: number;
                totalSizeBytes: string;
            };
        }[];
    }>;
    reorder(displayId: string, dto: ReorderDisplayPlaylistAssignmentsDto): Promise<{
        displayId: string;
        configurationRevision: number;
        contentRevision: number;
        timeZone: string;
        locationState: string;
        locationCityCode: number;
        locationCityName: string;
        items: {
            id: string;
            position: number;
            active: boolean;
            createdAt: Date;
            updatedAt: Date;
            schedule: {
                type: import(".prisma/client").$Enums.DisplayPlaylistScheduleType;
                specificStartLocal: string;
                specificEndLocal: string;
                weekdays: number[];
                dailyStartTime: string;
                dailyEndTime: string;
                validFromLocalDate: string;
                validUntilLocalDate: string;
            };
            playlist: {
                id: string;
                title: string;
                defaultDisplaySeconds: number;
                mediaCount: number;
                totalSizeBytes: string;
            };
        }[];
    }>;
    private normalizeSchedule;
    private assertLocalDateTime;
    private assertLocalDate;
    private assertLocalTime;
    private validDateParts;
    private assertDisplayCanSchedule;
    private assertDisplayExists;
    private lockDisplay;
    private replacePositions;
    private touchDisplay;
    private toAssignment;
    private invalidSchedule;
    private displayNotFound;
    private playlistNotFound;
    private assignmentNotFound;
}
