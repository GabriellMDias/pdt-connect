# MobileDeviceController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-device/mobile-device.controller.ts)

## GET /api/mobile/devices/provision-options

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `provisionOptions` (linha 28).

```ts
@Controller("mobile/devices")
@ApiTags("mobile-devices")
@Get("provision-options")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions("mobile:provisionarDispositivo")
@ApiBearerAuth()
provisionOptions(@Req() req: any)
```

## POST /api/mobile/devices/provision

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `provision` (linha 36).

```ts
@Controller("mobile/devices")
@ApiTags("mobile-devices")
@Post("provision")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions("mobile:provisionarDispositivo")
@ApiBearerAuth()
provision(@Req() req: any, @Body() dto: ProvisionMobileDeviceDto)
```

## POST /api/mobile/devices/register

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `register` (linha 44).

```ts
@Controller("mobile/devices")
@ApiTags("mobile-devices")
@Post("register")
@UseGuards(DeviceRegistrationRateLimitGuard)
register(@Body() dto: RegisterMobileDeviceDto)
```

## POST /api/mobile/devices/token

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `rotateToken` (linha 50).

```ts
@Controller("mobile/devices")
@ApiTags("mobile-devices")
@Post("token")
rotateToken(@Body() dto: RotateMobileDeviceTokenDto)
```

## PATCH /api/mobile/devices/me

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `updateCurrentDevice` (linha 55).

```ts
@Controller("mobile/devices")
@ApiTags("mobile-devices")
@Patch("me")
@UseGuards(DeviceAuthGuard)
@ApiBearerAuth()
updateCurrentDevice(@Req() req: any, @Body() dto: UpdateOwnMobileDeviceDto)
```
