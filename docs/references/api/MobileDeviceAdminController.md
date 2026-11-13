# MobileDeviceAdminController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-device/mobile-device-admin.controller.ts)

## GET /api/mobile/devices

Listar dispositivos inteiramente cobertos pelo escopo de consulta

Handler: `listDevices` (linha 84).

```ts
@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@ApiBadRequestResponse({
  type: MobileDeviceAdminErrorEntity,
  description:
    "DTO, UUID, filtro ou período inválido. O bootstrap remove campos extras antes da validação do controller.",
})
@ApiUnauthorizedResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Sessão ausente, inválida ou usuário inativo.",
})
@ApiForbiddenResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Permissão ausente ou lojas solicitadas fora do escopo.",
})
@ApiInternalServerErrorResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Falha inesperada no processamento.",
})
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
@ApiOperation({
    summary:
      "Listar dispositivos inteiramente cobertos pelo escopo de consulta",
    description:
      "Exige mobile-devices:consultar. Lista paginada, sem credenciais e com installationId mascarado. Uma concessão por loja deve cobrir todas as lojas atuais do dispositivo.",
  })
@Permissions("mobile-devices:consultar")
@ApiOkResponse({ type: PaginatedMobileDevicesEntity })
listDevices(@Query() query: ListMobileDevicesQueryDto, @Req() req: any)
```

## GET /api/mobile/devices/:id

Consultar dispositivo e resumo seguro de credenciais

Handler: `getDevice` (linha 97).

```ts
@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@ApiBadRequestResponse({
  type: MobileDeviceAdminErrorEntity,
  description:
    "DTO, UUID, filtro ou período inválido. O bootstrap remove campos extras antes da validação do controller.",
})
@ApiUnauthorizedResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Sessão ausente, inválida ou usuário inativo.",
})
@ApiForbiddenResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Permissão ausente ou lojas solicitadas fora do escopo.",
})
@ApiInternalServerErrorResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Falha inesperada no processamento.",
})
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
@ApiOperation({
    summary: "Consultar dispositivo e resumo seguro de credenciais",
    description:
      "Exige mobile-devices:consultar. Dispositivos inexistentes ou fora do escopo retornam o mesmo 404. Nenhum token ou hash é retornado.",
  })
@ApiParam({ name: "id", format: "uuid" })
@ApiNotFoundResponse({ type: MobileDeviceAdminErrorEntity })
@Permissions("mobile-devices:consultar")
@ApiOkResponse({ type: MobileDeviceDetailEntity })
getDevice(@Param("id", new ParseUUIDPipe()) deviceId: string, @Req() req: any)
```

## PATCH /api/mobile/devices/:id/stores

Alterar lojas autorizadas com controle de revisão

Handler: `updateStores` (linha 114).

```ts
@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@ApiBadRequestResponse({
  type: MobileDeviceAdminErrorEntity,
  description:
    "DTO, UUID, filtro ou período inválido. O bootstrap remove campos extras antes da validação do controller.",
})
@ApiUnauthorizedResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Sessão ausente, inválida ou usuário inativo.",
})
@ApiForbiddenResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Permissão ausente ou lojas solicitadas fora do escopo.",
})
@ApiInternalServerErrorResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Falha inesperada no processamento.",
})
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
@ApiOperation({
    summary: "Alterar lojas autorizadas com controle de revisão",
    description:
      "Exige mobile-devices:administrar sobre todas as lojas atuais e solicitadas. A lista não pode ficar vazia; lojas devem estar ativas. Alterações incrementam authorizationRevision e geram auditoria na mesma transação. Uma lista equivalente retorna changed=false.",
  })
@ApiParam({ name: "id", format: "uuid" })
@ApiNotFoundResponse({ type: MobileDeviceAdminErrorEntity })
@ApiConflictResponse({
    type: MobileDeviceAdminErrorEntity,
    description: "Revisão de autorização divergente.",
  })
@Permissions("mobile-devices:administrar")
@ApiOkResponse({ type: MobileDeviceMutationResultEntity })
updateStores(@Param("id", new ParseUUIDPipe()) deviceId: string, @Body() dto: UpdateMobileDeviceStoresDto, @Req() req: any)
```

## POST /api/mobile/devices/:id/revoke

Revogar dispositivo e credenciais preservando o consumidor legado

Handler: `revokeDevice` (linha 136).

```ts
@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@ApiBadRequestResponse({
  type: MobileDeviceAdminErrorEntity,
  description:
    "DTO, UUID, filtro ou período inválido. O bootstrap remove campos extras antes da validação do controller.",
})
@ApiUnauthorizedResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Sessão ausente, inválida ou usuário inativo.",
})
@ApiForbiddenResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Permissão ausente ou lojas solicitadas fora do escopo.",
})
@ApiInternalServerErrorResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Falha inesperada no processamento.",
})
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
@ApiBody({ type: RevokeMobileDeviceDto, required: false })
@ApiOperation({
    summary:
      "Revogar dispositivo e credenciais preservando o consumidor legado",
    description:
      "Exige mobile-devices:administrar OU mobile:provisionarDispositivo, cobrindo todas as lojas. O body e a razão continuam opcionais por compatibilidade. Já revogado retorna changed=false; BLOCKED exige autorização explícita. Resposta 200 existente.",
  })
@ApiParam({ name: "id", format: "uuid" })
@ApiNotFoundResponse({ type: MobileDeviceAdminErrorEntity })
@ApiConflictResponse({
    type: MobileDeviceAdminErrorEntity,
    description: "Revisão divergente ou dispositivo BLOCKED.",
  })
@HttpCode(200)
@PermissionsAny("mobile-devices:administrar", "mobile:provisionarDispositivo")
@ApiOkResponse({ type: MobileDeviceMutationResultEntity })
revokeDevice(@Param("id", new ParseUUIDPipe()) deviceId: string, @Body() dto: RevokeMobileDeviceDto, @Req() req: any)
```

## POST /api/mobile/devices/:id/authorize

Autorizar explicitamente dispositivo revogado ou bloqueado

Handler: `authorizeDevice` (linha 161).

```ts
@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@ApiBadRequestResponse({
  type: MobileDeviceAdminErrorEntity,
  description:
    "DTO, UUID, filtro ou período inválido. O bootstrap remove campos extras antes da validação do controller.",
})
@ApiUnauthorizedResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Sessão ausente, inválida ou usuário inativo.",
})
@ApiForbiddenResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Permissão ausente ou lojas solicitadas fora do escopo.",
})
@ApiInternalServerErrorResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Falha inesperada no processamento.",
})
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
@ApiOperation({
    summary: "Autorizar explicitamente dispositivo revogado ou bloqueado",
    description:
      "Exige mobile-devices:administrar em todas as lojas. Valida expectedStatus e, quando fornecida, a revisão. Incrementa tokenVersion e authorizationRevision, sem emitir credenciais. Já ACTIVE retorna changed=false. Resposta 200 existente.",
  })
@ApiParam({ name: "id", format: "uuid" })
@ApiNotFoundResponse({ type: MobileDeviceAdminErrorEntity })
@ApiConflictResponse({
    type: MobileDeviceAdminErrorEntity,
    description: "Status ou revisão divergente.",
  })
@HttpCode(200)
@Permissions("mobile-devices:administrar")
@ApiOkResponse({ type: MobileDeviceMutationResultEntity })
authorizeDevice(@Param("id", new ParseUUIDPipe()) deviceId: string, @Body() dto: AuthorizeMobileDeviceDto, @Req() req: any)
```

## POST /api/mobile/devices/:id/sessions/revoke

Encerrar credenciais de dispositivo ativo

Handler: `revokeSessions` (linha 184).

```ts
@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@ApiBadRequestResponse({
  type: MobileDeviceAdminErrorEntity,
  description:
    "DTO, UUID, filtro ou período inválido. O bootstrap remove campos extras antes da validação do controller.",
})
@ApiUnauthorizedResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Sessão ausente, inválida ou usuário inativo.",
})
@ApiForbiddenResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Permissão ausente ou lojas solicitadas fora do escopo.",
})
@ApiInternalServerErrorResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Falha inesperada no processamento.",
})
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
@ApiOperation({
    summary: "Encerrar credenciais de dispositivo ativo",
    description:
      "Exige mobile-device-sessions:revogar em todas as lojas. Revoga refresh tokens elegíveis e incrementa tokenVersion, preservando status e authorizationRevision. Sem credenciais elegíveis retorna changed=false. Resposta 200 existente.",
  })
@ApiParam({ name: "id", format: "uuid" })
@ApiNotFoundResponse({ type: MobileDeviceAdminErrorEntity })
@ApiConflictResponse({
    type: MobileDeviceAdminErrorEntity,
    description: "Dispositivo não ativo ou revisão divergente.",
  })
@HttpCode(200)
@Permissions("mobile-device-sessions:revogar")
@ApiOkResponse({ type: MobileDeviceMutationResultEntity })
revokeSessions(@Param("id", new ParseUUIDPipe()) deviceId: string, @Body() dto: MobileDeviceAdminActionDto, @Req() req: any)
```

## GET /api/mobile/device-audit-events

Consultar auditoria sanitizada de um dispositivo

Handler: `listAuditEvents` (linha 207).

```ts
@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@ApiBadRequestResponse({
  type: MobileDeviceAdminErrorEntity,
  description:
    "DTO, UUID, filtro ou período inválido. O bootstrap remove campos extras antes da validação do controller.",
})
@ApiUnauthorizedResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Sessão ausente, inválida ou usuário inativo.",
})
@ApiForbiddenResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Permissão ausente ou lojas solicitadas fora do escopo.",
})
@ApiInternalServerErrorResponse({
  type: MobileDeviceAdminErrorEntity,
  description: "Falha inesperada no processamento.",
})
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
@ApiOperation({
    summary: "Consultar auditoria sanitizada de um dispositivo",
    description:
      "Exige mobile-device-audit:consultar e escopo sobre todas as lojas atuais. deviceId e período são obrigatórios, com máximo de 90 dias inclusivos em UTC. Metadados seguem allowlist por evento; tokens, hashes e detalhes desconhecidos não são retornados.",
  })
@ApiNotFoundResponse({ type: MobileDeviceAdminErrorEntity })
@Permissions("mobile-device-audit:consultar")
@ApiOkResponse({ type: PaginatedMobileDeviceAuditEventsEntity })
listAuditEvents(@Query() query: ListMobileDeviceAuditEventsQueryDto, @Req() req: any)
```
