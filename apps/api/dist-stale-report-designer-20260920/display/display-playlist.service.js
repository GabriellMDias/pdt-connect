"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DisplayPlaylistService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../db/prisma/prisma.service");
const display_timezone_1 = require("./display-timezone");
const ASSIGNMENT_INCLUDE = {
    playlist: {
        include: {
            items: {
                orderBy: { position: "asc" },
                select: {
                    id: true,
                    media: { select: { id: true, type: true, sizeBytes: true } },
                },
            },
        },
    },
};
let DisplayPlaylistService = class DisplayPlaylistService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async list(displayId) {
        const display = await this.prisma.display.findUnique({
            where: { id: displayId },
            select: {
                id: true,
                configurationRevision: true,
                contentRevision: true,
                locationState: true,
                locationCityCode: true,
                locationCityName: true,
                timeZone: true,
                playlistAssignments: {
                    orderBy: { position: "asc" },
                    include: ASSIGNMENT_INCLUDE,
                },
            },
        });
        if (!display)
            throw this.displayNotFound();
        return {
            displayId: display.id,
            configurationRevision: display.configurationRevision,
            contentRevision: display.contentRevision,
            timeZone: display.timeZone,
            locationState: display.locationState,
            locationCityCode: display.locationCityCode,
            locationCityName: display.locationCityName,
            items: display.playlistAssignments.map((assignment) => this.toAssignment(assignment)),
        };
    }
    async create(displayId, dto) {
        const schedule = this.normalizeSchedule(dto.schedule);
        try {
            await this.prisma.$transaction(async (tx) => {
                await this.lockDisplay(tx, displayId);
                await this.assertDisplayCanSchedule(tx, displayId);
                const playlist = await tx.displayMediaPlaylist.findUnique({
                    where: { id: dto.playlistId },
                    select: { id: true },
                });
                if (!playlist)
                    throw this.playlistNotFound();
                const lastPosition = await tx.displayMediaPlaylistAssignment.aggregate({
                    where: { displayId },
                    _max: { position: true },
                });
                await tx.displayMediaPlaylistAssignment.create({
                    data: {
                        displayId,
                        playlistId: dto.playlistId,
                        position: (lastPosition._max.position ?? -1) + 1,
                        active: dto.active ?? true,
                        ...schedule,
                    },
                });
                await this.touchDisplay(tx, displayId);
            });
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError &&
                error.code === "P2002") {
                throw new common_1.ConflictException({
                    code: "display_playlist_already_assigned",
                    message: "Esta playlist já está associada ao Display.",
                });
            }
            throw error;
        }
        return this.list(displayId);
    }
    async update(displayId, assignmentId, dto) {
        const schedule = this.normalizeSchedule(dto.schedule);
        await this.prisma.$transaction(async (tx) => {
            await this.lockDisplay(tx, displayId);
            await this.assertDisplayCanSchedule(tx, displayId);
            const updated = await tx.displayMediaPlaylistAssignment.updateMany({
                where: { id: assignmentId, displayId },
                data: schedule,
            });
            if (updated.count !== 1)
                throw this.assignmentNotFound();
            await this.touchDisplay(tx, displayId);
        });
        return this.list(displayId);
    }
    async toggle(displayId, assignmentId, dto) {
        await this.prisma.$transaction(async (tx) => {
            await this.lockDisplay(tx, displayId);
            await this.assertDisplayExists(tx, displayId);
            const updated = await tx.displayMediaPlaylistAssignment.updateMany({
                where: { id: assignmentId, displayId },
                data: { active: dto.active },
            });
            if (updated.count !== 1)
                throw this.assignmentNotFound();
            await this.touchDisplay(tx, displayId);
        });
        return this.list(displayId);
    }
    async remove(displayId, assignmentId) {
        await this.prisma.$transaction(async (tx) => {
            await this.lockDisplay(tx, displayId);
            await this.assertDisplayExists(tx, displayId);
            const removed = await tx.displayMediaPlaylistAssignment.deleteMany({
                where: { id: assignmentId, displayId },
            });
            if (removed.count !== 1)
                throw this.assignmentNotFound();
            const remaining = await tx.displayMediaPlaylistAssignment.findMany({
                where: { displayId },
                orderBy: { position: "asc" },
                select: { id: true },
            });
            await this.replacePositions(tx, remaining.map((item) => item.id));
            await this.touchDisplay(tx, displayId);
        });
        return this.list(displayId);
    }
    async reorder(displayId, dto) {
        await this.prisma.$transaction(async (tx) => {
            await this.lockDisplay(tx, displayId);
            await this.assertDisplayExists(tx, displayId);
            const current = await tx.displayMediaPlaylistAssignment.findMany({
                where: { displayId },
                select: { id: true },
            });
            const currentIds = new Set(current.map((item) => item.id));
            if (currentIds.size !== dto.assignmentIds.length ||
                dto.assignmentIds.some((id) => !currentIds.has(id))) {
                throw new common_1.BadRequestException({
                    code: "display_playlist_invalid_order",
                    message: "A nova ordem deve conter todas as associações atuais exatamente uma vez.",
                });
            }
            await this.replacePositions(tx, dto.assignmentIds);
            await this.touchDisplay(tx, displayId);
        });
        return this.list(displayId);
    }
    normalizeSchedule(dto) {
        if (!dto)
            throw this.invalidSchedule("Informe a regra de agendamento.");
        const has = (value) => value !== null && value !== undefined && value !== "";
        const weeklyFields = [
            dto.weekdays,
            dto.dailyStartTime,
            dto.dailyEndTime,
            dto.validFromLocalDate,
            dto.validUntilLocalDate,
        ];
        if (dto.type === client_1.DisplayPlaylistScheduleType.SPECIFIC_PERIOD) {
            if (!has(dto.specificStartLocal) || !has(dto.specificEndLocal)) {
                throw this.invalidSchedule("Informe o início e o fim do período específico.");
            }
            if (weeklyFields.some(has)) {
                throw this.invalidSchedule("O período específico não aceita campos de recorrência.");
            }
            this.assertLocalDateTime(dto.specificStartLocal, "Data/hora inicial");
            this.assertLocalDateTime(dto.specificEndLocal, "Data/hora final");
            if (dto.specificEndLocal <= dto.specificStartLocal) {
                throw this.invalidSchedule("A data/hora final deve ser posterior à inicial.");
            }
            return {
                scheduleType: dto.type,
                specificStartLocal: dto.specificStartLocal,
                specificEndLocal: dto.specificEndLocal,
                weekdays: [],
                dailyStartTime: null,
                dailyEndTime: null,
                validFromLocalDate: null,
                validUntilLocalDate: null,
            };
        }
        if (has(dto.specificStartLocal) || has(dto.specificEndLocal)) {
            throw this.invalidSchedule("A recorrência semanal não aceita período específico.");
        }
        const weekdays = [...(dto.weekdays ?? [])].sort((a, b) => a - b);
        if (weekdays.length === 0 || new Set(weekdays).size !== weekdays.length) {
            throw this.invalidSchedule("Selecione ao menos um dia da semana, sem repetições.");
        }
        if (weekdays.some((day) => !Number.isInteger(day) || day < 1 || day > 7)) {
            throw this.invalidSchedule("Os dias da semana devem usar valores ISO de 1 a 7.");
        }
        const hasStartTime = has(dto.dailyStartTime);
        const hasEndTime = has(dto.dailyEndTime);
        if (hasStartTime !== hasEndTime) {
            throw this.invalidSchedule("Informe os horários inicial e final, ou deixe ambos vazios.");
        }
        if (hasStartTime) {
            this.assertLocalTime(dto.dailyStartTime, "Horário inicial");
            this.assertLocalTime(dto.dailyEndTime, "Horário final");
            if (dto.dailyStartTime === dto.dailyEndTime) {
                throw this.invalidSchedule("Os horários inicial e final devem ser diferentes.");
            }
        }
        if (dto.type === client_1.DisplayPlaylistScheduleType.WEEKLY) {
            if (has(dto.validFromLocalDate) || has(dto.validUntilLocalDate)) {
                throw this.invalidSchedule("A recorrência semanal simples não aceita período de validade.");
            }
            return {
                scheduleType: dto.type,
                specificStartLocal: null,
                specificEndLocal: null,
                weekdays,
                dailyStartTime: dto.dailyStartTime ?? null,
                dailyEndTime: dto.dailyEndTime ?? null,
                validFromLocalDate: null,
                validUntilLocalDate: null,
            };
        }
        if (dto.type !== client_1.DisplayPlaylistScheduleType.WEEKLY_WITH_DATE_RANGE) {
            throw this.invalidSchedule("Tipo de agendamento inválido.");
        }
        if (!has(dto.validFromLocalDate) || !has(dto.validUntilLocalDate)) {
            throw this.invalidSchedule("Informe as datas inicial e final da validade.");
        }
        this.assertLocalDate(dto.validFromLocalDate, "Data inicial");
        this.assertLocalDate(dto.validUntilLocalDate, "Data final");
        if (dto.validUntilLocalDate < dto.validFromLocalDate) {
            throw this.invalidSchedule("A data final da validade não pode ser anterior à inicial.");
        }
        return {
            scheduleType: dto.type,
            specificStartLocal: null,
            specificEndLocal: null,
            weekdays,
            dailyStartTime: dto.dailyStartTime ?? null,
            dailyEndTime: dto.dailyEndTime ?? null,
            validFromLocalDate: dto.validFromLocalDate,
            validUntilLocalDate: dto.validUntilLocalDate,
        };
    }
    assertLocalDateTime(value, label) {
        const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
        if (!match ||
            !this.validDateParts(match) ||
            Number(match[4]) > 23 ||
            Number(match[5]) > 59) {
            throw this.invalidSchedule(`${label} é inválida.`);
        }
    }
    assertLocalDate(value, label) {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
        if (!match || !this.validDateParts(match)) {
            throw this.invalidSchedule(`${label} é inválida.`);
        }
    }
    assertLocalTime(value, label) {
        const match = /^(\d{2}):(\d{2})$/.exec(value);
        if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) {
            throw this.invalidSchedule(`${label} é inválido.`);
        }
    }
    validDateParts(match) {
        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);
        const date = new Date(Date.UTC(year, month - 1, day));
        return (year >= 1 &&
            date.getUTCFullYear() === year &&
            date.getUTCMonth() === month - 1 &&
            date.getUTCDate() === day);
    }
    async assertDisplayCanSchedule(tx, displayId) {
        const display = await tx.display.findUnique({
            where: { id: displayId },
            select: { id: true, timeZone: true },
        });
        if (!display)
            throw this.displayNotFound();
        if (!display.timeZone || !(0, display_timezone_1.isValidIanaTimeZone)(display.timeZone)) {
            throw new common_1.BadRequestException({
                code: "display_timezone_required",
                message: "Configure o Estado e a Cidade do Display antes de associar agendamentos.",
            });
        }
    }
    async assertDisplayExists(tx, displayId) {
        const display = await tx.display.findUnique({
            where: { id: displayId },
            select: { id: true },
        });
        if (!display)
            throw this.displayNotFound();
    }
    lockDisplay(tx, displayId) {
        return tx.$queryRaw `SELECT pg_advisory_xact_lock(hashtextextended(${"display-playlists:" + displayId}, 0))::text`;
    }
    async replacePositions(tx, assignmentIds) {
        for (const [index, id] of assignmentIds.entries()) {
            await tx.displayMediaPlaylistAssignment.update({
                where: { id },
                data: { position: -(index + 1) },
            });
        }
        for (const [index, id] of assignmentIds.entries()) {
            await tx.displayMediaPlaylistAssignment.update({
                where: { id },
                data: { position: index },
            });
        }
    }
    touchDisplay(tx, displayId) {
        return tx.display.update({
            where: { id: displayId },
            data: {
                configurationRevision: { increment: 1 },
                contentRevision: { increment: 1 },
            },
        });
    }
    toAssignment(assignment) {
        const uniqueMedia = new Map();
        for (const item of assignment.playlist.items) {
            uniqueMedia.set(item.media.id, item.media.sizeBytes);
        }
        const totalSizeBytes = [...uniqueMedia.values()].reduce((total, size) => total + size, 0n);
        return {
            id: assignment.id,
            position: assignment.position,
            active: assignment.active,
            createdAt: assignment.createdAt,
            updatedAt: assignment.updatedAt,
            schedule: {
                type: assignment.scheduleType,
                specificStartLocal: assignment.specificStartLocal,
                specificEndLocal: assignment.specificEndLocal,
                weekdays: assignment.weekdays,
                dailyStartTime: assignment.dailyStartTime,
                dailyEndTime: assignment.dailyEndTime,
                validFromLocalDate: assignment.validFromLocalDate,
                validUntilLocalDate: assignment.validUntilLocalDate,
            },
            playlist: {
                id: assignment.playlist.id,
                title: assignment.playlist.title,
                defaultDisplaySeconds: assignment.playlist.defaultDisplaySeconds,
                mediaCount: assignment.playlist.items.length,
                totalSizeBytes: totalSizeBytes.toString(),
            },
        };
    }
    invalidSchedule(message) {
        return new common_1.BadRequestException({
            code: "display_playlist_invalid_schedule",
            message,
        });
    }
    displayNotFound() {
        return new common_1.NotFoundException({
            code: "display_not_found",
            message: "Display não encontrado.",
        });
    }
    playlistNotFound() {
        return new common_1.NotFoundException({
            code: "display_media_playlist_not_found",
            message: "Playlist não encontrada.",
        });
    }
    assignmentNotFound() {
        return new common_1.NotFoundException({
            code: "display_playlist_assignment_not_found",
            message: "Associação de playlist não encontrada neste Display.",
        });
    }
};
exports.DisplayPlaylistService = DisplayPlaylistService;
exports.DisplayPlaylistService = DisplayPlaylistService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], DisplayPlaylistService);
//# sourceMappingURL=display-playlist.service.js.map