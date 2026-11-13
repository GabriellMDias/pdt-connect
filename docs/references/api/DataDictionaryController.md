# DataDictionaryController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/data-dictionary/data-dictionary.controller.ts)

## GET /api/data-dictionary/sync/status

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `syncStatus` (linha 43).

```ts
@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
@Get('sync/status')
@PermissionsAny('data-dictionary:consultar', 'data-dictionary:manter')
syncStatus()
```

## POST /api/data-dictionary/sync/pdt-connect

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `synchronize` (linha 47).

```ts
@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
@Post('sync/pdt-connect')
@Permissions('data-dictionary:manter')
synchronize()
```

## POST /api/data-dictionary/entities/:id/refresh

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `refresh` (linha 51).

```ts
@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
@Post('entities/:id/refresh')
@Permissions('data-dictionary:manter')
refresh(@Param('id', ParseIntPipe) id: number)
```

## GET /api/data-dictionary/introspection/schemas

Listar schemas permitidos de uma fonte

Handler: `listSchemas` (linha 62).

```ts
@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
@Get('introspection/schemas')
@PermissionsAny('data-dictionary:consultar', 'data-dictionary:manter')
@ApiOperation({ summary: 'Listar schemas permitidos de uma fonte' })
listSchemas(@Query() query: SourceQueryDto)
```

## GET /api/data-dictionary/introspection/objects

Listar tabelas e views permitidas de um schema

Handler: `listObjects` (linha 69).

```ts
@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
@Get('introspection/objects')
@PermissionsAny('data-dictionary:consultar', 'data-dictionary:manter')
@ApiOperation({ summary: 'Listar tabelas e views permitidas de um schema' })
listObjects(@Query() query: ObjectsQueryDto)
```

## POST /api/data-dictionary/introspection/preview

Visualizar metadados detectados sem persisti-los

Handler: `preview` (linha 76).

```ts
@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
@Post('introspection/preview')
@Permissions('data-dictionary:manter')
@ApiOperation({ summary: 'Visualizar metadados detectados sem persisti-los' })
preview(@Body() dto: IntrospectionPreviewDto)
```

## GET /api/data-dictionary/entities

Listar entidades do Dicionário de Dados

Handler: `listEntities` (linha 87).

```ts
@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
@Get('entities')
@PermissionsAny('data-dictionary:consultar', 'data-dictionary:manter')
@ApiOperation({ summary: 'Listar entidades do Dicionário de Dados' })
listEntities(@Query() query: ListDataDictionaryEntitiesDto)
```

## POST /api/data-dictionary/entities/import

Confirmar importação de uma tabela ou view

Handler: `importEntity` (linha 94).

```ts
@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
@Post('entities/import')
@Permissions('data-dictionary:manter')
@ApiOperation({ summary: 'Confirmar importação de uma tabela ou view' })
importEntity(@Body() dto: ImportDataDictionaryEntityDto)
```

## GET /api/data-dictionary/entities/:id

Consultar entidade, campos e relações

Handler: `getEntity` (linha 101).

```ts
@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
@Get('entities/:id')
@PermissionsAny('data-dictionary:consultar', 'data-dictionary:manter')
@ApiOperation({ summary: 'Consultar entidade, campos e relações' })
getEntity(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/data-dictionary/entities/:id

Editar metadados de uma entidade

Handler: `updateEntity` (linha 108).

```ts
@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
@Patch('entities/:id')
@Permissions('data-dictionary:manter')
@ApiOperation({ summary: 'Editar metadados de uma entidade' })
updateEntity(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDataDictionaryEntityDto)
```

## PATCH /api/data-dictionary/fields/:id

Editar metadados de um campo

Handler: `updateField` (linha 118).

```ts
@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
@Patch('fields/:id')
@Permissions('data-dictionary:manter')
@ApiOperation({ summary: 'Editar metadados de um campo' })
updateField(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDataDictionaryFieldDto)
```

## GET /api/data-dictionary/relations

Listar relações do Dicionário de Dados

Handler: `listRelations` (linha 128).

```ts
@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
@Get('relations')
@PermissionsAny('data-dictionary:consultar', 'data-dictionary:manter')
@ApiOperation({ summary: 'Listar relações do Dicionário de Dados' })
listRelations(@Query() query: ListDataDictionaryRelationsDto)
```

## POST /api/data-dictionary/relations

Criar uma relação entre entidades e campos

Handler: `createRelation` (linha 135).

```ts
@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
@Post('relations')
@Permissions('data-dictionary:manter')
@ApiOperation({ summary: 'Criar uma relação entre entidades e campos' })
createRelation(@Body() dto: CreateDataDictionaryRelationDto)
```

## PATCH /api/data-dictionary/relations/:id

Editar ou ativar/desativar uma relação

Handler: `updateRelation` (linha 142).

```ts
@ApiTags('data-dictionary')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('data-dictionary')
@Patch('relations/:id')
@Permissions('data-dictionary:manter')
@ApiOperation({ summary: 'Editar ou ativar/desativar uma relação' })
updateRelation(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDataDictionaryRelationDto)
```
