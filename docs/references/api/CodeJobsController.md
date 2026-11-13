# CodeJobsController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/config/code-jobs/code-jobs.controller.ts)

## GET /api/code-jobs

Listar jobs (decorados)

Handler: `list` (linha 41).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Get()
@Permissions('codeJobs:consultar')
@ApiOperation({ summary: 'Listar jobs (decorados)' })
@ApiOkResponse({ type: [CodeJobEntity] })
list()
```

## GET /api/code-jobs/backup/google-drive/config

Ler configuração do backup em Google Drive

Handler: `getGoogleDriveBackupConfig` (linha 49).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Get('backup/google-drive/config')
@Permissions('codeJobs:consultar')
@ApiOperation({ summary: 'Ler configuração do backup em Google Drive' })
@ApiOkResponse({ type: GoogleDriveBackupConfigEntity })
getGoogleDriveBackupConfig()
```

## PATCH /api/code-jobs/backup/google-drive/config

Salvar configuração do backup em Google Drive

Handler: `upsertGoogleDriveBackupConfig` (linha 57).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Patch('backup/google-drive/config')
@Permissions('codeJobs:editar')
@ApiOperation({ summary: 'Salvar configuração do backup em Google Drive' })
@ApiOkResponse({ type: GoogleDriveBackupConfigEntity })
upsertGoogleDriveBackupConfig(@Body() dto: UpsertGoogleDriveBackupConfigDto)
```

## POST /api/code-jobs/backup/google-drive/oauth-url

Gerar URL de autorização OAuth para Google Drive

Handler: `getGoogleDriveOauthUrl` (linha 65).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Post('backup/google-drive/oauth-url')
@Permissions('codeJobs:editar')
@ApiOperation({ summary: 'Gerar URL de autorização OAuth para Google Drive' })
@ApiOkResponse({ type: GoogleDriveOauthUrlEntity })
getGoogleDriveOauthUrl(@Body() dto: GoogleDriveOauthUrlDto)
```

## POST /api/code-jobs/backup/google-drive/oauth-exchange

Trocar authorization code por refresh token do Google Drive

Handler: `exchangeGoogleDriveOauthCode` (linha 73).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Post('backup/google-drive/oauth-exchange')
@Permissions('codeJobs:editar')
@ApiOperation({ summary: 'Trocar authorization code por refresh token do Google Drive' })
@ApiOkResponse({ type: GoogleDriveBackupConfigEntity })
exchangeGoogleDriveOauthCode(@Body() dto: GoogleDriveOauthExchangeDto)
```

## POST /api/code-jobs/backup/google-drive/test

Testar acesso ao Google Drive com a configuração atual

Handler: `testGoogleDriveBackupConfig` (linha 81).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Post('backup/google-drive/test')
@Permissions('codeJobs:consultar')
@ApiOperation({ summary: 'Testar acesso ao Google Drive com a configuração atual' })
@ApiOkResponse({ type: GoogleDriveBackupTestEntity })
testGoogleDriveBackupConfig()
```

## GET /api/code-jobs/backup/google-drive/health

Verificar presença de backup completo recente para monitoramento externo

Handler: `getGoogleDriveBackupHealth` (linha 89).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Get('backup/google-drive/health')
@Permissions('codeJobs:consultar')
@ApiOperation({ summary: 'Verificar presença de backup completo recente para monitoramento externo' })
getGoogleDriveBackupHealth()
```

## GET /api/code-jobs/backup/google-drive/folders

Listar pastas do Google Drive por pasta pai

Handler: `listGoogleDriveFolders` (linha 96).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Get('backup/google-drive/folders')
@Permissions('codeJobs:consultar')
@ApiOperation({ summary: 'Listar pastas do Google Drive por pasta pai' })
@ApiQuery({ name: 'parentId', required: false, description: "Pasta pai (default: 'root')" })
@ApiQuery({ name: 'pageToken', required: false, description: 'Token de paginacao' })
@ApiQuery({ name: 'pageSize', required: false, description: 'Quantidade de itens por pagina (1-200)' })
@ApiOkResponse({ type: GoogleDriveFolderListEntity })
listGoogleDriveFolders(@Query('parentId') parentId?: string, @Query('pageToken') pageToken?: string, @Query('pageSize') pageSize?: string)
```

## GET /api/code-jobs/backup/google-drive/folders/:folderId

Detalhes de uma pasta do Google Drive

Handler: `getGoogleDriveFolderDetails` (linha 120).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Get('backup/google-drive/folders/:folderId')
@Permissions('codeJobs:consultar')
@ApiOperation({ summary: 'Detalhes de uma pasta do Google Drive' })
@ApiParam({ name: 'folderId', type: String })
@ApiOkResponse({ type: GoogleDriveFolderEntity })
getGoogleDriveFolderDetails(@Param('folderId') folderId: string)
```

## GET /api/code-jobs/backup/google-drive/backups

Listar arquivos de backup na pasta configurada do Google Drive

Handler: `listGoogleDriveBackupFiles` (linha 129).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Get('backup/google-drive/backups')
@Permissions('codeJobs:consultar')
@ApiOperation({ summary: 'Listar arquivos de backup na pasta configurada do Google Drive' })
@ApiQuery({ name: 'pageToken', required: false, description: 'Token de paginacao' })
@ApiQuery({ name: 'pageSize', required: false, description: 'Quantidade de itens por pagina (1-200)' })
@ApiOkResponse({ type: GoogleDriveBackupFileListEntity })
listGoogleDriveBackupFiles(@Query('pageToken') pageToken?: string, @Query('pageSize') pageSize?: string)
```

## POST /api/code-jobs/backup/google-drive/restore

Restaurar banco a partir de arquivo de backup do Google Drive

Handler: `restoreGoogleDriveBackup` (linha 151).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Post('backup/google-drive/restore')
@Permissions('codeJobs:executar')
@ApiOperation({ summary: 'Restaurar banco a partir de arquivo de backup do Google Drive' })
@ApiOkResponse({ type: GoogleDriveBackupRestoreResultEntity })
restoreGoogleDriveBackup(@Body() dto: GoogleDriveBackupRestoreDto)
```

## GET /api/code-jobs/cost-center-apportionment-preview/runs

Listar previews de rateio de centro de custo por venda

Handler: `listCostCenterApportionmentPreviewRuns` (linha 159).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Get('cost-center-apportionment-preview/runs')
@Permissions('codeJobs:consultar')
@ApiOperation({ summary: 'Listar previews de rateio de centro de custo por venda' })
@ApiQuery({ name: 'page', required: false })
@ApiQuery({ name: 'pageSize', required: false })
listCostCenterApportionmentPreviewRuns(@Query('page') page = '1', @Query('pageSize') pageSize = '50')
```

## GET /api/code-jobs/cost-center-apportionment-preview/runs/:id

Consultar detalhes de um preview de rateio de centro de custo por venda

Handler: `getCostCenterApportionmentPreviewRun` (linha 174).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Get('cost-center-apportionment-preview/runs/:id')
@Permissions('codeJobs:consultar')
@ApiOperation({ summary: 'Consultar detalhes de um preview de rateio de centro de custo por venda' })
@ApiParam({ name: 'id', type: Number })
getCostCenterApportionmentPreviewRun(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/code-jobs/:id

Atualizar job (agendamento/ativar-desativar)

Handler: `update` (linha 182).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Patch(':id')
@Permissions('codeJobs:editar')
@ApiOperation({ summary: 'Atualizar job (agendamento/ativar-desativar)' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: CodeJobEntity })
update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCodeJobDto)
```

## POST /api/code-jobs/:id/run-now

Executar agora (manual)

Handler: `runNow` (linha 191).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Post(':id/run-now')
@Permissions('codeJobs:executar')
@ApiOperation({ summary: 'Executar agora (manual)' })
@ApiParam({ name: 'id', type: Number })
@ApiOkResponse({ type: CodeJobRunEntity })
runNow(@Param('id', ParseIntPipe) id: number, @Body() dto: RunNowDto)
```

## GET /api/code-jobs/:id/runs

Listar execuções

Handler: `runs` (linha 200).

```ts
@ApiTags('code-jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Controller('code-jobs')
@Get(':id/runs')
@Permissions('codeJobs:consultar')
@ApiOperation({ summary: 'Listar execuções' })
@ApiParam({ name: 'id', type: Number })
@ApiQuery({ name: 'page', required: false })
@ApiQuery({ name: 'pageSize', required: false })
@ApiQuery({ name: 'initialDate', required: false, type: String, description: 'YYYY-MM-DD (>= startedAt)' })
@ApiQuery({ name: 'finalDate', required: false, type: String, description: 'YYYY-MM-DD (<= startedAt)' })
@ApiQuery({
      name: 'status',
      required: false,
      enum: Object.values(ScriptRunStatus), // usa o enum real do Prisma no Swagger
      description: 'Status (case-insensitive)',
    })
@ApiOkResponse({ type: PaginatedCodeJobRunsEntity })
runs(@Param('id', ParseIntPipe) id: number, @Query('page') page = '1', @Query('pageSize') pageSize = '50', @Query('initialDate') initialDate?: string, @Query('finalDate') finalDate?: string, @Query('status') status?: string)
```
