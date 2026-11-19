# DailyResultConfigController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/dre/daily-result-config/daily-result-config.controller.ts)

## GET /api/dre/daily-result-config

Listar linhas configuradas do Resultado Diário

Handler: `findAll` (linha 51).

```ts
@Controller("dre/daily-result-config")
@ApiTags("dre")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@Get()
@Permissions("dre:configurar-dre")
@ApiOperation({ summary: "Listar linhas configuradas do Resultado Diário" })
@ApiQuery({
    name: "includeInactive",
    required: false,
    type: String,
    example: "true",
    description: "Somente o texto true inclui linhas inativas.",
  })
@ApiOkResponse({ type: DailyResultLineConfigEntity, isArray: true })
findAll(@Query("includeInactive") includeInactive?: string)
```

## GET /api/dre/daily-result-config/vrmaster-dre-options

Consultar DREs e contas disponíveis no VRMaster

Handler: `findVrMasterDreOptions` (linha 66).

```ts
@Controller("dre/daily-result-config")
@ApiTags("dre")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@Get("vrmaster-dre-options")
@Permissions("dre:configurar-dre")
@ApiOperation({ summary: "Consultar DREs e contas disponíveis no VRMaster" })
@ApiOkResponse({ type: [VrMasterDreOptionEntity] })
findVrMasterDreOptions()
```

## POST /api/dre/daily-result-config

Cadastrar uma linha do Resultado Diário

Handler: `create` (linha 74).

```ts
@Controller("dre/daily-result-config")
@ApiTags("dre")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@Post()
@Permissions("dre:configurar-dre")
@ApiOperation({ summary: "Cadastrar uma linha do Resultado Diário" })
@ApiCreatedResponse({ type: DailyResultLineConfigEntity })
@ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
@ApiConflictResponse({ type: DailyResultConfigErrorEntity })
create(@Body() dto: CreateDailyResultLineConfigDto)
```

## POST /api/dre/daily-result-config/seed-default

Restaurar as linhas padrão do Resultado Diário

Handler: `seedDefault` (linha 84).

```ts
@Controller("dre/daily-result-config")
@ApiTags("dre")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@Post("seed-default")
@Permissions("dre:configurar-dre")
@ApiOperation({
    summary: "Restaurar as linhas padrão do Resultado Diário",
    description: "Reaplica os valores padrão às chaves conhecidas em uma transação e preserva as linhas customizadas.",
  })
@ApiCreatedResponse({ type: DailyResultDefaultsEntity })
seedDefault()
```

## PATCH /api/dre/daily-result-config/:id

Editar parâmetros da linha do Resultado Diário

Handler: `update` (linha 95).

```ts
@Controller("dre/daily-result-config")
@ApiTags("dre")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@Patch(":id")
@Permissions("dre:configurar-dre")
@ApiOperation({ summary: "Editar parâmetros da linha do Resultado Diário" })
@ApiParam({ name: "id", schema: { type: "integer" } })
@ApiOkResponse({ type: DailyResultLineConfigEntity })
@ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
@ApiNotFoundResponse({ type: DailyResultConfigErrorEntity })
@ApiConflictResponse({ type: DailyResultConfigErrorEntity })
update(@Param("id", ParseIntPipe) id: number, @Body() dto: UpdateDailyResultLineConfigDto)
```

## DELETE /api/dre/daily-result-config/:id

Desativar e ocultar uma linha do Resultado Diário

Handler: `remove` (linha 110).

```ts
@Controller("dre/daily-result-config")
@ApiTags("dre")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@Delete(":id")
@Permissions("dre:configurar-dre")
@ApiOperation({ summary: "Desativar e ocultar uma linha do Resultado Diário" })
@ApiParam({ name: "id", schema: { type: "integer" } })
@ApiOkResponse({ type: DailyResultLineConfigEntity })
@ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
@ApiNotFoundResponse({ type: DailyResultConfigErrorEntity })
remove(@Param("id", ParseIntPipe) id: number)
```
