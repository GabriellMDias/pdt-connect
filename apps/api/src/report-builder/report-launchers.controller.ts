import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { ReportLaunchersService } from "./report-launchers.service";

@ApiTags("report-launchers")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("report-launchers")
export class ReportLaunchersController {
  constructor(private readonly launchers: ReportLaunchersService) {}

  @Get("menu")
  menu(@Req() request: Request) {
    const user = request.user as { id?: unknown; userId?: unknown } | undefined;
    return this.launchers.menu(Number(user?.id ?? user?.userId));
  }
}
