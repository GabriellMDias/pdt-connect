# ExpensesController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/expenses/expenses.controller.ts)

## POST /api/expenses

Criar despesa pelo contrato legado

Handler: `create` (linha 22).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@ApiUnauthorizedResponse({ type: ExpenseErrorEntity })
@Post()
@ApiOperation({ summary: 'Criar despesa pelo contrato legado', description: 'Exige JWT, sem permissão nomeada ou escopo por loja. O DTO exige apportionments, incompatível com o create direto no Prisma; o corpo validado recebe 500 sem criar a despesa.' })
@ApiBadRequestResponse({ type: ExpenseErrorEntity })
@ApiInternalServerErrorResponse({ type: ExpenseErrorEntity })
@ApiCreatedResponse({ type: ExpenseEntity, description: 'Status padrão declarado do handler; a incompatibilidade dos rateios impede o sucesso atual.' })
create(@Body() createExpenseDto: CreateExpenseDto)
```

## GET /api/expenses

Listar despesas persistidas

Handler: `findAll` (linha 31).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@ApiUnauthorizedResponse({ type: ExpenseErrorEntity })
@Get()
@ApiOperation({ summary: 'Listar despesas persistidas', description: 'Exige JWT. Lista global, sem filtro de loja, data, paginação ou ordenação declarada. Não inclui rateios.' })
@ApiOkResponse({type: ExpenseEntity, isArray: true})
findAll()
```

## GET /api/expenses/:id

Consultar despesa e sua loja

Handler: `findOne` (linha 38).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@ApiUnauthorizedResponse({ type: ExpenseErrorEntity })
@Get(':id')
@ApiOperation({ summary: 'Consultar despesa e sua loja', description: 'Exige JWT. Inclui store; não inclui rateios. A rota também intercepta GET /expenses/pre-expenses e recusa seu ID textual com 400.' })
@ApiParam({ name: 'id', schema: { type: 'integer' } })
@ApiBadRequestResponse({ type: ExpenseErrorEntity })
@ApiNotFoundResponse({ type: ExpenseErrorEntity })
@ApiOkResponse({type: ExpenseDetailEntity})
findOne(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/expenses/:id

Atualizar campos de uma despesa

Handler: `update` (linha 54).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@ApiUnauthorizedResponse({ type: ExpenseErrorEntity })
@Patch(':id')
@ApiOperation({ summary: 'Atualizar campos de uma despesa', description: 'Exige JWT, sem escopo por loja. Body vazio mantém o registro. Enviar apportionments falha no Prisma com 500; o cadastro não coordena rateios.' })
@ApiParam({ name: 'id', schema: { type: 'integer' } })
@ApiBadRequestResponse({ type: ExpenseErrorEntity })
@ApiNotFoundResponse({ type: ExpenseErrorEntity })
@ApiInternalServerErrorResponse({ type: ExpenseErrorEntity })
@ApiOkResponse({type: ExpenseEntity})
update(@Param('id', ParseIntPipe) id: number, @Body() updateExpenseDto: UpdateExpenseDto)
```

## DELETE /api/expenses/:id

Excluir despesa sem dependências restritivas

Handler: `remove` (linha 65).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@ApiUnauthorizedResponse({ type: ExpenseErrorEntity })
@Delete(':id')
@ApiOperation({ summary: 'Excluir despesa sem dependências restritivas', description: 'Exige JWT. Rateios existentes impedem a exclusão por FK; não são removidos em cascata.' })
@ApiParam({ name: 'id', schema: { type: 'integer' } })
@ApiBadRequestResponse({ type: ExpenseErrorEntity })
@ApiNotFoundResponse({ type: ExpenseErrorEntity })
@ApiOkResponse({type: ExpenseEntity})
remove(@Param('id', ParseIntPipe) id: number)
```

## POST /api/expenses/pre-expenses

Criar pré-despesa pelo contrato legado

Handler: `preExpenseCreate` (linha 75).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@ApiUnauthorizedResponse({ type: ExpenseErrorEntity })
@Post('pre-expenses')
@ApiOperation({ summary: 'Criar pré-despesa pelo contrato legado', description: 'Exige JWT, sem permissão nomeada ou escopo por loja. O DTO exige apportionments, incompatível com o create direto no Prisma; o corpo validado recebe 500 sem criar o modelo.' })
@ApiBadRequestResponse({ type: ExpenseErrorEntity })
@ApiInternalServerErrorResponse({ type: ExpenseErrorEntity })
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiCreatedResponse({ type: PreExpenseEntity, description: 'Status padrão declarado do handler; a incompatibilidade dos rateios impede o sucesso atual.' })
preExpenseCreate(@Body() createPreExpenseDto: CreatePreExpenseDto)
```

## GET /api/expenses/pre-expenses

Listagem declarada de pré-despesas

Handler: `preExpenseFindAll` (linha 86).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@ApiUnauthorizedResponse({ type: ExpenseErrorEntity })
@Get('pre-expenses')
@ApiOperation({ summary: 'Listagem declarada de pré-despesas', description: 'Exige JWT. A ordem atual das rotas faz GET /expenses/:id interceptar este caminho e responder 400 antes de executar a listagem.' })
@ApiBadRequestResponse({ type: ExpenseErrorEntity })
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOkResponse({ type: PreExpenseEntity, isArray: true, description: 'Resposta declarada do método, não alcançada pelo roteamento atual.' })
preExpenseFindAll()
```

## GET /api/expenses/pre-expenses/:id

Consultar pré-despesa pelo ID

Handler: `preExpenseFindOne` (linha 96).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@ApiUnauthorizedResponse({ type: ExpenseErrorEntity })
@Get('pre-expenses/:id')
@ApiOperation({ summary: 'Consultar pré-despesa pelo ID', description: 'Exige JWT. Retorna os campos persistidos, incluindo isActived, sem loja expandida ou rateios.' })
@ApiParam({ name: 'id', schema: { type: 'integer' } })
@ApiBadRequestResponse({ type: ExpenseErrorEntity })
@ApiNotFoundResponse({ type: ExpenseErrorEntity })
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOkResponse({type: PreExpenseEntity})
preExpenseFindOne(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/expenses/pre-expenses/:id

Atualizar campos de uma pré-despesa

Handler: `preExpenseUpdate` (linha 114).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@ApiUnauthorizedResponse({ type: ExpenseErrorEntity })
@Patch('pre-expenses/:id')
@ApiOperation({ summary: 'Atualizar campos de uma pré-despesa', description: 'Exige JWT, sem escopo por loja. Body vazio mantém o registro. Enviar apportionments falha no Prisma com 500.' })
@ApiParam({ name: 'id', schema: { type: 'integer' } })
@ApiBadRequestResponse({ type: ExpenseErrorEntity })
@ApiNotFoundResponse({ type: ExpenseErrorEntity })
@ApiInternalServerErrorResponse({ type: ExpenseErrorEntity })
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOkResponse({type: PreExpenseEntity})
preExpenseUpdate(@Param('id', ParseIntPipe) id: number, @Body() updatePreExpenseDto: UpdatePreExpenseDto)
```

## DELETE /api/expenses/pre-expenses/:id

Excluir pré-despesa sem dependências restritivas

Handler: `preExpenseRemove` (linha 127).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@ApiUnauthorizedResponse({ type: ExpenseErrorEntity })
@Delete('pre-expenses/:id')
@ApiOperation({ summary: 'Excluir pré-despesa sem dependências restritivas', description: 'Exige JWT. Rateios existentes impedem a exclusão por FK; não são removidos em cascata.' })
@ApiParam({ name: 'id', schema: { type: 'integer' } })
@ApiBadRequestResponse({ type: ExpenseErrorEntity })
@ApiNotFoundResponse({ type: ExpenseErrorEntity })
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOkResponse({type: PreExpenseEntity})
preExpenseRemove(@Param('id', ParseIntPipe) id: number)
```
