import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "../auth/guards/permissions.guard";
import { PermissionsAny } from "../auth/decorators/permissions.decorator";
import { StorageUsageService } from "./storage-usage.service";

@ApiTags("storage")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("storage")
export class StorageController {
  constructor(private readonly service: StorageUsageService) {}
  @Get("usage")
  @PermissionsAny("codeJobs:consultar", "storage:consultar")
  @ApiOperation({
    summary: "Medir espaço de arquivos e banco para planejamento do backup",
  })
  usage() {
    return this.service.usage();
  }
}
