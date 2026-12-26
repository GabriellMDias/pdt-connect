# PermissionsController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/config/permissions/permissions.controller.ts)

## GET /api/permissions

Listar o catálogo ativo de permissões

Handler: `findAllPermissions` (linha 43).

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

Handler: `findPermissionsPerUser` (linha 55).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("permissions")
@ApiTags("permissions")
@Get(":userId")
@ApiOperation({ summary: 'Consultar concessões de um usuário', description: 'O próprio usuário e o usuário zero podem consultar. Para outro usuário, requer permissions:consultar ou permissions:editar ativa. Agrupa global e lojas por código ativo. A lista vazia indica um usuário existente sem concessões ativas.' })
@ApiParam({ name: 'userId', schema: { type: 'integer', format: 'int32', minimum: -2147483648, maximum: 2147483647 } })
@ApiBadRequestResponse({ type: PermissionErrorEntity })
@ApiUnauthorizedResponse({ type: PermissionErrorEntity })
@ApiForbiddenResponse({ type: PermissionErrorEntity })
@ApiNotFoundResponse({ type: PermissionNotFoundEntity, description: 'Usuário não encontrado.' })
@ApiBearerAuth()
@ApiOkResponse({ type: UserPermissionEntity })
findPermissionsPerUser(@Param("userId", ParseIntPipe) userId: number, @Req() request: Request)
```

## PATCH /api/permissions/:userId

Habilitar ou remover concessões no escopo informado

Handler: `update` (linha 79).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("permissions")
@ApiTags("permissions")
@Patch(":userId")
@ApiOperation({
    summary: 'Habilitar ou remover concessões no escopo informado',
    description: 'Requer permissions:editar. Envie permissionsCode sem repetições e enable booleano. Somente enable=false revoga. Omitir storeId ou enviar null seleciona o escopo global. Cada lote é transacional e retorna a visão agrupada. O serviço não exige useStorePermission nem restringe o alcance administrativo por loja.',
  })
@ApiParam({ name: 'userId', schema: { type: 'integer', format: 'int32', minimum: -2147483648, maximum: 2147483647 } })
@ApiBadRequestResponse({ type: PermissionErrorEntity })
@ApiUnauthorizedResponse({ type: PermissionErrorEntity })
@ApiForbiddenResponse({ type: PermissionErrorEntity })
@ApiNotFoundResponse({ type: PermissionNotFoundEntity, description: 'Usuário não encontrado, inclusive em lote vazio, ou código inexistente ou inativo.' })
@ApiConflictResponse({ type: PermissionErrorEntity, description: 'Conflito ao confirmar o conjunto de concessões. As gravações deste lote foram desfeitas.' })
@ApiInternalServerErrorResponse({ type: PermissionErrorEntity })
@ApiBearerAuth()
@Permissions("permissions:editar")
@ApiOkResponse({ type: UserPermissionEntity })
update(@Param("userId", ParseIntPipe) userId: number, @Body() updateUserPermissionDto: UpdateUserPermissionDto)
```
