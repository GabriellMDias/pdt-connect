# StorageFilesController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/storage/storage-files.controller.ts)

## GET /api/storage/files/config

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `capabilities` (linha 41).

```ts
@ApiTags("storage-files")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("storage/files")
@Get("config")
@Permissions("storage:consultar")
capabilities()
```

## GET /api/storage/files

Listar arquivos e pastas dos domínios autorizados de armazenamento

Handler: `list` (linha 47).

```ts
@ApiTags("storage-files")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("storage/files")
@Get()
@Permissions("storage:consultar")
@ApiOperation({
    summary:
      "Listar arquivos e pastas dos domínios autorizados de armazenamento",
  })
list(@Query() query: StorageListDto)
```

## GET /api/storage/files/content

Baixar arquivo privado como anexo, sem expor caminhos ou credenciais na URL

Handler: `content` (linha 63).

```ts
@ApiTags("storage-files")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("storage/files")
@Get("content")
@Permissions("storage:baixar")
@ApiOperation({
    summary:
      "Baixar arquivo privado como anexo, sem expor caminhos ou credenciais na URL",
  })
content(@Query() query: StorageContentDto, @Res() response: Response)
```

## POST /api/storage/files/general

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `upload` (linha 88).

```ts
@ApiTags("storage-files")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("storage/files")
@Post("general")
@Permissions("storage:enviar")
@UseInterceptors(FileInterceptor("file"))
@ApiConsumes("multipart/form-data")
@ApiBody({
    schema: {
      type: "object",
      required: ["file"],
      properties: { file: { type: "string", format: "binary" } },
    },
  })
upload(@UploadedFile() file: Express.Multer.File)
```

## PATCH /api/storage/files/general

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `rename` (linha 103).

```ts
@ApiTags("storage-files")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("storage/files")
@Patch("general")
@Permissions("storage:editar")
rename(@Body() dto: RenameManagedFileDto)
```

## DELETE /api/storage/files/general

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `delete` (linha 109).

```ts
@ApiTags("storage-files")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("storage/files")
@Delete("general")
@Permissions("storage:excluir")
delete(@Query() dto: ManagedFileKeyDto)
```
