# DailyResultConfigController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/dre/daily-result-config/daily-result-config.controller.ts)

## GET /api/dre/daily-result-config

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findAll` (linha 34).

```ts
@Controller("dre/daily-result-config")
@ApiTags("dre")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Get()
@Permissions("dre:configurar-dre")
@ApiOkResponse({ type: DailyResultLineConfigEntity, isArray: true })
findAll(@Query("includeInactive") includeInactive?: string)
```

## GET /api/dre/daily-result-config/vrmaster-dre-options

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findVrMasterDreOptions` (linha 41).

```ts
@Controller("dre/daily-result-config")
@ApiTags("dre")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Get("vrmaster-dre-options")
@Permissions("dre:configurar-dre")
findVrMasterDreOptions()
```

## POST /api/dre/daily-result-config

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 47).

```ts
@Controller("dre/daily-result-config")
@ApiTags("dre")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Post()
@Permissions("dre:configurar-dre")
@ApiCreatedResponse({ type: DailyResultLineConfigEntity })
create(@Body() dto: CreateDailyResultLineConfigDto)
```

## POST /api/dre/daily-result-config/seed-default

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `seedDefault` (linha 54).

```ts
@Controller("dre/daily-result-config")
@ApiTags("dre")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Post("seed-default")
@Permissions("dre:configurar-dre")
seedDefault()
```

## PATCH /api/dre/daily-result-config/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 60).

```ts
@Controller("dre/daily-result-config")
@ApiTags("dre")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Patch(":id")
@Permissions("dre:configurar-dre")
@ApiOkResponse({ type: DailyResultLineConfigEntity })
update(@Param("id", ParseIntPipe) id: number, @Body() dto: UpdateDailyResultLineConfigDto)
```

## DELETE /api/dre/daily-result-config/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 70).

```ts
@Controller("dre/daily-result-config")
@ApiTags("dre")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Delete(":id")
@Permissions("dre:configurar-dre")
@ApiOkResponse({ type: DailyResultLineConfigEntity })
remove(@Param("id", ParseIntPipe) id: number)
```
