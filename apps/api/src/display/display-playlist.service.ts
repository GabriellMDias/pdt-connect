import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DisplayPlaylistScheduleType, Prisma } from "@prisma/client";
import { PrismaService } from "src/db/prisma/prisma.service";
import { CreateDisplayPlaylistAssignmentDto } from "./dto/create-display-playlist-assignment.dto";
import { DisplayPlaylistScheduleDto } from "./dto/display-playlist-schedule.dto";
import { ReorderDisplayPlaylistAssignmentsDto } from "./dto/reorder-display-playlist-assignments.dto";
import { ToggleDisplayPlaylistAssignmentDto } from "./dto/toggle-display-playlist-assignment.dto";
import { UpdateDisplayPlaylistAssignmentDto } from "./dto/update-display-playlist-assignment.dto";
import { isValidIanaTimeZone } from "./display-timezone";

const ASSIGNMENT_INCLUDE = {
  playlist: {
    include: {
      items: {
        orderBy: { position: "asc" as const },
        select: {
          id: true,
          media: { select: { id: true, type: true, sizeBytes: true } },
        },
      },
    },
  },
} satisfies Prisma.DisplayMediaPlaylistAssignmentInclude;

type NormalizedSchedule = {
  scheduleType: DisplayPlaylistScheduleType;
  specificStartLocal: string | null;
  specificEndLocal: string | null;
  weekdays: number[];
  dailyStartTime: string | null;
  dailyEndTime: string | null;
  validFromLocalDate: string | null;
  validUntilLocalDate: string | null;
};

@Injectable()
export class DisplayPlaylistService {
  constructor(private readonly prisma: PrismaService) {}

  async list(displayId: string) {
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
    if (!display) throw this.displayNotFound();

    return {
      displayId: display.id,
      configurationRevision: display.configurationRevision,
      contentRevision: display.contentRevision,
      timeZone: display.timeZone,
      locationState: display.locationState,
      locationCityCode: display.locationCityCode,
      locationCityName: display.locationCityName,
      items: display.playlistAssignments.map((assignment) =>
        this.toAssignment(assignment),
      ),
    };
  }

  async create(displayId: string, dto: CreateDisplayPlaylistAssignmentDto) {
    const schedule = this.normalizeSchedule(dto.schedule);
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.lockDisplay(tx, displayId);
        await this.assertDisplayCanSchedule(tx, displayId);
        const playlist = await tx.displayMediaPlaylist.findUnique({
          where: { id: dto.playlistId },
          select: { id: true },
        });
        if (!playlist) throw this.playlistNotFound();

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
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException({
          code: "display_playlist_already_assigned",
          message: "Esta playlist já está associada ao Display.",
        });
      }
      throw error;
    }
    return this.list(displayId);
  }

  async update(
    displayId: string,
    assignmentId: string,
    dto: UpdateDisplayPlaylistAssignmentDto,
  ) {
    const schedule = this.normalizeSchedule(dto.schedule);
    await this.prisma.$transaction(async (tx) => {
      await this.lockDisplay(tx, displayId);
      await this.assertDisplayCanSchedule(tx, displayId);
      const updated = await tx.displayMediaPlaylistAssignment.updateMany({
        where: { id: assignmentId, displayId },
        data: schedule,
      });
      if (updated.count !== 1) throw this.assignmentNotFound();
      await this.touchDisplay(tx, displayId);
    });
    return this.list(displayId);
  }

  async toggle(
    displayId: string,
    assignmentId: string,
    dto: ToggleDisplayPlaylistAssignmentDto,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockDisplay(tx, displayId);
      await this.assertDisplayExists(tx, displayId);
      const updated = await tx.displayMediaPlaylistAssignment.updateMany({
        where: { id: assignmentId, displayId },
        data: { active: dto.active },
      });
      if (updated.count !== 1) throw this.assignmentNotFound();
      await this.touchDisplay(tx, displayId);
    });
    return this.list(displayId);
  }

  async remove(displayId: string, assignmentId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockDisplay(tx, displayId);
      await this.assertDisplayExists(tx, displayId);
      const removed = await tx.displayMediaPlaylistAssignment.deleteMany({
        where: { id: assignmentId, displayId },
      });
      if (removed.count !== 1) throw this.assignmentNotFound();

      const remaining = await tx.displayMediaPlaylistAssignment.findMany({
        where: { displayId },
        orderBy: { position: "asc" },
        select: { id: true },
      });
      await this.replacePositions(
        tx,
        remaining.map((item) => item.id),
      );
      await this.touchDisplay(tx, displayId);
    });
    return this.list(displayId);
  }

  async reorder(displayId: string, dto: ReorderDisplayPlaylistAssignmentsDto) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockDisplay(tx, displayId);
      await this.assertDisplayExists(tx, displayId);
      const current = await tx.displayMediaPlaylistAssignment.findMany({
        where: { displayId },
        select: { id: true },
      });
      const currentIds = new Set(current.map((item) => item.id));
      if (
        currentIds.size !== dto.assignmentIds.length ||
        dto.assignmentIds.some((id) => !currentIds.has(id))
      ) {
        throw new BadRequestException({
          code: "display_playlist_invalid_order",
          message:
            "A nova ordem deve conter todas as associações atuais exatamente uma vez.",
        });
      }
      await this.replacePositions(tx, dto.assignmentIds);
      await this.touchDisplay(tx, displayId);
    });
    return this.list(displayId);
  }

  private normalizeSchedule(
    dto: DisplayPlaylistScheduleDto,
  ): NormalizedSchedule {
    if (!dto) throw this.invalidSchedule("Informe a regra de agendamento.");
    const has = (value: unknown) =>
      value !== null && value !== undefined && value !== "";
    const weeklyFields = [
      dto.weekdays,
      dto.dailyStartTime,
      dto.dailyEndTime,
      dto.validFromLocalDate,
      dto.validUntilLocalDate,
    ];

    if (dto.type === DisplayPlaylistScheduleType.SPECIFIC_PERIOD) {
      if (!has(dto.specificStartLocal) || !has(dto.specificEndLocal)) {
        throw this.invalidSchedule(
          "Informe o início e o fim do período específico.",
        );
      }
      if (weeklyFields.some(has)) {
        throw this.invalidSchedule(
          "O período específico não aceita campos de recorrência.",
        );
      }
      this.assertLocalDateTime(dto.specificStartLocal!, "Data/hora inicial");
      this.assertLocalDateTime(dto.specificEndLocal!, "Data/hora final");
      if (dto.specificEndLocal! <= dto.specificStartLocal!) {
        throw this.invalidSchedule(
          "A data/hora final deve ser posterior à inicial.",
        );
      }
      return {
        scheduleType: dto.type,
        specificStartLocal: dto.specificStartLocal!,
        specificEndLocal: dto.specificEndLocal!,
        weekdays: [],
        dailyStartTime: null,
        dailyEndTime: null,
        validFromLocalDate: null,
        validUntilLocalDate: null,
      };
    }

    if (has(dto.specificStartLocal) || has(dto.specificEndLocal)) {
      throw this.invalidSchedule(
        "A recorrência semanal não aceita período específico.",
      );
    }
    const weekdays = [...(dto.weekdays ?? [])].sort((a, b) => a - b);
    if (weekdays.length === 0 || new Set(weekdays).size !== weekdays.length) {
      throw this.invalidSchedule(
        "Selecione ao menos um dia da semana, sem repetições.",
      );
    }
    if (weekdays.some((day) => !Number.isInteger(day) || day < 1 || day > 7)) {
      throw this.invalidSchedule(
        "Os dias da semana devem usar valores ISO de 1 a 7.",
      );
    }

    const hasStartTime = has(dto.dailyStartTime);
    const hasEndTime = has(dto.dailyEndTime);
    if (hasStartTime !== hasEndTime) {
      throw this.invalidSchedule(
        "Informe os horários inicial e final, ou deixe ambos vazios.",
      );
    }
    if (hasStartTime) {
      this.assertLocalTime(dto.dailyStartTime!, "Horário inicial");
      this.assertLocalTime(dto.dailyEndTime!, "Horário final");
      if (dto.dailyStartTime === dto.dailyEndTime) {
        throw this.invalidSchedule(
          "Os horários inicial e final devem ser diferentes.",
        );
      }
    }

    if (dto.type === DisplayPlaylistScheduleType.WEEKLY) {
      if (has(dto.validFromLocalDate) || has(dto.validUntilLocalDate)) {
        throw this.invalidSchedule(
          "A recorrência semanal simples não aceita período de validade.",
        );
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

    if (dto.type !== DisplayPlaylistScheduleType.WEEKLY_WITH_DATE_RANGE) {
      throw this.invalidSchedule("Tipo de agendamento inválido.");
    }
    if (!has(dto.validFromLocalDate) || !has(dto.validUntilLocalDate)) {
      throw this.invalidSchedule(
        "Informe as datas inicial e final da validade.",
      );
    }
    this.assertLocalDate(dto.validFromLocalDate!, "Data inicial");
    this.assertLocalDate(dto.validUntilLocalDate!, "Data final");
    if (dto.validUntilLocalDate! < dto.validFromLocalDate!) {
      throw this.invalidSchedule(
        "A data final da validade não pode ser anterior à inicial.",
      );
    }
    return {
      scheduleType: dto.type,
      specificStartLocal: null,
      specificEndLocal: null,
      weekdays,
      dailyStartTime: dto.dailyStartTime ?? null,
      dailyEndTime: dto.dailyEndTime ?? null,
      validFromLocalDate: dto.validFromLocalDate!,
      validUntilLocalDate: dto.validUntilLocalDate!,
    };
  }

  private assertLocalDateTime(value: string, label: string) {
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
    if (
      !match ||
      !this.validDateParts(match) ||
      Number(match[4]) > 23 ||
      Number(match[5]) > 59
    ) {
      throw this.invalidSchedule(`${label} é inválida.`);
    }
  }

  private assertLocalDate(value: string, label: string) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match || !this.validDateParts(match)) {
      throw this.invalidSchedule(`${label} é inválida.`);
    }
  }

  private assertLocalTime(value: string, label: string) {
    const match = /^(\d{2}):(\d{2})$/.exec(value);
    if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) {
      throw this.invalidSchedule(`${label} é inválido.`);
    }
  }

  private validDateParts(match: RegExpExecArray) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      year >= 1 &&
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }

  private async assertDisplayCanSchedule(
    tx: Prisma.TransactionClient,
    displayId: string,
  ) {
    const display = await tx.display.findUnique({
      where: { id: displayId },
      select: { id: true, timeZone: true },
    });
    if (!display) throw this.displayNotFound();
    if (!display.timeZone || !isValidIanaTimeZone(display.timeZone)) {
      throw new BadRequestException({
        code: "display_timezone_required",
        message:
          "Configure o Estado e a Cidade do Display antes de associar agendamentos.",
      });
    }
  }

  private async assertDisplayExists(
    tx: Prisma.TransactionClient,
    displayId: string,
  ) {
    const display = await tx.display.findUnique({
      where: { id: displayId },
      select: { id: true },
    });
    if (!display) throw this.displayNotFound();
  }

  private lockDisplay(tx: Prisma.TransactionClient, displayId: string) {
    return tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"display-playlists:" + displayId}, 0))::text`;
  }

  private async replacePositions(
    tx: Prisma.TransactionClient,
    assignmentIds: string[],
  ) {
    if (assignmentIds.length === 0) return;
    const current = await tx.displayMediaPlaylistAssignment.aggregate({
      where: { id: { in: assignmentIds } },
      _max: { position: true },
    });
    // Stage above all occupied positions: the database checks position >= 0
    // on every update and also enforces uniqueness within each Display.
    const temporaryStart = (current._max.position ?? -1) + 1;
    for (const [index, id] of assignmentIds.entries()) {
      await tx.displayMediaPlaylistAssignment.update({
        where: { id },
        data: { position: temporaryStart + index },
      });
    }
    for (const [index, id] of assignmentIds.entries()) {
      await tx.displayMediaPlaylistAssignment.update({
        where: { id },
        data: { position: index },
      });
    }
  }

  private touchDisplay(tx: Prisma.TransactionClient, displayId: string) {
    return tx.display.update({
      where: { id: displayId },
      data: {
        configurationRevision: { increment: 1 },
        contentRevision: { increment: 1 },
      },
    });
  }

  private toAssignment(
    assignment: Prisma.DisplayMediaPlaylistAssignmentGetPayload<{
      include: typeof ASSIGNMENT_INCLUDE;
    }>,
  ) {
    const uniqueMedia = new Map<string, bigint>();
    for (const item of assignment.playlist.items) {
      uniqueMedia.set(item.media.id, item.media.sizeBytes);
    }
    const totalSizeBytes = [...uniqueMedia.values()].reduce(
      (total, size) => total + size,
      0n,
    );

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

  private invalidSchedule(message: string) {
    return new BadRequestException({
      code: "display_playlist_invalid_schedule",
      message,
    });
  }

  private displayNotFound() {
    return new NotFoundException({
      code: "display_not_found",
      message: "Display não encontrado.",
    });
  }

  private playlistNotFound() {
    return new NotFoundException({
      code: "display_media_playlist_not_found",
      message: "Playlist não encontrada.",
    });
  }

  private assignmentNotFound() {
    return new NotFoundException({
      code: "display_playlist_assignment_not_found",
      message: "Associação de playlist não encontrada neste Display.",
    });
  }
}
