# ParametersController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/config/parameters/parameters.controller.ts)

## GET /api/parameters

Listar parâmetros e o valor efetivo opcional por loja

Handler: `list` (linha 21).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('parameters')
@ApiTags('parameters')
@ApiBearerAuth()
@Get()
@ApiOperation({ summary: 'Listar parâmetros e o valor efetivo opcional por loja', description: 'Requer parameters:consultar ativa, independentemente da loja da concessão. Escolhe STORE por tenantKey e depois GLOBAL; sem valor retorna null. Somente SMTP_PASSWORD e WEATHER_API_KEY são mascarados. JSON legado inválido pode causar 500.' })
@ApiQuery({ name: 'storeId', required: false, type: String, description: 'Convertido por Number sem DTO; zero, vazio e NaN seguem o fallback global. Não valida existência ou autorização da loja.' })
@ApiOkResponse({ type: ParameterListEntity, isArray: true })
@ApiUnauthorizedResponse({ type: ParameterErrorEntity })
@ApiForbiddenResponse({ type: ParameterErrorEntity })
@ApiInternalServerErrorResponse({ type: ParameterErrorEntity })
@Permissions('parameters:consultar')
list(@Query('storeId') storeId?: string)
```

## GET /api/parameters/:code

Consultar o valor efetivo de um parâmetro

Handler: `getOne` (linha 34).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('parameters')
@ApiTags('parameters')
@ApiBearerAuth()
@Get(':code')
@ApiOperation({ summary: 'Consultar o valor efetivo de um parâmetro', description: 'Requer parameters:consultar ativa. Escolhe STORE por tenantKey e depois GLOBAL; definição ou valor ausente retorna 404. BOOL retorna string, DECIMAL permanece texto e JSON é desserializado. O fallback também se aplica a definições STORE sem override.' })
@ApiParam({ name: 'code', type: String })
@ApiQuery({ name: 'storeId', required: false, type: String, description: 'Mesma conversão permissiva da listagem; o serviço não verifica escopo por loja do operador.' })
@ApiOkResponse({ type: ParameterEffectiveEntity })
@ApiUnauthorizedResponse({ type: ParameterErrorEntity })
@ApiForbiddenResponse({ type: ParameterErrorEntity })
@ApiNotFoundResponse({ type: ParameterErrorEntity })
@ApiInternalServerErrorResponse({ type: ParameterErrorEntity })
@Permissions('parameters:consultar')
getOne(@Param('code') code: string, @Query('storeId') storeId?: string)
```

## PATCH /api/parameters/:code

Gravar valor global ou override de um parâmetro existente

Handler: `patch` (linha 52).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('parameters')
@ApiTags('parameters')
@ApiBearerAuth()
@Patch(':code')
@ApiOperation({ summary: 'Gravar valor global ou override de um parâmetro existente', description: 'Requer parameters:editar ativa. GLOBAL recusa storeId e STORE o exige; BOTH aceita os dois. Upsert por definição/tenantKey, sem criar definições. Valor sempre chega como string; segredos reconhecidos retornam máscara. A máscara enviada preserva o registro existente, mas não cria um segredo novo.' })
@ApiParam({ name: 'code', type: String })
@ApiOkResponse({ type: ParameterEffectiveEntity })
@ApiBadRequestResponse({ type: ParameterErrorEntity })
@ApiUnauthorizedResponse({ type: ParameterErrorEntity })
@ApiForbiddenResponse({ type: ParameterErrorEntity })
@ApiNotFoundResponse({ type: ParameterErrorEntity })
@ApiInternalServerErrorResponse({ type: ParameterErrorEntity })
@Permissions('parameters:editar')
patch(@Param('code') code: string, @Body() dto: UpdateParameterDto)
```
