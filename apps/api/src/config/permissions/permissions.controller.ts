import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Req,
  UseGuards,
} from "@nestjs/common";
import { PermissionsService } from "./permissions.service";
import { UpdateUserPermissionDto } from "./dto/update-user-permission.dto";
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionEntity } from "./entities/permission.entity";
import {
  Permissions,
  PermissionsAny,
} from "src/auth/decorators/permissions.decorator";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { UserPermissionEntity } from "./entities/user-permission.entity";
import type { Request } from "express";

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("permissions")
@ApiTags("permissions")
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  /* Shows the all the permissions of every user */
  @Get()
  @ApiBearerAuth()
  @PermissionsAny("permissions:consultar", "permissions:editar")
  @ApiOkResponse({ type: PermissionEntity, isArray: true })
  findAllPermissions() {
    return this.permissionsService.findAllPermissions();
  }

  /* Shows the permissions of a specific user */
  @Get(":userId")
  @ApiBearerAuth()
  @ApiOkResponse({ type: UserPermissionEntity })
  async findPermissionsPerUser(
    @Param("userId", ParseIntPipe) userId: number,
    @Req() request: Request,
  ) {
    const requester = request.user as
      | { id?: unknown; userId?: unknown }
      | undefined;
    await this.permissionsService.assertCanReadUserPermissions(
      Number(requester?.id ?? requester?.userId),
      userId,
    );
    return this.permissionsService.findPermissionsPerUser(userId);
  }

  /* Enable or Disable one or more permissions of a specific user */
  @Patch(":userId")
  @ApiBearerAuth()
  @Permissions("permissions:editar")
  @ApiCreatedResponse({ type: UserPermissionEntity, isArray: true })
  update(
    @Param("userId", ParseIntPipe) userId: number,
    @Body() updateUserPermissionDto: UpdateUserPermissionDto,
  ) {
    return this.permissionsService.updateUserPermission(
      userId,
      updateUserPermissionDto,
    );
  }
}
