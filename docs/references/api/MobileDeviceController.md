# MobileDeviceController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-device/mobile-device.controller.ts)

## GET /api/mobile/devices/provision-options

Consultar lojas ativas permitidas para provisionamento

Handler: `provisionOptions` (linha 47).

```ts
@Controller("mobile/devices")
@ApiTags("mobile-devices")
@ApiInternalServerErrorResponse({ type: MobileDeviceCredentialErrorEntity })
@Get("provision-options")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions("mobile:provisionarDispositivo")
@ApiBearerAuth()
@ApiOperation({ summary: "Consultar lojas ativas permitidas para provisionamento" })
@ApiOkResponse({ type: MobileProvisionStoreEntity, isArray: true })
@ApiUnauthorizedResponse({ type: MobileDeviceCredentialErrorEntity })
@ApiForbiddenResponse({ type: MobileDeviceCredentialErrorEntity })
provisionOptions(@Req() req: any)
```

## POST /api/mobile/devices/provision

Provisionar uma instalação com JWT de operador e escopo de lojas

Handler: `provision` (linha 59).

```ts
@Controller("mobile/devices")
@ApiTags("mobile-devices")
@ApiInternalServerErrorResponse({ type: MobileDeviceCredentialErrorEntity })
@Post("provision")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions("mobile:provisionarDispositivo")
@ApiBearerAuth()
@ApiOperation({ summary: "Provisionar uma instalação com JWT de operador e escopo de lojas" })
@ApiCreatedResponse({ type: ProvisionedMobileDeviceEntity })
@ApiBadRequestResponse({ type: MobileDeviceCredentialErrorEntity })
@ApiUnauthorizedResponse({ type: MobileDeviceCredentialErrorEntity })
@ApiForbiddenResponse({ type: MobileDeviceCredentialErrorEntity })
provision(@Req() req: any, @Body() dto: ProvisionMobileDeviceDto)
```

## POST /api/mobile/devices/register

Registrar ou reemitir a credencial da instalação pelo binding local

Handler: `register` (linha 72).

```ts
@Controller("mobile/devices")
@ApiTags("mobile-devices")
@ApiInternalServerErrorResponse({ type: MobileDeviceCredentialErrorEntity })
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
register(@Body() dto: RegisterMobileDeviceDto)
```

## POST /api/mobile/devices/token

Rotacionar um refresh token e emitir o JWT curto do dispositivo

Handler: `rotateToken` (linha 88).

```ts
@Controller("mobile/devices")
@ApiTags("mobile-devices")
@ApiInternalServerErrorResponse({ type: MobileDeviceCredentialErrorEntity })
@Post("token")
@ApiOperation({
    summary: "Rotacionar um refresh token e emitir o JWT curto do dispositivo",
    description: "Reuso bloqueia o dispositivo e revoga a família. Uma credencial encerrada sem rotação exige reemissão.",
  })
@ApiCreatedResponse({ type: RotatedMobileDeviceTokenEntity })
@ApiBadRequestResponse({ type: MobileDeviceCredentialErrorEntity })
@ApiUnauthorizedResponse({ type: MobileDeviceCredentialErrorEntity })
rotateToken(@Body() dto: RotateMobileDeviceTokenDto)
```

## PATCH /api/mobile/devices/me

Atualizar o nome da instalação autenticada por JWT de dispositivo

Handler: `updateCurrentDevice` (linha 100).

```ts
@Controller("mobile/devices")
@ApiTags("mobile-devices")
@ApiInternalServerErrorResponse({ type: MobileDeviceCredentialErrorEntity })
@Patch("me")
@UseGuards(DeviceAuthGuard)
@ApiBearerAuth()
@ApiOperation({ summary: "Atualizar o nome da instalação autenticada por JWT de dispositivo" })
@ApiOkResponse({ type: MobileDeviceMetadataEntity })
@ApiBadRequestResponse({ type: MobileDeviceCredentialErrorEntity })
@ApiUnauthorizedResponse({ type: MobileDeviceCredentialErrorEntity })
updateCurrentDevice(@Req() req: any, @Body() dto: UpdateOwnMobileDeviceDto)
```
