# PermissionsController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/config/permissions/permissions.controller.ts)

## GET /api/permissions

Listar o catálogo ativo de permissões

Handler: `findAllPermissions` (linha 42).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("permissions")
@ApiTags("permissions")
@Get()
@ApiOperation({ summary: 'Listar o catálogo ativo de permissões', description: 'Requer permissions:consultar ou permissions:editar. Ordena por código e resolve o grupo pelo prefixo quando ausente. A concessão administrativa não é limitada por loja neste guard.' })
@ApiUnauthorizedResponse({ type: PermissionErrorEntity })
@ApiForbiddenResponse({ type: PermissionErrorEntity })
@ApiBearerAuth()
@PermissionsAny("permissions:consultar", "permissions:editar")
@ApiOkResponse({ type: PermissionEntity, isArray: true })
findAllPermissions()
```

## GET /api/permissions/:userId

Consultar concessões de um usuário

Handler: `findPermissionsPerUser` (linha 54).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("permissions")
@ApiTags("permissions")
@Get(":userId")
@ApiOperation({ summary: 'Consultar concessões de um usuário', description: 'O próprio usuário e o usuário zero podem consultar; para outro usuário, requer permissions:consultar ou permissions:editar ativa. Agrupa global e lojas por código ativo. Usuário sem concessões ou inexistente retorna permissions vazio.' })
@ApiParam({ name: 'userId', schema: { type: 'integer' } })
@ApiBadRequestResponse({ type: PermissionErrorEntity })
@ApiUnauthorizedResponse({ type: PermissionErrorEntity })
@ApiForbiddenResponse({ type: PermissionErrorEntity })
@ApiBearerAuth()
@ApiOkResponse({ type: UserPermissionEntity })
findPermissionsPerUser(@Param("userId", ParseIntPipe) userId: number, @Req() request: Request)
```

## PATCH /api/permissions/:userId

Habilitar ou remover concessões no escopo informado

Handler: `update` (linha 77).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("permissions")
@ApiTags("permissions")
@Patch(":userId")
@ApiOperation({ summary: 'Habilitar ou remover concessões no escopo informado', description: 'Requer permissions:editar. Aplica o lote em transação e retorna a visão agrupada com status 200. Omissão/null de storeId representa global. O DTO parcial aceita enable ausente/null como remoção; permissionsCode ausente/null causa 500. Não valida useStorePermission nem restringe o alcance administrativo por loja.' })
@ApiParam({ name: 'userId', schema: { type: 'integer' } })
@ApiBadRequestResponse({ type: PermissionErrorEntity })
@ApiUnauthorizedResponse({ type: PermissionErrorEntity })
@ApiForbiddenResponse({ type: PermissionErrorEntity })
@ApiNotFoundResponse({ type: PermissionErrorEntity })
@ApiInternalServerErrorResponse({ type: PermissionErrorEntity })
@ApiBearerAuth()
@Permissions("permissions:editar")
@ApiOkResponse({ type: UserPermissionEntity })
update(@Param("userId", ParseIntPipe) userId: number, @Body() updateUserPermissionDto: UpdateUserPermissionDto)
```
