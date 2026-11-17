import { Controller, Get, Post, Body, Patch, Param, Delete, ParseIntPipe, NotFoundException, UseGuards } from '@nestjs/common';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse,
  ApiInternalServerErrorResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation,
  ApiParam, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { DepartmentEntity } from './entities/department.entity';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { DepartmentVrEntity } from './entities/department-vr.entity';
import { CostCenterErrorEntity } from '../cost-centers/entities/cost-center.entity';

@Controller('departments')
@ApiTags('departments')
export class DepartmentsController {
  constructor(private readonly departmentsService: DepartmentsService) {}

  @Post()
  @ApiOperation({ summary: 'Cadastrar um departamento no banco próprio', description: 'Requer JWT de usuário. O cadastro tem alcance global.' })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
  @ApiConflictResponse({ type: CostCenterErrorEntity })
  @ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiCreatedResponse({type: DepartmentEntity})
  create(@Body() createDepartmentDto: CreateDepartmentDto) {
    return this.departmentsService.create(createDepartmentDto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar os departamentos cadastrados no PDT', description: 'Requer JWT de usuário. Retorna a lista global.' })
  @ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({type: DepartmentEntity, isArray: true})
  findAll() {
    return this.departmentsService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar um departamento pelo ID do cadastro', description: 'Requer JWT de usuário.' })
  @ApiParam({ name: 'id', schema: { type: 'integer' } })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
  @ApiNotFoundResponse({ type: CostCenterErrorEntity })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({type: DepartmentEntity})
  async findOne(@Param('id', ParseIntPipe) id: number) {
    const department = await this.departmentsService.findOne(id);

    if(!department) {
      throw new NotFoundException(`Department with ${id} does not exist.`)
    }

    return department
  }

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
  update(@Param('id', ParseIntPipe) id: number, @Body() updateDepartmentDto: UpdateDepartmentDto) {
    return this.departmentsService.update(id, updateDepartmentDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Excluir um departamento e retornar o registro removido', description: 'Requer JWT de usuário.' })
  @ApiParam({ name: 'id', schema: { type: 'integer' } })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
  @ApiNotFoundResponse({ type: CostCenterErrorEntity })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({type: DepartmentEntity})
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.departmentsService.remove(id);
  }

  @Post('get-departments-vr')
  @ApiOperation({
    summary: 'Importar departamentos de níveis 1 e 2 do VRMaster para o PDT',
    description: 'A rota atual aceita chamadas sem JWT. Atualiza por ID externo em etapas e preserva os cadastros ausentes na origem.',
  })
  @ApiCreatedResponse({ type: DepartmentVrEntity, isArray: true })
  @ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
  getDepartmentsFromVr() {
    return this.departmentsService.getDepartmentsFromVr()
  }
}
