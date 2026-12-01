# DepartmentsController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/departments/departments.controller.ts)

## POST /api/departments

Cadastrar um departamento no banco próprio

Handler: `create` (linha 20).

```ts
@Controller('departments')
@ApiTags('departments')
@Post()
@ApiOperation({ summary: 'Cadastrar um departamento no banco próprio', description: 'Requer JWT de usuário. O cadastro tem alcance global.' })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiConflictResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiCreatedResponse({type: DepartmentEntity})
create(@Body() createDepartmentDto: CreateDepartmentDto)
```

## GET /api/departments

Listar os departamentos cadastrados no PDT

Handler: `findAll` (linha 33).

```ts
@Controller('departments')
@ApiTags('departments')
@Get()
@ApiOperation({ summary: 'Listar os departamentos cadastrados no PDT', description: 'Requer JWT de usuário. Retorna a lista global.' })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOkResponse({type: DepartmentEntity, isArray: true})
findAll()
```

## GET /api/departments/:id

Consultar um departamento pelo ID do cadastro

Handler: `findOne` (linha 43).

```ts
@Controller('departments')
@ApiTags('departments')
@Get(':id')
@ApiOperation({ summary: 'Consultar um departamento pelo ID do cadastro', description: 'Requer JWT de usuário.' })
@ApiParam({ name: 'id', schema: { type: 'integer' } })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity })
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOkResponse({type: DepartmentEntity})
findOne(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/departments/:id

Editar os campos enviados de um departamento

Handler: `update` (linha 62).

```ts
@Controller('departments')
@ApiTags('departments')
@Patch(':id')
@ApiOperation({ summary: 'Editar os campos enviados de um departamento', description: 'Requer JWT de usuário.' })
@ApiParam({ name: 'id', schema: { type: 'integer' } })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOkResponse({type: DepartmentEntity})
update(@Param('id', ParseIntPipe) id: number, @Body() updateDepartmentDto: UpdateDepartmentDto)
```

## DELETE /api/departments/:id

Excluir um departamento e retornar o registro removido

Handler: `remove` (linha 76).

```ts
@Controller('departments')
@ApiTags('departments')
@Delete(':id')
@ApiOperation({ summary: 'Excluir um departamento e retornar o registro removido', description: 'Requer JWT de usuário.' })
@ApiParam({ name: 'id', schema: { type: 'integer' } })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity })
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOkResponse({type: DepartmentEntity})
remove(@Param('id', ParseIntPipe) id: number)
```

## POST /api/departments/get-departments-vr

Importar departamentos de níveis 1 e 2 do VRMaster para o PDT

Handler: `getDepartmentsFromVr` (linha 89).

```ts
@Controller('departments')
@ApiTags('departments')
@Post('get-departments-vr')
@ApiOperation({
    summary: 'Importar departamentos de níveis 1 e 2 do VRMaster para o PDT',
    description: 'A rota atual aceita chamadas sem JWT. Atualiza por ID externo em etapas e preserva os cadastros ausentes na origem.',
  })
@ApiCreatedResponse({ type: DepartmentVrEntity, isArray: true })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
getDepartmentsFromVr()
```
