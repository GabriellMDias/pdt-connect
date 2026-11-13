# SpedRulesController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/analysis/sped-rules.controller.ts)

## GET /api/analysis/sped/rules

Listar regras SPED configuraveis

Handler: `list` (linha 62).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Get()
@Permissions('sped:consultarRegras')
@ApiOperation({ summary: 'Listar regras SPED configuraveis' })
@ApiOkResponse({ type: Object, isArray: true })
list()
```

## POST /api/analysis/sped/rules

Criar cadastro de analise/regra SPED

Handler: `create` (linha 70).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Post()
@Permissions('sped:editarRegras')
@ApiOperation({ summary: 'Criar cadastro de analise/regra SPED' })
@ApiOkResponse({ type: Object })
create(@Body() dto: CreateSpedRuleDto, @Req() req: any)
```

## GET /api/analysis/sped/rules/field-catalog

Listar catalogo de campos permitidos para regras SPED

Handler: `getFieldCatalog` (linha 78).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Get('field-catalog')
@Permissions('sped:consultarRegras')
@ApiOperation({
    summary: 'Listar catalogo de campos permitidos para regras SPED',
  })
@ApiOkResponse({ type: Object, isArray: true })
getFieldCatalog()
```

## GET /api/analysis/sped/rules/:id

Consultar uma regra SPED configuravel

Handler: `get` (linha 88).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Get(':id')
@Permissions('sped:consultarRegras')
@ApiOperation({ summary: 'Consultar uma regra SPED configuravel' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
get(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/analysis/sped/rules/:id

Editar metadados seguros da regra SPED

Handler: `update` (linha 97).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Patch(':id')
@Permissions('sped:editarRegras')
@ApiOperation({ summary: 'Editar metadados seguros da regra SPED' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSpedRuleDto, @Req() req: any)
```

## DELETE /api/analysis/sped/rules/:id

Excluir fisicamente regra sem historico fiscal ou arquivar quando houver publicacao/execucao

Handler: `remove` (linha 110).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Delete(':id')
@Permissions('sped:editarRegras')
@ApiOperation({
    summary:
      'Excluir fisicamente regra sem historico fiscal ou arquivar quando houver publicacao/execucao',
  })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
remove(@Param('id', ParseIntPipe) id: number, @Body() dto: DeleteSpedRuleDto, @Req() req: any)
```

## PATCH /api/analysis/sped/rules/:id/group

Mover regra SPED para outro grupo configuravel

Handler: `updateGroup` (linha 126).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Patch(':id/group')
@Permissions('sped:editarRegras')
@ApiOperation({ summary: 'Mover regra SPED para outro grupo configuravel' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
updateGroup(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSpedRuleGroupDto, @Req() req: any)
```

## POST /api/analysis/sped/rules/:id/draft

Criar nova versao DRAFT de regra SPED

Handler: `createDraft` (linha 139).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Post(':id/draft')
@Permissions('sped:editarRegras')
@ApiOperation({ summary: 'Criar nova versao DRAFT de regra SPED' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
createDraft(@Param('id', ParseIntPipe) id: number, @Body() dto: CreateSpedRuleDraftDto, @Req() req: any)
```

## POST /api/analysis/sped/rules/:id/publish

Publicar uma versao DRAFT de regra SPED

Handler: `publish` (linha 152).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Post(':id/publish')
@Permissions('sped:editarRegras')
@ApiOperation({ summary: 'Publicar uma versao DRAFT de regra SPED' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
publish(@Param('id', ParseIntPipe) id: number, @Body() dto: PublishSpedRuleVersionDto, @Req() req: any)
```

## POST /api/analysis/sped/rules/:id/rollback

Voltar a versao atual para uma publicada anterior

Handler: `rollback` (linha 165).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Post(':id/rollback')
@Permissions('sped:editarRegras')
@ApiOperation({ summary: 'Voltar a versao atual para uma publicada anterior' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
rollback(@Param('id', ParseIntPipe) id: number, @Body() dto: RollbackSpedRuleDto, @Req() req: any)
```

## PATCH /api/analysis/sped/rules/:id/active

Ativar ou desativar a regra configuravel em shadow mode

Handler: `updateActive` (linha 178).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Patch(':id/active')
@Permissions('sped:editarRegras')
@ApiOperation({
    summary: 'Ativar ou desativar a regra configuravel em shadow mode',
  })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
updateActive(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSpedRuleActiveDto, @Req() req: any)
```

## PATCH /api/analysis/sped/rules/:id/mode

Alterar modo operacional da regra configuravel SPED

Handler: `updateMode` (linha 193).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Patch(':id/mode')
@Permissions('sped:editarRegras')
@ApiOperation({
    summary: 'Alterar modo operacional da regra configuravel SPED',
  })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
updateMode(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSpedRuleModeDto, @Req() req: any)
```

## POST /api/analysis/sped/rules/:id/test-run

Executar dry-run de uma versao de regra SPED

Handler: `testRun` (linha 208).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Post(':id/test-run')
@Permissions('sped:editarRegras', 'sped:consultarRelatorioSPED')
@ApiOperation({ summary: 'Executar dry-run de uma versao de regra SPED' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
testRun(@Param('id', ParseIntPipe) id: number, @Body() dto: RunSpedRuleTestDto, @Req() req: any)
```

## GET /api/analysis/sped/rules/:id/exceptions

Listar excecoes simples da regra SPED

Handler: `listExceptions` (linha 221).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Get(':id/exceptions')
@Permissions('sped:consultarRegras')
@ApiOperation({ summary: 'Listar excecoes simples da regra SPED' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object, isArray: true })
listExceptions(@Param('id', ParseIntPipe) id: number)
```

## POST /api/analysis/sped/rules/:id/exceptions

Criar excecao simples da regra SPED

Handler: `createException` (linha 230).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Post(':id/exceptions')
@Permissions('sped:editarRegras')
@ApiOperation({ summary: 'Criar excecao simples da regra SPED' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
createException(@Param('id', ParseIntPipe) id: number, @Body() dto: CreateSpedRuleExceptionDto, @Req() req: any)
```

## PATCH /api/analysis/sped/rules/:id/exceptions/:exceptionId

Editar excecao simples da regra SPED

Handler: `updateException` (linha 243).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Patch(':id/exceptions/:exceptionId')
@Permissions('sped:editarRegras')
@ApiOperation({ summary: 'Editar excecao simples da regra SPED' })
@ApiParam({ name: 'id', type: Number })
@ApiParam({ name: 'exceptionId', type: Number })
@ApiOkResponse({ type: Object })
updateException(@Param('id', ParseIntPipe) id: number, @Param('exceptionId', ParseIntPipe) exceptionId: number, @Body() dto: UpdateSpedRuleExceptionDto, @Req() req: any)
```

## PATCH /api/analysis/sped/rules/:id/exceptions/:exceptionId/active

Ativar ou inativar excecao simples da regra SPED

Handler: `updateExceptionActive` (linha 258).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Patch(':id/exceptions/:exceptionId/active')
@Permissions('sped:editarRegras')
@ApiOperation({ summary: 'Ativar ou inativar excecao simples da regra SPED' })
@ApiParam({ name: 'id', type: Number })
@ApiParam({ name: 'exceptionId', type: Number })
@ApiOkResponse({ type: Object })
updateExceptionActive(@Param('id', ParseIntPipe) id: number, @Param('exceptionId', ParseIntPipe) exceptionId: number, @Body() dto: UpdateSpedRuleExceptionActiveDto, @Req() req: any)
```

## DELETE /api/analysis/sped/rules/:id/exceptions/:exceptionId

Excluir excecao simples da regra SPED

Handler: `removeException` (linha 278).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Delete(':id/exceptions/:exceptionId')
@Permissions('sped:editarRegras')
@ApiOperation({ summary: 'Excluir excecao simples da regra SPED' })
@ApiParam({ name: 'id', type: Number })
@ApiParam({ name: 'exceptionId', type: Number })
@ApiOkResponse({ type: Object })
removeException(@Param('id', ParseIntPipe) id: number, @Param('exceptionId', ParseIntPipe) exceptionId: number, @Req() req: any)
```

## GET /api/analysis/sped/rules/:id/versions

Listar versoes de uma regra SPED

Handler: `listVersions` (linha 292).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Get(':id/versions')
@Permissions('sped:consultarRegras')
@ApiOperation({ summary: 'Listar versoes de uma regra SPED' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object, isArray: true })
listVersions(@Param('id', ParseIntPipe) id: number)
```

## GET /api/analysis/sped/rules/:id/audit

Listar auditoria de uma regra SPED

Handler: `listAudit` (linha 301).

```ts
@ApiTags('Analysis SPED Rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/rules')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Get(':id/audit')
@Permissions('sped:consultarRegras')
@ApiOperation({ summary: 'Listar auditoria de uma regra SPED' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
listAudit(@Param('id', ParseIntPipe) id: number, @Query() query: SpedRuleHistoryQueryDto)
```
