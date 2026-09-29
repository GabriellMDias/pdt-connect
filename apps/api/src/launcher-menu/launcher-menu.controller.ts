import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PermissionsAny } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import {
  CreateLauncherMenuSectionDto,
  UpdateLauncherMenuSectionDto,
} from "./dto/launcher-menu-section.dto";
import { LauncherMenuService } from "./launcher-menu.service";

@ApiTags("launcher-menu")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("launcher-menu/sections")
export class LauncherMenuController {
  constructor(private readonly menu: LauncherMenuService) {}

  @Get()
  list() {
    return this.menu.list();
  }

  @Post()
  @PermissionsAny("reports:manter", "dashboards:manter")
  create(@Body() dto: CreateLauncherMenuSectionDto) {
    return this.menu.create(dto);
  }

  @Patch(":id")
  @PermissionsAny("reports:manter", "dashboards:manter")
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateLauncherMenuSectionDto,
  ) {
    return this.menu.update(id, dto);
  }

  @Delete(":id")
  @PermissionsAny("reports:manter", "dashboards:manter")
  remove(@Param("id", ParseUUIDPipe) id: string) {
    return this.menu.remove(id);
  }
}
