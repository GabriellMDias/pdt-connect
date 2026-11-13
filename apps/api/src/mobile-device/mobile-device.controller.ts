import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Permissions } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { ProvisionMobileDeviceDto } from "./dto/provision-mobile-device.dto";
import { RegisterMobileDeviceDto } from "./dto/register-mobile-device.dto";
import { RotateMobileDeviceTokenDto } from "./dto/rotate-mobile-device-token.dto";
import { UpdateOwnMobileDeviceDto } from "./dto/update-own-mobile-device.dto";
import { DeviceAuthGuard } from "./device-auth.guard";
import { DeviceSyncPrincipal } from "./device-auth.types";
import { DeviceRegistrationRateLimitGuard } from "./device-registration-rate-limit.guard";
import { MobileDeviceService } from "./mobile-device.service";
import {
  MobileDeviceCredentialErrorEntity,
  MobileDeviceMetadataEntity,
  MobileProvisionStoreEntity,
  ProvisionedMobileDeviceEntity,
  RotatedMobileDeviceTokenEntity,
} from "./entities/mobile-device-credential.entity";

@Controller("mobile/devices")
@ApiTags("mobile-devices")
@ApiInternalServerErrorResponse({ type: MobileDeviceCredentialErrorEntity })
export class MobileDeviceController {
  constructor(private readonly mobileDeviceService: MobileDeviceService) {}

  @Get("provision-options")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions("mobile:provisionarDispositivo")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Consultar lojas ativas permitidas para provisionamento" })
  @ApiOkResponse({ type: MobileProvisionStoreEntity, isArray: true })
  @ApiUnauthorizedResponse({ type: MobileDeviceCredentialErrorEntity })
  @ApiForbiddenResponse({ type: MobileDeviceCredentialErrorEntity })
  provisionOptions(@Req() req: any) {
    return this.mobileDeviceService.getProvisionOptions(req.user);
  }

  @Post("provision")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions("mobile:provisionarDispositivo")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Provisionar uma instalação com JWT de operador e escopo de lojas" })
  @ApiCreatedResponse({ type: ProvisionedMobileDeviceEntity })
  @ApiBadRequestResponse({ type: MobileDeviceCredentialErrorEntity })
  @ApiUnauthorizedResponse({ type: MobileDeviceCredentialErrorEntity })
  @ApiForbiddenResponse({ type: MobileDeviceCredentialErrorEntity })
  provision(@Req() req: any, @Body() dto: ProvisionMobileDeviceDto) {
    return this.mobileDeviceService.provision(req.user, dto);
  }

  @Post("register")
  @UseGuards(DeviceRegistrationRateLimitGuard)
  @ApiOperation({
    summary: "Registrar ou reemitir a credencial da instalação pelo binding local",
    description: "Público, com limite por IP e installationId. Reemissão preserva lojas existentes e incrementa tokenVersion.",
  })
  @ApiCreatedResponse({ type: ProvisionedMobileDeviceEntity })
  @ApiBadRequestResponse({ type: MobileDeviceCredentialErrorEntity })
  @ApiForbiddenResponse({ type: MobileDeviceCredentialErrorEntity })
  @ApiResponse({ status: 426, type: MobileDeviceCredentialErrorEntity, description: "Versão mínima do aplicativo exigida." })
  @ApiResponse({ status: 429, type: MobileDeviceCredentialErrorEntity, description: "Limite de registro por instância atingido." })
  @ApiResponse({ status: 503, type: MobileDeviceCredentialErrorEntity, description: "Registro desabilitado ou limite de dispositivos ativos atingido." })
  register(@Body() dto: RegisterMobileDeviceDto) {
    return this.mobileDeviceService.register(dto);
  }

  @Post("token")
  @ApiOperation({
    summary: "Rotacionar um refresh token e emitir o JWT curto do dispositivo",
    description: "Reuso bloqueia o dispositivo e revoga a família. Uma credencial encerrada sem rotação exige reemissão.",
  })
  @ApiCreatedResponse({ type: RotatedMobileDeviceTokenEntity })
  @ApiBadRequestResponse({ type: MobileDeviceCredentialErrorEntity })
  @ApiUnauthorizedResponse({ type: MobileDeviceCredentialErrorEntity })
  rotateToken(@Body() dto: RotateMobileDeviceTokenDto) {
    return this.mobileDeviceService.rotateToken(dto.deviceRefreshToken);
  }

  @Patch("me")
  @UseGuards(DeviceAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Atualizar o nome da instalação autenticada por JWT de dispositivo" })
  @ApiOkResponse({ type: MobileDeviceMetadataEntity })
  @ApiBadRequestResponse({ type: MobileDeviceCredentialErrorEntity })
  @ApiUnauthorizedResponse({ type: MobileDeviceCredentialErrorEntity })
  updateCurrentDevice(
    @Req() req: any,
    @Body() dto: UpdateOwnMobileDeviceDto,
  ) {
    return this.mobileDeviceService.updateOwnMetadata(
      req.user as DeviceSyncPrincipal,
      dto,
    );
  }

}
