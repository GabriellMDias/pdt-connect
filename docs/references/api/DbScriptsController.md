# DbScriptsController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/config/db-scripts/db-scripts.controller.ts)

## GET /api/db-scripts

Listar scripts cadastrados

Handler: `list` (linha 33).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiTags('db-scripts')
@ApiExtraModels(DbScriptEntity, DbScriptRunEntity, DbScriptRunPaginatedEntity, OkResponseDto)
@Controller('db-scripts')
@Get()
@Permissions('dbScripts:consultar')
@ApiOperation({ summary: 'Listar scripts cadastrados' })
@ApiOkResponse({ type: DbScriptEntity, isArray: true })
list()
```

## GET /api/db-scripts/:id

Obter um script

Handler: `get` (linha 41).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiTags('db-scripts')
@ApiExtraModels(DbScriptEntity, DbScriptRunEntity, DbScriptRunPaginatedEntity, OkResponseDto)
@Controller('db-scripts')
@Get(':id')
@Permissions('dbScripts:consultar')
@ApiOperation({ summary: 'Obter um script' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: DbScriptEntity })
get(@Param('id', ParseIntPipe) id: number)
```

## GET /api/db-scripts/:id/runs

Listar execuções (runs) de um script

Handler: `runs` (linha 50).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiTags('db-scripts')
@ApiExtraModels(DbScriptEntity, DbScriptRunEntity, DbScriptRunPaginatedEntity, OkResponseDto)
@Controller('db-scripts')
@Get(':id/runs')
@Permissions('dbScripts:consultar')
@ApiOperation({ summary: 'Listar execuções (runs) de um script' })
@ApiParam({ name: 'id', type: Number })
@ApiQuery({ name: 'page', required: false, type: Number })
@ApiQuery({ name: 'pageSize', required: false, type: Number })
@ApiQuery({ name: 'initialDate', required: false, type: String, description: 'YYYY-MM-DD (>= startedAt)' })
@ApiQuery({ name: 'finalDate', required: false, type: String, description: 'YYYY-MM-DD (<= startedAt)' })
@ApiQuery({
    name: 'status',
    required: false,
    enum: Object.values(ScriptRunStatus), // usa o enum real do Prisma no Swagger
    description: 'Status (case-insensitive)',
  })
@ApiOkResponse({
    schema: {
      oneOf: [
        { type: 'array', items: { $ref: getSchemaPath(DbScriptRunEntity) } },
        { $ref: getSchemaPath(DbScriptRunPaginatedEntity) },
      ],
    },
  })
runs(@Param('id', ParseIntPipe) id: number, @Query('page') page?: string, @Query('pageSize') pageSize?: string, @Query('initialDate') initialDate?: string, @Query('finalDate') finalDate?: string, @Query('status') status?: string)
```

## POST /api/db-scripts

Criar script

Handler: `create` (linha 90).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiTags('db-scripts')
@ApiExtraModels(DbScriptEntity, DbScriptRunEntity, DbScriptRunPaginatedEntity, OkResponseDto)
@Controller('db-scripts')
@Post()
@Permissions('dbScripts:incluir')
@ApiOperation({ summary: 'Criar script' })
@ApiBody({
    type: CreateDbScriptDto,
    examples: {
      cronHourly: {
        summary: 'CRON (hora em hora)',
        value: {
          name: 'Exemplo CRON horário',
          description: 'Roda de hora em hora',
          sqlText: "DO $$ BEGIN RAISE NOTICE 'ok'; END $$ LANGUAGE plpgsql;",
          enabled: true,
          scheduleType: 'CRON',
          cron: { cron: '0 0 * * * *', timezone: 'America/Sao_Paulo' },
          timeoutSec: 120,
        },
      },
      interval45s: {
        summary: 'Intervalo puro (45s)',
        value: {
          name: 'Worker 45s',
          sqlText: 'SELECT now();',
          scheduleType: 'INTERVAL',
          interval: { everySeconds: 45 },
        },
      },
    },
  })
@ApiCreatedResponse({ type: DbScriptEntity })
create(@Body() dto: CreateDbScriptDto)
```

## PATCH /api/db-scripts/:id

Atualizar script

Handler: `update` (linha 140).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiTags('db-scripts')
@ApiExtraModels(DbScriptEntity, DbScriptRunEntity, DbScriptRunPaginatedEntity, OkResponseDto)
@Controller('db-scripts')
@Patch(':id')
@Permissions('dbScripts:editar')
@ApiOperation({ summary: 'Atualizar script' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: DbScriptEntity })
update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDbScriptDto)
```

## POST /api/db-scripts/:id/run-now

Executar imediatamente

Handler: `runNow` (linha 189).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiTags('db-scripts')
@ApiExtraModels(DbScriptEntity, DbScriptRunEntity, DbScriptRunPaginatedEntity, OkResponseDto)
@Controller('db-scripts')
@Post(':id/run-now')
@Permissions('dbScripts:executar')
@ApiOperation({ summary: 'Executar imediatamente' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: OkResponseDto })
runNow(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/db-scripts/:id/enable

Habilitar script

Handler: `enable` (linha 199).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiTags('db-scripts')
@ApiExtraModels(DbScriptEntity, DbScriptRunEntity, DbScriptRunPaginatedEntity, OkResponseDto)
@Controller('db-scripts')
@Patch(':id/enable')
@Permissions('dbScripts:editar')
@ApiOperation({ summary: 'Habilitar script' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: DbScriptEntity })
enable(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/db-scripts/:id/disable

Desabilitar script

Handler: `disable` (linha 208).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiTags('db-scripts')
@ApiExtraModels(DbScriptEntity, DbScriptRunEntity, DbScriptRunPaginatedEntity, OkResponseDto)
@Controller('db-scripts')
@Patch(':id/disable')
@Permissions('dbScripts:editar')
@ApiOperation({ summary: 'Desabilitar script' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: DbScriptEntity })
disable(@Param('id', ParseIntPipe) id: number)
```

## DELETE /api/db-scripts/:id

Excluir script

Handler: `remove` (linha 217).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiTags('db-scripts')
@ApiExtraModels(DbScriptEntity, DbScriptRunEntity, DbScriptRunPaginatedEntity, OkResponseDto)
@Controller('db-scripts')
@Delete(':id')
@Permissions('dbScripts:excluir')
@ApiOperation({ summary: 'Excluir script' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: OkResponseDto })
remove(@Param('id', ParseIntPipe) id: number)
```
