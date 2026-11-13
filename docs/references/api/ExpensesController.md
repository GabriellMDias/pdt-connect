# ExpensesController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/expenses/expenses.controller.ts)

## POST /api/expenses

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 18).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@Post()
@ApiCreatedResponse({type: ExpenseEntity})
create(@Body() createExpenseDto: CreateExpenseDto)
```

## GET /api/expenses

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findAll` (linha 24).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@Get()
@ApiOkResponse({type: ExpenseEntity, isArray: true})
findAll()
```

## GET /api/expenses/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findOne` (linha 30).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@Get(':id')
@ApiOkResponse({type: ExpenseEntity})
findOne(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/expenses/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 42).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@Patch(':id')
@ApiCreatedResponse({type: ExpenseEntity})
update(@Param('id', ParseIntPipe) id: number, @Body() updateExpenseDto: UpdateExpenseDto)
```

## DELETE /api/expenses/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 48).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@Delete(':id')
@ApiOkResponse({type: ExpenseEntity})
remove(@Param('id', ParseIntPipe) id: number)
```

## POST /api/expenses/pre-expenses

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `preExpenseCreate` (linha 54).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@Post('pre-expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiCreatedResponse({type: PreExpenseEntity})
preExpenseCreate(@Body() createPreExpenseDto: CreatePreExpenseDto)
```

## GET /api/expenses/pre-expenses

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `preExpenseFindAll` (linha 62).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@Get('pre-expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOkResponse({type: PreExpenseEntity, isArray: true})
preExpenseFindAll()
```

## GET /api/expenses/pre-expenses/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `preExpenseFindOne` (linha 70).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@Get('pre-expenses/:id')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOkResponse({type: PreExpenseEntity})
preExpenseFindOne(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/expenses/pre-expenses/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `preExpenseUpdate` (linha 84).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@Patch('pre-expenses/:id')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiCreatedResponse({type: PreExpenseEntity})
preExpenseUpdate(@Param('id', ParseIntPipe) id: number, @Body() updatePreExpenseDto: UpdatePreExpenseDto)
```

## DELETE /api/expenses/pre-expenses/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `preExpenseRemove` (linha 92).

```ts
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@Delete('pre-expenses/:id')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOkResponse({type: PreExpenseEntity})
preExpenseRemove(@Param('id', ParseIntPipe) id: number)
```
