# MobileSyncAdminController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-sync/mobile-sync-admin.controller.ts)

## GET /api/mobile-sync/logs

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `listLogs` (linha 25).

```ts
@ApiTags('mobile-sync-admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('mobile-sync')
@Get('logs')
@Permissions('mobile-sync-logs:consultar')
@ApiOkResponse({ type: PaginatedMobileSyncLogsEntity })
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
listLogs(@Query() dto: ListMobileSyncLogsQueryDto, @Req() req: any)
```

## GET /api/mobile-sync/logs/users

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `listAvailableUsers` (linha 34).

```ts
@ApiTags('mobile-sync-admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('mobile-sync')
@Get('logs/users')
@Permissions('mobile-sync-logs:consultar')
@ApiOkResponse({ type: Object, isArray: true })
listAvailableUsers(@Req() req: any)
```
