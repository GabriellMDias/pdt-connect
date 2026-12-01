# DataDictionaryController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/data-dictionary/data-dictionary.controller.ts)

## GET /api/data-dictionary/sync/status

Consultar o estado da sincronização Prisma nesta instância

Handler: `syncStatus` (linha 86).

```ts
@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
@Get("sync/status")
@ApiOperation({
    summary: "Consultar o estado da sincronização Prisma nesta instância",
  })
@ApiOkResponse({ type: DictionarySyncStatusResponse })
@PermissionsAny("data-dictionary:consultar", "data-dictionary:manter")
syncStatus()
```

## POST /api/data-dictionary/sync/pdt-connect

Reconciliar o catálogo com o manifesto Prisma instalado

Handler: `synchronize` (linha 96).

```ts
@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
@Post("sync/pdt-connect")
@ApiOperation({
    summary: "Reconciliar o catálogo com o manifesto Prisma instalado",
  })
@ApiCreatedResponse({
    type: DictionarySyncStatusResponse,
    description:
      "Sincronização concluída. Mantido o status 201 já usado pelo endpoint POST.",
  })
@ApiServiceUnavailableResponse({ type: DictionaryErrorResponse })
@Permissions("data-dictionary:manter")
synchronize()
```

## POST /api/data-dictionary/entities/:id/refresh

Atualizar a estrutura de uma entidade preservando curadoria e IDs

Handler: `refresh` (linha 111).

```ts
@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
@Post("entities/:id/refresh")
@ApiParam({
    name: "id",
    type: "integer",
    description: "Identificador da entidade; convertido por ParseIntPipe.",
  })
@ApiOperation({
    summary:
      "Atualizar a estrutura de uma entidade preservando curadoria e IDs",
  })
@ApiCreatedResponse({ type: DictionaryEntityDetailResponse })
@ApiNotFoundResponse({ type: DictionaryErrorResponse })
@ApiServiceUnavailableResponse({ type: DictionaryErrorResponse })
@Permissions("data-dictionary:manter")
refresh(@Param("id", ParseIntPipe) id: number)
```

## GET /api/data-dictionary/introspection/schemas

Listar schemas permitidos de uma fonte

Handler: `listSchemas` (linha 134).

```ts
@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
@Get("introspection/schemas")
@ApiOkResponse({ type: [String] })
@ApiServiceUnavailableResponse({ type: DictionaryErrorResponse })
@PermissionsAny("data-dictionary:consultar", "data-dictionary:manter")
@ApiOperation({ summary: "Listar schemas permitidos de uma fonte" })
listSchemas(@Query() query: SourceQueryDto)
```

## GET /api/data-dictionary/introspection/objects

Listar tabelas e views permitidas de um schema

Handler: `listObjects` (linha 143).

```ts
@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
@Get("introspection/objects")
@ApiOkResponse({ type: [DictionaryObjectResponse] })
@ApiServiceUnavailableResponse({ type: DictionaryErrorResponse })
@PermissionsAny("data-dictionary:consultar", "data-dictionary:manter")
@ApiOperation({ summary: "Listar tabelas e views permitidas de um schema" })
listObjects(@Query() query: ObjectsQueryDto)
```

## POST /api/data-dictionary/introspection/preview

Visualizar metadados detectados sem persisti-los

Handler: `preview` (linha 152).

```ts
@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
@Post("introspection/preview")
@ApiCreatedResponse({
    type: DictionaryPreviewResponse,
    description: "Prévia sem persistência; mantido o status 201 existente.",
  })
@ApiNotFoundResponse({ type: DictionaryErrorResponse })
@ApiServiceUnavailableResponse({ type: DictionaryErrorResponse })
@Permissions("data-dictionary:manter")
@ApiOperation({ summary: "Visualizar metadados detectados sem persisti-los" })
preview(@Body() dto: IntrospectionPreviewDto)
```

## GET /api/data-dictionary/entities

Listar entidades do Dicionário de Dados

Handler: `listEntities` (linha 169).

```ts
@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
@Get("entities")
@ApiOkResponse({ type: [DictionaryEntitySummaryResponse] })
@PermissionsAny("data-dictionary:consultar", "data-dictionary:manter")
@ApiOperation({ summary: "Listar entidades do Dicionário de Dados" })
listEntities(@Query() query: ListDataDictionaryEntitiesDto)
```

## POST /api/data-dictionary/entities/import

Confirmar importação de uma tabela ou view

Handler: `importEntity` (linha 177).

```ts
@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
@Post("entities/import")
@ApiCreatedResponse({ type: DictionaryEntityDetailResponse })
@ApiConflictResponse({ type: DictionaryErrorResponse })
@ApiNotFoundResponse({ type: DictionaryErrorResponse })
@ApiServiceUnavailableResponse({ type: DictionaryErrorResponse })
@Permissions("data-dictionary:manter")
@ApiOperation({ summary: "Confirmar importação de uma tabela ou view" })
importEntity(@Body() dto: ImportDataDictionaryEntityDto)
```

## GET /api/data-dictionary/entities/:id

Consultar entidade, campos e relações

Handler: `getEntity` (linha 188).

```ts
@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
@Get("entities/:id")
@ApiParam({
    name: "id",
    type: "integer",
    description: "Identificador da entidade; convertido por ParseIntPipe.",
  })
@ApiOkResponse({ type: DictionaryEntityDetailResponse })
@ApiNotFoundResponse({ type: DictionaryErrorResponse })
@PermissionsAny("data-dictionary:consultar", "data-dictionary:manter")
@ApiOperation({ summary: "Consultar entidade, campos e relações" })
getEntity(@Param("id", ParseIntPipe) id: number)
```

## PATCH /api/data-dictionary/entities/:id

Editar metadados de uma entidade

Handler: `updateEntity` (linha 202).

```ts
@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
@Patch("entities/:id")
@ApiParam({
    name: "id",
    type: "integer",
    description: "Identificador da entidade; convertido por ParseIntPipe.",
  })
@ApiOkResponse({ type: DictionaryEntityDetailResponse })
@ApiNotFoundResponse({ type: DictionaryErrorResponse })
@Permissions("data-dictionary:manter")
@ApiOperation({ summary: "Editar metadados de uma entidade" })
updateEntity(@Param("id", ParseIntPipe) id: number, @Body() dto: UpdateDataDictionaryEntityDto)
```

## PATCH /api/data-dictionary/fields/:id

Editar metadados de um campo

Handler: `updateField` (linha 219).

```ts
@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
@Patch("fields/:id")
@ApiParam({
    name: "id",
    type: "integer",
    description: "Identificador do campo; convertido por ParseIntPipe.",
  })
@ApiOkResponse({ type: DictionaryEntityDetailResponse })
@ApiNotFoundResponse({ type: DictionaryErrorResponse })
@Permissions("data-dictionary:manter")
@ApiOperation({ summary: "Editar metadados de um campo" })
updateField(@Param("id", ParseIntPipe) id: number, @Body() dto: UpdateDataDictionaryFieldDto)
```

## GET /api/data-dictionary/relations

Listar relações do Dicionário de Dados

Handler: `listRelations` (linha 236).

```ts
@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
@Get("relations")
@ApiOkResponse({ type: [DictionaryRelationResponse] })
@PermissionsAny("data-dictionary:consultar", "data-dictionary:manter")
@ApiOperation({ summary: "Listar relações do Dicionário de Dados" })
listRelations(@Query() query: ListDataDictionaryRelationsDto)
```

## POST /api/data-dictionary/relations

Criar uma relação entre entidades e campos

Handler: `createRelation` (linha 244).

```ts
@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
@Post("relations")
@ApiCreatedResponse({ type: DictionaryRelationResponse })
@ApiNotFoundResponse({ type: DictionaryErrorResponse })
@ApiConflictResponse({ type: DictionaryErrorResponse })
@Permissions("data-dictionary:manter")
@ApiOperation({ summary: "Criar uma relação entre entidades e campos" })
createRelation(@Body() dto: CreateDataDictionaryRelationDto)
```

## PATCH /api/data-dictionary/relations/:id

Editar ou ativar/desativar uma relação

Handler: `updateRelation` (linha 254).

```ts
@ApiTags("data-dictionary")
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: DictionaryErrorResponse,
  description: "Sessão ausente, inválida ou usuário sem acesso ativo.",
})
@ApiForbiddenResponse({
  type: DictionaryErrorResponse,
  description: "Permissão de consulta ou manutenção ausente.",
})
@ApiBadRequestResponse({
  type: DictionaryErrorResponse,
  description:
    "Entrada inválida ou operação incompatível com os metadados protegidos.",
})
@ApiInternalServerErrorResponse({
  type: DictionaryErrorResponse,
  description: "Falha inesperada no processamento.",
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("data-dictionary")
@Patch("relations/:id")
@ApiParam({
    name: "id",
    type: "integer",
    description: "Identificador da relação; convertido por ParseIntPipe.",
  })
@ApiOkResponse({ type: DictionaryRelationResponse })
@ApiNotFoundResponse({ type: DictionaryErrorResponse })
@ApiConflictResponse({ type: DictionaryErrorResponse })
@Permissions("data-dictionary:manter")
@ApiOperation({ summary: "Editar ou ativar/desativar uma relação" })
updateRelation(@Param("id", ParseIntPipe) id: number, @Body() dto: UpdateDataDictionaryRelationDto)
```
