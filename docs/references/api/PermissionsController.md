# PermissionsController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/config/permissions/permissions.controller.ts)

## GET /api/permissions

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findAllPermissions` (linha 36).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("permissions")
@ApiTags("permissions")
@Get()
@ApiBearerAuth()
@PermissionsAny("permissions:consultar", "permissions:editar")
@ApiOkResponse({ type: PermissionEntity, isArray: true })
findAllPermissions()
```

## GET /api/permissions/:userId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findPermissionsPerUser` (linha 45).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("permissions")
@ApiTags("permissions")
@Get(":userId")
@ApiBearerAuth()
@ApiOkResponse({ type: UserPermissionEntity })
findPermissionsPerUser(@Param("userId", ParseIntPipe) userId: number, @Req() request: Request)
```

## PATCH /api/permissions/:userId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 63).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("permissions")
@ApiTags("permissions")
@Patch(":userId")
@ApiBearerAuth()
@Permissions("permissions:editar")
@ApiCreatedResponse({ type: UserPermissionEntity, isArray: true })
update(@Param("userId", ParseIntPipe) userId: number, @Body() updateUserPermissionDto: UpdateUserPermissionDto)
```
