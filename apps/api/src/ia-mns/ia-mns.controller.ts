import { Controller, Get, Header, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Permissions } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { IaMnsService } from "./ia-mns.service";

@ApiTags("ia-mns")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("ia-mns")
export class IaMnsController {
  constructor(private readonly service: IaMnsService) {}

  @Get("host")
  @Permissions("ia-mns:acessar")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Configuração da tela IA-MNS dentro do PDT Connect" })
  host() {
    return this.service.host();
  }
}
