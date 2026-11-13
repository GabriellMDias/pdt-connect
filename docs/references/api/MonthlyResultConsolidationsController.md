# MonthlyResultConsolidationsController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/dre/monthly-result-consolidations/monthly-result-consolidations.controller.ts)

## GET /api/dre/monthly-result-consolidations

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findStatuses` (linha 27).

```ts
@Controller('dre/monthly-result-consolidations')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Get()
@Permissions('dre:consultar')
@ApiOkResponse({ isArray: true })
findStatuses(@Query(new ValidationPipe({ transform: true }))
    dto: GetMonthlyResultConsolidationsQueryDto)
```

## POST /api/dre/monthly-result-consolidations/reverse

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `reverse` (linha 37).

```ts
@Controller('dre/monthly-result-consolidations')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Post('reverse')
@HttpCode(200)
@Permissions('dre:consolidar')
@ApiBody({ type: ReverseMonthlyResultConsolidationDto })
@ApiOkResponse({ description: 'Estorna o status operacional da consolidação mensal' })
reverse(@Body(new ValidationPipe({ transform: true }))
    dto: ReverseMonthlyResultConsolidationDto, @Req() req: any)
```
