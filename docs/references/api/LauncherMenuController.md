# LauncherMenuController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/launcher-menu/launcher-menu.controller.ts)

## GET /api/launcher-menu/sections

Listar as seções compartilhadas de relatórios e dashboards

Handler: `list` (linha 37).

```ts
@ApiTags("launcher-menu")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("launcher-menu/sections")
@Get()
@ApiOperation({ summary: "Listar as seções compartilhadas de relatórios e dashboards", description: "Requer JWT ativo, sem código adicional de consulta. Lista global ordenada por sortOrder e label, sem filtro por loja ou visibilidade dos lançadores." })
@ApiOkResponse({ type: LauncherMenuSectionEntity, isArray: true })
list()
```

## POST /api/launcher-menu/sections

Criar uma seção compartilhada de menu

Handler: `create` (linha 44).

```ts
@ApiTags("launcher-menu")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("launcher-menu/sections")
@Post()
@PermissionsAny("reports:manter", "dashboards:manter")
@ApiOperation({ summary: "Criar uma seção compartilhada de menu", description: "Requer reports:manter OU dashboards:manter; uma concessão ativa por loja também permite esta escrita global. Cria uma chave estável menu-section:UUID." })
@ApiCreatedResponse({ type: LauncherMenuSectionEntity })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiForbiddenResponse({ type: CostCenterErrorEntity })
create(@Body() dto: CreateLauncherMenuSectionDto)
```

## PATCH /api/launcher-menu/sections/:id

Atualizar parcialmente uma seção e validar sua hierarquia

Handler: `update` (linha 54).

```ts
@ApiTags("launcher-menu")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("launcher-menu/sections")
@Patch(":id")
@PermissionsAny("reports:manter", "dashboards:manter")
@ApiOperation({ summary: "Atualizar parcialmente uma seção e validar sua hierarquia", description: "Requer reports:manter OU dashboards:manter, com alcance global. Recusa pai inexistente, a própria seção e ciclos alcançados pela cadeia do novo pai. null em iconKey ou sortOrder chega a 500 na persistência atual." })
@ApiParam({ name: "id", format: "uuid" })
@ApiOkResponse({ type: LauncherMenuSectionEntity })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiForbiddenResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity })
update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateLauncherMenuSectionDto)
```

## DELETE /api/launcher-menu/sections/:id

Excluir uma seção sem filhos ou lançadores vinculados

Handler: `remove` (linha 69).

```ts
@ApiTags("launcher-menu")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("launcher-menu/sections")
@Delete(":id")
@PermissionsAny("reports:manter", "dashboards:manter")
@ApiOperation({ summary: "Excluir uma seção sem filhos ou lançadores vinculados", description: "Requer reports:manter OU dashboards:manter, com alcance global. Retorna 409 se houver seção filha, relatório ou dashboard no destino, inclusive lançadores desabilitados. A checagem e a exclusão não formam uma transação." })
@ApiParam({ name: "id", format: "uuid" })
@ApiOkResponse({ type: LauncherMenuSectionDeletedEntity })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiForbiddenResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity })
@ApiConflictResponse({ type: CostCenterErrorEntity })
remove(@Param("id", ParseUUIDPipe) id: string)
```
