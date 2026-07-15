import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Permissions } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { ProvisionMobileDeviceDto } from "./dto/provision-mobile-device.dto";
import { RegisterMobileDeviceDto } from "./dto/register-mobile-device.dto";
import { RotateMobileDeviceTokenDto } from "./dto/rotate-mobile-device-token.dto";
import { DeviceRegistrationRateLimitGuard } from "./device-registration-rate-limit.guard";
import { MobileDeviceService } from "./mobile-device.service";

@Controller("mobile/devices")
@ApiTags("mobile-devices")
export class MobileDeviceController {
  constructor(private readonly mobileDeviceService: MobileDeviceService) {}

  @Get("provision-options")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions("mobile:provisionarDispositivo")
  @ApiBearerAuth()
  provisionOptions(@Req() req: any) {
    return this.mobileDeviceService.getProvisionOptions(req.user);
  }

  @Post("provision")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions("mobile:provisionarDispositivo")
  @ApiBearerAuth()
  provision(@Req() req: any, @Body() dto: ProvisionMobileDeviceDto) {
    return this.mobileDeviceService.provision(req.user, dto);
  }

  @Post("register")
  @UseGuards(DeviceRegistrationRateLimitGuard)
  register(@Body() dto: RegisterMobileDeviceDto) {
    return this.mobileDeviceService.register(dto);
  }

  @Post("token")
  rotateToken(@Body() dto: RotateMobileDeviceTokenDto) {
    return this.mobileDeviceService.rotateToken(dto.deviceRefreshToken);
  }

  @Post(":id/revoke")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions("mobile:provisionarDispositivo")
  @ApiBearerAuth()
  revoke(@Req() req: any, @Param("id", new ParseUUIDPipe()) deviceId: string) {
    return this.mobileDeviceService.revoke(req.user, deviceId);
  }
}
