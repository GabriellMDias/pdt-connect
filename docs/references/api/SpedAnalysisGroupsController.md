# SpedAnalysisGroupsController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/analysis/sped-analysis-groups.controller.ts)

## GET /api/analysis/sped/groups

Listar grupos configuraveis de analises SPED

Handler: `list` (linha 46).

```ts
@ApiTags('Analysis SPED Groups')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/groups')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Get()
@Permissions('sped:consultarRegras')
@ApiOperation({ summary: 'Listar grupos configuraveis de analises SPED' })
@ApiOkResponse({ type: Object, isArray: true })
list()
```

## GET /api/analysis/sped/groups/:id

Consultar grupo de analises SPED

Handler: `get` (linha 54).

```ts
@ApiTags('Analysis SPED Groups')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/groups')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Get(':id')
@Permissions('sped:consultarRegras')
@ApiOperation({ summary: 'Consultar grupo de analises SPED' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
get(@Param('id', ParseIntPipe) id: number)
```

## POST /api/analysis/sped/groups

Criar grupo configuravel de analises SPED

Handler: `create` (linha 63).

```ts
@ApiTags('Analysis SPED Groups')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/groups')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Post()
@Permissions('sped:editarRegras')
@ApiOperation({ summary: 'Criar grupo configuravel de analises SPED' })
@ApiOkResponse({ type: Object })
create(@Body() dto: CreateSpedAnalysisGroupDto, @Req() req: any)
```

## PATCH /api/analysis/sped/groups/:id

Editar metadados do grupo SPED

Handler: `update` (linha 71).

```ts
@ApiTags('Analysis SPED Groups')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/groups')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Patch(':id')
@Permissions('sped:editarRegras')
@ApiOperation({ summary: 'Editar metadados do grupo SPED' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSpedAnalysisGroupDto, @Req() req: any)
```

## PATCH /api/analysis/sped/groups/:id/active

Ativar ou inativar grupo SPED

Handler: `updateActive` (linha 84).

```ts
@ApiTags('Analysis SPED Groups')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/groups')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Patch(':id/active')
@Permissions('sped:editarRegras')
@ApiOperation({ summary: 'Ativar ou inativar grupo SPED' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
updateActive(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSpedAnalysisGroupActiveDto, @Req() req: any)
```

## DELETE /api/analysis/sped/groups/:id

Excluir fisicamente grupo sem dependencias ou arquivar quando houver regras vinculadas

Handler: `remove` (linha 97).

```ts
@ApiTags('Analysis SPED Groups')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis/sped/groups')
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
      'Excluir fisicamente grupo sem dependencias ou arquivar quando houver regras vinculadas',
  })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: Object })
remove(@Param('id', ParseIntPipe) id: number, @Req() req: any)
```
