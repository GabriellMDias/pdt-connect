# ParametersController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/config/parameters/parameters.controller.ts)

## GET /api/parameters

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `list` (linha 17).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('parameters')
@ApiTags('parameters')
@ApiBearerAuth()
@Get()
@Permissions('parameters:consultar')
list(@Query('storeId') storeId?: string)
```

## GET /api/parameters/:code

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getOne` (linha 24).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('parameters')
@ApiTags('parameters')
@ApiBearerAuth()
@Get(':code')
@Permissions('parameters:consultar')
getOne(@Param('code') code: string, @Query('storeId') storeId?: string)
```

## PATCH /api/parameters/:code

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `patch` (linha 34).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('parameters')
@ApiTags('parameters')
@ApiBearerAuth()
@Patch(':code')
@Permissions('parameters:editar')
patch(@Param('code') code: string, @Body() dto: UpdateParameterDto)
```
