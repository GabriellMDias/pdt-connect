# DepartmentsController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/departments/departments.controller.ts)

## POST /api/departments

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 15).

```ts
@Controller('departments')
@ApiTags('departments')
@Post()
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiCreatedResponse({type: DepartmentEntity})
create(@Body() createDepartmentDto: CreateDepartmentDto)
```

## GET /api/departments

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findAll` (linha 23).

```ts
@Controller('departments')
@ApiTags('departments')
@Get()
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOkResponse({type: DepartmentEntity, isArray: true})
findAll()
```

## GET /api/departments/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findOne` (linha 31).

```ts
@Controller('departments')
@ApiTags('departments')
@Get(':id')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOkResponse({type: DepartmentEntity})
findOne(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/departments/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 45).

```ts
@Controller('departments')
@ApiTags('departments')
@Patch(':id')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiCreatedResponse({type: DepartmentEntity})
update(@Param('id', ParseIntPipe) id: number, @Body() updateDepartmentDto: UpdateDepartmentDto)
```

## DELETE /api/departments/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 53).

```ts
@Controller('departments')
@ApiTags('departments')
@Delete(':id')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOkResponse({type: DepartmentEntity})
remove(@Param('id', ParseIntPipe) id: number)
```

## POST /api/departments/get-departments-vr

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getDepartmentsFromVr` (linha 61).

```ts
@Controller('departments')
@ApiTags('departments')
@Post('get-departments-vr')
@ApiOkResponse({type: DepartmentVrEntity})
getDepartmentsFromVr()
```
