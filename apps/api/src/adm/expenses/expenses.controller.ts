import { Controller, Get, Post, Body, Patch, Param, Delete, ParseIntPipe, NotFoundException, UseGuards } from '@nestjs/common';
import { ExpensesService } from './expenses.service';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiCreatedResponse, ApiInternalServerErrorResponse,
  ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ExpenseDetailEntity, ExpenseEntity, ExpenseErrorEntity } from './entities/expense.entity';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { PreExpenseEntity } from './entities/pre-expense.entity';
import { UpdatePreExpenseDto } from './dto/update-pre-expense.dto';
import { CreatePreExpenseDto } from './dto/create-pre-expense.dto';
@Controller('expenses')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiTags('expenses')
@ApiUnauthorizedResponse({ type: ExpenseErrorEntity })
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Post()
  @ApiOperation({ summary: 'Criar despesa pelo contrato legado', description: 'Exige JWT, sem permissão nomeada ou escopo por loja. O DTO exige apportionments, incompatível com o create direto no Prisma; o corpo validado recebe 500 sem criar a despesa.' })
  @ApiBadRequestResponse({ type: ExpenseErrorEntity })
  @ApiInternalServerErrorResponse({ type: ExpenseErrorEntity })
  @ApiCreatedResponse({ type: ExpenseEntity, description: 'Status padrão declarado do handler; a incompatibilidade dos rateios impede o sucesso atual.' })
  create(@Body() createExpenseDto: CreateExpenseDto) {
    return this.expensesService.create(createExpenseDto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar despesas persistidas', description: 'Exige JWT. Lista global, sem filtro de loja, data, paginação ou ordenação declarada. Não inclui rateios.' })
  @ApiOkResponse({type: ExpenseEntity, isArray: true})
  findAll() {
    return this.expensesService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar despesa e sua loja', description: 'Exige JWT. Inclui store; não inclui rateios. A rota também intercepta GET /expenses/pre-expenses e recusa seu ID textual com 400.' })
  @ApiParam({ name: 'id', schema: { type: 'integer' } })
  @ApiBadRequestResponse({ type: ExpenseErrorEntity })
  @ApiNotFoundResponse({ type: ExpenseErrorEntity })
  @ApiOkResponse({type: ExpenseDetailEntity})
  async findOne(@Param('id', ParseIntPipe) id: number) {
    const expense = await this.expensesService.findOne(id);

    if(!expense) {
      throw new NotFoundException(`Expense with ${id} does not exist.`)
    }

    return expense
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar campos de uma despesa', description: 'Exige JWT, sem escopo por loja. Body vazio mantém o registro. Enviar apportionments falha no Prisma com 500; o cadastro não coordena rateios.' })
  @ApiParam({ name: 'id', schema: { type: 'integer' } })
  @ApiBadRequestResponse({ type: ExpenseErrorEntity })
  @ApiNotFoundResponse({ type: ExpenseErrorEntity })
  @ApiInternalServerErrorResponse({ type: ExpenseErrorEntity })
  @ApiOkResponse({type: ExpenseEntity})
  update(@Param('id', ParseIntPipe) id: number, @Body() updateExpenseDto: UpdateExpenseDto) {
    return this.expensesService.update(id, updateExpenseDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Excluir despesa sem dependências restritivas', description: 'Exige JWT. Rateios existentes impedem a exclusão por FK; não são removidos em cascata.' })
  @ApiParam({ name: 'id', schema: { type: 'integer' } })
  @ApiBadRequestResponse({ type: ExpenseErrorEntity })
  @ApiNotFoundResponse({ type: ExpenseErrorEntity })
  @ApiOkResponse({type: ExpenseEntity})
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.expensesService.remove(id);
  }

  @Post('pre-expenses')
    @ApiOperation({ summary: 'Criar pré-despesa pelo contrato legado', description: 'Exige JWT, sem permissão nomeada ou escopo por loja. O DTO exige apportionments, incompatível com o create direto no Prisma; o corpo validado recebe 500 sem criar o modelo.' })
    @ApiBadRequestResponse({ type: ExpenseErrorEntity })
    @ApiInternalServerErrorResponse({ type: ExpenseErrorEntity })
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiCreatedResponse({ type: PreExpenseEntity, description: 'Status padrão declarado do handler; a incompatibilidade dos rateios impede o sucesso atual.' })
    preExpenseCreate(@Body() createPreExpenseDto: CreatePreExpenseDto) {
      return this.expensesService.preExpenseCreate(createPreExpenseDto);
    }
  
    @Get('pre-expenses')
    @ApiOperation({ summary: 'Listagem declarada de pré-despesas', description: 'Exige JWT. A ordem atual das rotas faz GET /expenses/:id interceptar este caminho e responder 400 antes de executar a listagem.' })
    @ApiBadRequestResponse({ type: ExpenseErrorEntity })
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiOkResponse({ type: PreExpenseEntity, isArray: true, description: 'Resposta declarada do método, não alcançada pelo roteamento atual.' })
    preExpenseFindAll() {
      return this.expensesService.preExpenseFindAll();
    }
  
    @Get('pre-expenses/:id')
    @ApiOperation({ summary: 'Consultar pré-despesa pelo ID', description: 'Exige JWT. Retorna os campos persistidos, incluindo isActived, sem loja expandida ou rateios.' })
    @ApiParam({ name: 'id', schema: { type: 'integer' } })
    @ApiBadRequestResponse({ type: ExpenseErrorEntity })
    @ApiNotFoundResponse({ type: ExpenseErrorEntity })
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiOkResponse({type: PreExpenseEntity})
    async preExpenseFindOne(@Param('id', ParseIntPipe) id: number) {
      const preExpense = await this.expensesService.preExpenseFindOne(id);
  
      if(!preExpense) {
        throw new NotFoundException(`PreExpense with ${id} does not exist.`)
      }
  
      return preExpense
    }
  
    @Patch('pre-expenses/:id')
    @ApiOperation({ summary: 'Atualizar campos de uma pré-despesa', description: 'Exige JWT, sem escopo por loja. Body vazio mantém o registro. Enviar apportionments falha no Prisma com 500.' })
    @ApiParam({ name: 'id', schema: { type: 'integer' } })
    @ApiBadRequestResponse({ type: ExpenseErrorEntity })
    @ApiNotFoundResponse({ type: ExpenseErrorEntity })
    @ApiInternalServerErrorResponse({ type: ExpenseErrorEntity })
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiOkResponse({type: PreExpenseEntity})
    preExpenseUpdate(@Param('id', ParseIntPipe) id: number, @Body() updatePreExpenseDto: UpdatePreExpenseDto) {
      return this.expensesService.preExpenseUpdate(id, updatePreExpenseDto);
    }
  
    @Delete('pre-expenses/:id')
    @ApiOperation({ summary: 'Excluir pré-despesa sem dependências restritivas', description: 'Exige JWT. Rateios existentes impedem a exclusão por FK; não são removidos em cascata.' })
    @ApiParam({ name: 'id', schema: { type: 'integer' } })
    @ApiBadRequestResponse({ type: ExpenseErrorEntity })
    @ApiNotFoundResponse({ type: ExpenseErrorEntity })
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiOkResponse({type: PreExpenseEntity})
    preExpenseRemove(@Param('id', ParseIntPipe) id: number) {
      return this.expensesService.preExpenseRemove(id);
    }
}
