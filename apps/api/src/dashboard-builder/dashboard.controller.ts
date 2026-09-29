import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  StreamableFile,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import {
  Permissions,
  PermissionsAny,
} from "src/auth/decorators/permissions.decorator";
import { DashboardService } from "./dashboard.service";
import {
  CreateDashboardDto,
  DashboardLauncherDto,
  DashboardQueryDto,
  DashboardBlocksDto,
  DashboardDistinctDto,
  DashboardExportDto,
  ExecuteDashboardDto,
  PublishDashboardDto,
  SaveDashboardDto,
  UpdateDashboardDto,
  UpdateDashboardLauncherDto,
} from "./dashboard.dto";

const uid = (req: Request) => {
  const user = req.user as { id?: number; userId?: number };
  return Number(user.id ?? user.userId);
};

async function exportResponse(
  service: DashboardService,
  id: string,
  level: string,
  component: string,
  dto: DashboardExportDto,
  req: Request,
  runtime: boolean,
) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  req.res?.once("close", abort);
  try {
    const result = await service.exportTable(
      id,
      level,
      component,
      dto,
      uid(req),
      runtime,
      controller.signal,
    );
    if ("stream" in result) {
      const destroy = () => result.stream.destroy();
      req.res?.once("close", destroy);
      result.stream.once("close", () => req.res?.off("close", destroy));
      if (controller.signal.aborted) result.stream.destroy();
      return new StreamableFile(result.stream, {
        type: result.contentType,
        disposition: `attachment; filename="${result.fileName}"`,
        length: result.size,
      });
    }
    return new StreamableFile(result.buffer, {
      type: result.contentType,
      disposition: `attachment; filename="${result.fileName}"`,
      length: result.buffer.length,
    });
  } finally {
    req.res?.off("close", abort);
  }
}

@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
export class DashboardController {
  constructor(private readonly service: DashboardService) {}
  @Get() @PermissionsAny("dashboards:consultar", "dashboards:manter") list() {
    return this.service.list();
  }
  @Post() @Permissions("dashboards:manter") create(
    @Body() dto: CreateDashboardDto,
  ) {
    return this.service.create(dto);
  }
  @Patch(":id") @Permissions("dashboards:manter") update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateDashboardDto,
  ) {
    return this.service.update(id, dto);
  }
  @Delete(":id") @Permissions("dashboards:manter") remove(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.update(id, { active: false });
  }
  @Get(":id/draft") @Permissions("dashboards:manter") draft(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.draft(id);
  }
  @Patch(":id/draft") @Permissions("dashboards:manter") save(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SaveDashboardDto,
  ) {
    return this.service.save(id, dto);
  }
  @Post(":id/publish") @Permissions("dashboards:publicar") publish(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: PublishDashboardDto,
  ) {
    return this.service.publish(id, dto.revision);
  }
  @Post(":id/query") @Permissions("dashboards:manter") query(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: DashboardQueryDto,
    @Req() req: Request,
  ) {
    return this.service.query(id, dto, uid(req));
  }
  @Get(":id/draft/parameters/:name/options")
  @Permissions("dashboards:manter")
  options(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("name") name: string,
    @Req() req: Request,
  ) {
    return this.service.options(id, name, uid(req), false);
  }
  @Get(":id/draft/parameters/:name/options-page")
  @Permissions("dashboards:manter")
  optionsPage(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("name") name: string,
    @Query("search") search: string = "",
    @Query("offset") offset: string = "0",
    @Query("limit") limit: string = "100",
    @Req() req: Request,
  ) {
    return this.service.optionsPage(
      id,
      name,
      uid(req),
      false,
      search,
      Number(offset),
      Number(limit),
    );
  }
  @Post(":id/draft/parameters/:name/options-selected")
  @Permissions("dashboards:manter")
  selectedOptions(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("name") name: string,
    @Body("values") values: unknown,
    @Req() req: Request,
  ) {
    return this.service.selectedOptions(id, name, uid(req), false, values);
  }
  @Post(":id/draft/levels/:level/components/:component/execute")
  @Permissions("dashboards:manter")
  execute(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("level") level: string,
    @Param("component") component: string,
    @Body() dto: ExecuteDashboardDto,
    @Req() req: Request,
  ) {
    return this.service.execute(
      id,
      level,
      component,
      dto.parameters ?? {},
      uid(req),
      false,
      dto.expectedVersionId,
    );
  }
  @Get(":id/launchers") @Permissions("dashboards:manter") launchers(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.launchers(id);
  }
  @Post(":id/draft/levels/:level/components/:component/blocks")
  @Permissions("dashboards:manter")
  blocks(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("level") level: string,
    @Param("component") component: string,
    @Body() dto: DashboardBlocksDto,
    @Req() req: Request,
  ) {
    return this.service.blocks(id, level, component, dto, uid(req), false);
  }
  @Post(":id/draft/levels/:level/components/:component/distinct")
  @Permissions("dashboards:manter")
  distinct(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("level") level: string,
    @Param("component") component: string,
    @Body() dto: DashboardDistinctDto,
    @Req() req: Request,
  ) {
    return this.service.distinct(id, level, component, dto, uid(req), false);
  }
  @Post(":id/draft/levels/:level/components/:component/export")
  @Permissions("dashboards:manter")
  async exportTable(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("level") level: string,
    @Param("component") component: string,
    @Body() dto: DashboardExportDto,
    @Req() req: Request,
  ) {
    return exportResponse(this.service, id, level, component, dto, req, false);
  }
  @Post(":id/launchers") @Permissions("dashboards:manter") createLauncher(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: DashboardLauncherDto,
  ) {
    return this.service.createLauncher(id, dto);
  }
  @Patch(":id/launchers/:launcherId")
  @Permissions("dashboards:manter")
  updateLauncher(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("launcherId", ParseUUIDPipe) launcherId: string,
    @Body() dto: UpdateDashboardLauncherDto,
  ) {
    return this.service.updateLauncher(id, launcherId, dto);
  }
  @Delete(":id/launchers/:launcherId")
  @Permissions("dashboards:manter")
  deleteLauncher(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("launcherId", ParseUUIDPipe) launcherId: string,
  ) {
    return this.service.deleteLauncher(id, launcherId);
  }
}

@ApiTags("dashboard-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("dashboard-runtime")
export class DashboardRuntimeController {
  constructor(private readonly service: DashboardService) {}
  @Get("menu") menu(@Req() req: Request) {
    return this.service.menu(uid(req));
  }
  @Post("launchers/:id/levels/:level/components/:component/blocks")
  blocks(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("level") level: string,
    @Param("component") component: string,
    @Body() dto: DashboardBlocksDto,
    @Req() req: Request,
  ) {
    return this.service.blocks(id, level, component, dto, uid(req), true);
  }
  @Post("launchers/:id/levels/:level/components/:component/distinct")
  distinct(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("level") level: string,
    @Param("component") component: string,
    @Body() dto: DashboardDistinctDto,
    @Req() req: Request,
  ) {
    return this.service.distinct(id, level, component, dto, uid(req), true);
  }
  @Post("launchers/:id/levels/:level/components/:component/export")
  async exportTable(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("level") level: string,
    @Param("component") component: string,
    @Body() dto: DashboardExportDto,
    @Req() req: Request,
  ) {
    return exportResponse(this.service, id, level, component, dto, req, true);
  }
  @Get("launchers/:id") definition(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.service.definition(id, uid(req));
  }
  @Get("launchers/:id/parameters/:name/options-page") optionsPage(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("name") name: string,
    @Query("search") search: string = "",
    @Query("offset") offset: string = "0",
    @Query("limit") limit: string = "100",
    @Req() req: Request,
  ) {
    return this.service.optionsPage(
      id,
      name,
      uid(req),
      true,
      search,
      Number(offset),
      Number(limit),
    );
  }
  @Post("launchers/:id/parameters/:name/options-selected") selectedOptions(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("name") name: string,
    @Body("values") values: unknown,
    @Req() req: Request,
  ) {
    return this.service.selectedOptions(id, name, uid(req), true, values);
  }
  @Get("launchers/:id/parameters/:name/options") options(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("name") name: string,
    @Req() req: Request,
  ) {
    return this.service.options(id, name, uid(req), true);
  }
  @Post("launchers/:id/levels/:level/components/:component/execute") execute(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("level") level: string,
    @Param("component") component: string,
    @Body() dto: ExecuteDashboardDto,
    @Req() req: Request,
  ) {
    return this.service.execute(
      id,
      level,
      component,
      dto.parameters ?? {},
      uid(req),
      true,
      dto.expectedVersionId,
    );
  }
}
