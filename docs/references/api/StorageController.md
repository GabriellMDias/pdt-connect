# StorageController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/storage/storage.controller.ts)

## GET /api/storage/usage

Medir espaço de arquivos e banco para planejamento do backup

Handler: `usage` (linha 14).

```ts
@ApiTags("storage")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("storage")
@Get("usage")
@PermissionsAny("codeJobs:consultar", "storage:consultar")
@ApiOperation({
    summary: "Medir espaço de arquivos e banco para planejamento do backup",
  })
usage()
```
