# AnalysisController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/analysis/analysis.controller.ts)

## GET /api/analysis/types

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findTypes` (linha 35).

```ts
@ApiTags('Analysis')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis')
@Get('types')
@ApiOkResponse({ type: Object, isArray: true })
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
findTypes(@Query() q: AnalysisTypeQueryDto)
```

## GET /api/analysis/stock/diferenca-producao-transformado/diario

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `stockDiario` (linha 43).

```ts
@ApiTags('Analysis')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis')
@Get('stock/diferenca-producao-transformado/diario')
@Permissions('stock-analysis:consultar')
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
@ApiOkResponse({ type: [DiferencaDiarioEntity] })
stockDiario(@Query() q: DiferencaDiarioQueryDto): Promise<DiferencaDiarioEntity[]>
```

## GET /api/analysis/stock/diferenca-producao-transformado/no-dia

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `stockNoDia` (linha 51).

```ts
@ApiTags('Analysis')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis')
@Get('stock/diferenca-producao-transformado/no-dia')
@Permissions('stock-analysis:consultar')
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
@ApiOkResponse({ type: [DiferencaNoDiaEntity] })
stockNoDia(@Query() q: DiferencaNoDiaQueryDto): Promise<DiferencaNoDiaEntity[]>
```

## GET /api/analysis/stock/diferenca-custo-medioxultimo/diario

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `stockCustoMedioUltimoDiario` (linha 59).

```ts
@ApiTags('Analysis')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis')
@Get('stock/diferenca-custo-medioxultimo/diario')
@Permissions('stock-analysis:consultar')
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
@ApiOkResponse({ type: [DiferencaCustoMedioxUltimoDiarioEntity] })
stockCustoMedioUltimoDiario(@Query() q: DiferencaDiarioQueryDto): Promise<DiferencaCustoMedioxUltimoDiarioEntity[]>
```

## GET /api/analysis/stock/diferenca-custo-medioxultimo/no-dia

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `stockCustoMedioUltimoNoDia` (linha 69).

```ts
@ApiTags('Analysis')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis')
@Get('stock/diferenca-custo-medioxultimo/no-dia')
@Permissions('stock-analysis:consultar')
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
@ApiOkResponse({ type: [DiferencaCustoMedioxUltimoNoDiaEntity] })
stockCustoMedioUltimoNoDia(@Query() q: DiferencaNoDiaQueryDto): Promise<DiferencaCustoMedioxUltimoNoDiaEntity[]>
```

## POST /api/analysis/sped/upload

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `uploadSped` (linha 79).

```ts
@ApiTags('Analysis')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis')
@Post('sped/upload')
@Permissions('sped:upload')
@UseInterceptors(FileInterceptor('file', spedUploadOptions))
@ApiConsumes('multipart/form-data')
@ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
uploadSped(@UploadedFile() file: Express.Multer.File, @Req() req: any)
```

## GET /api/analysis/sped/arquivo

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `listArquivos` (linha 101).

```ts
@ApiTags('Analysis')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis')
@Get('sped/arquivo')
@Permissions('sped:consultarRelatorioSPED')
@ApiOkResponse({ type: ArquivoAnaliseEntity, isArray: true })
listArquivos(@Query() q: ArquivoAnaliseQueryDto)
```

## GET /api/analysis/sped/by-file/:arquivoAnaliseId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `spedByFile` (linha 118).

```ts
@ApiTags('Analysis')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis')
@Get('sped/by-file/:arquivoAnaliseId')
@Permissions('sped:consultarRelatorioSPED')
@ApiOkResponse({ type: Object, isArray: true })
spedByFile(@Param('arquivoAnaliseId', ParseIntPipe) arquivoAnaliseId: number)
```

## GET /api/analysis/accountingReconc

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `accountingReconc` (linha 125).

```ts
@ApiTags('Analysis')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('analysis')
@Get('accountingReconc')
@Permissions('accounting-reconc:consultar')
@ApiOkResponse({ type: Object, isArray: true })
@ApiQuery({ name: 'storeIds', required: true, type: Number, isArray: true, style: 'form', explode: true, example: [1, 5] })
@ApiQuery({ name: 'date', required: true, type: String, example: '2025-11-30' })
@ApiQuery({ name: 'analysisCode', required: true, type: String, example: 'conc_contab_aplicacao' })
@ApiQuery({ name: 'divergente', required: false, type: Boolean })
accountingReconc(@Query() q: AccountingReconcQueryDto)
```
