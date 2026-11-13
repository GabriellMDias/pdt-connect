# DailyResultConsolidationController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/dre/daily-result-consolidation/daily-result-consolidation.controller.ts)

## POST /api/dre/consolidation/dry-run

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `dryRun` (linha 30).

```ts
@Controller('dre/consolidation')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Post('dry-run')
@Permissions('dre:consolidar')
@ApiBody({ type: DailyResultConsolidationDryRunDto })
@ApiOkResponse({ description: 'Dry-run da consolidação do Resultado Diário' })
dryRun(@Body(new ValidationPipe({ transform: true }))
    dto: DailyResultConsolidationDryRunDto)
```

## POST /api/dre/consolidation/confirm

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `confirm` (linha 41).

```ts
@Controller('dre/consolidation')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Post('confirm')
@HttpCode(200)
@Permissions('dre:consolidar')
@ApiBody({ type: DailyResultConsolidationConfirmDto })
@ApiOkResponse({ description: 'Confirma e grava a consolidaÃ§Ã£o do Resultado DiÃ¡rio' })
confirm(@Body(new ValidationPipe({ transform: true }))
    dto: DailyResultConsolidationConfirmDto, @Req() req: any)
```
