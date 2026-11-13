# MobileDeviceAdminController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-device/mobile-device-admin.controller.ts)

## GET /api/mobile/devices

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `listDevices` (linha 53).

```ts
@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("mobile")
@Get("devices")
@Permissions("mobile-devices:consultar")
@ApiOkResponse({ type: PaginatedMobileDevicesEntity })
listDevices(@Query() query: ListMobileDevicesQueryDto, @Req() req: any)
```

## GET /api/mobile/devices/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getDevice` (linha 60).

```ts
@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("mobile")
@Get("devices/:id")
@Permissions("mobile-devices:consultar")
@ApiOkResponse({ type: MobileDeviceDetailEntity })
getDevice(@Param("id", new ParseUUIDPipe()) deviceId: string, @Req() req: any)
```

## PATCH /api/mobile/devices/:id/stores

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `updateStores` (linha 70).

```ts
@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("mobile")
@Patch("devices/:id/stores")
@Permissions("mobile-devices:administrar")
@ApiOkResponse({ type: MobileDeviceMutationResultEntity })
updateStores(@Param("id", new ParseUUIDPipe()) deviceId: string, @Body() dto: UpdateMobileDeviceStoresDto, @Req() req: any)
```

## POST /api/mobile/devices/:id/revoke

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `revokeDevice` (linha 81).

```ts
@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("mobile")
@Post("devices/:id/revoke")
@HttpCode(200)
@PermissionsAny(
    "mobile-devices:administrar",
    "mobile:provisionarDispositivo",
  )
@ApiOkResponse({ type: MobileDeviceMutationResultEntity })
revokeDevice(@Param("id", new ParseUUIDPipe()) deviceId: string, @Body() dto: RevokeMobileDeviceDto, @Req() req: any)
```

## POST /api/mobile/devices/:id/authorize

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `authorizeDevice` (linha 96).

```ts
@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("mobile")
@Post("devices/:id/authorize")
@HttpCode(200)
@Permissions("mobile-devices:administrar")
@ApiOkResponse({ type: MobileDeviceMutationResultEntity })
authorizeDevice(@Param("id", new ParseUUIDPipe()) deviceId: string, @Body() dto: AuthorizeMobileDeviceDto, @Req() req: any)
```

## POST /api/mobile/devices/:id/sessions/revoke

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `revokeSessions` (linha 108).

```ts
@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("mobile")
@Post("devices/:id/sessions/revoke")
@HttpCode(200)
@Permissions("mobile-device-sessions:revogar")
@ApiOkResponse({ type: MobileDeviceMutationResultEntity })
revokeSessions(@Param("id", new ParseUUIDPipe()) deviceId: string, @Body() dto: MobileDeviceAdminActionDto, @Req() req: any)
```

## GET /api/mobile/device-audit-events

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `listAuditEvents` (linha 120).

```ts
@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("mobile")
@Get("device-audit-events")
@Permissions("mobile-device-audit:consultar")
@ApiOkResponse({ type: PaginatedMobileDeviceAuditEventsEntity })
listAuditEvents(@Query() query: ListMobileDeviceAuditEventsQueryDto, @Req() req: any)
```
