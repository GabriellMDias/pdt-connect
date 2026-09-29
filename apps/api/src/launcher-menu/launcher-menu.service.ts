import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "src/db/prisma/prisma.service";
import { REPORT_LAUNCHER_MENU_KEYS } from "src/report-builder/report-launcher.constants";
import {
  CreateLauncherMenuSectionDto,
  UpdateLauncherMenuSectionDto,
} from "./dto/launcher-menu-section.dto";

export async function assertLauncherMenuKey(
  prisma: PrismaService,
  key: string,
) {
  if (REPORT_LAUNCHER_MENU_KEYS.some((candidate) => candidate === key)) return;
  const section = await prisma.launcherMenuSection.findUnique({
    where: { key },
    select: { id: true },
  });
  if (!section) throw new BadRequestException("Destino do menu inválido.");
}

@Injectable()
export class LauncherMenuService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.launcherMenuSection.findMany({
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    });
  }

  async assertParentKey(key: string) {
    return assertLauncherMenuKey(this.prisma, key);
  }

  async create(dto: CreateLauncherMenuSectionDto) {
    const label = dto.label.trim();
    if (!label) throw new BadRequestException("Informe o nome da seção.");
    if (dto.parentMenuKey) await this.assertParentKey(dto.parentMenuKey);
    const id = randomUUID();
    return this.prisma.launcherMenuSection.create({
      data: {
        id,
        key: `menu-section:${id}`,
        parentMenuKey: dto.parentMenuKey || null,
        label,
        iconKey: dto.iconKey,
        sortOrder: dto.sortOrder,
      },
    });
  }

  async update(id: string, dto: UpdateLauncherMenuSectionDto) {
    const current = await this.prisma.launcherMenuSection.findUnique({
      where: { id },
    });
    if (!current) throw new NotFoundException("Seção não encontrada.");
    const label = dto.label?.trim();
    if (label === "") throw new BadRequestException("Informe o nome da seção.");
    if (dto.parentMenuKey) {
      await this.assertParentKey(dto.parentMenuKey);
      const sections = await this.prisma.launcherMenuSection.findMany({
        select: { key: true, parentMenuKey: true },
      });
      const parents = new Map(
        sections.map((section) => [section.key, section.parentMenuKey]),
      );
      const visited = new Set<string>();
      let ancestor: string | null = dto.parentMenuKey;
      while (ancestor) {
        if (ancestor === current.key || visited.has(ancestor))
          throw new BadRequestException(
            "Uma seção não pode ser filha dela mesma.",
          );
        visited.add(ancestor);
        ancestor = parents.get(ancestor) ?? null;
      }
    }
    return this.prisma.launcherMenuSection.update({
      where: { id },
      data: {
        ...(label !== undefined ? { label } : {}),
        ...(dto.parentMenuKey !== undefined
          ? { parentMenuKey: dto.parentMenuKey || null }
          : {}),
        ...(dto.iconKey !== undefined ? { iconKey: dto.iconKey } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      },
    });
  }

  async remove(id: string) {
    const section = await this.prisma.launcherMenuSection.findUnique({
      where: { id },
    });
    if (!section) throw new NotFoundException("Seção não encontrada.");
    const [children, reports, dashboards] = await Promise.all([
      this.prisma.launcherMenuSection.count({
        where: { parentMenuKey: section.key },
      }),
      this.prisma.reportLauncher.count({
        where: { parentMenuKey: section.key },
      }),
      this.prisma.dashboardLauncher.count({
        where: { parentMenuKey: section.key },
      }),
    ]);
    if (children || reports || dashboards)
      throw new ConflictException(
        "Mova ou exclua os itens desta seção antes de excluí-la.",
      );
    await this.prisma.launcherMenuSection.delete({ where: { id } });
    return { id, deleted: true };
  }
}
